import test from 'node:test';
import assert from 'node:assert/strict';
import { createLocalImageQualityAssessment } from '../../src/application/local-image-quality-assessment.js';

const profile = { api_server: 'http://127.0.0.1:5001', generate_path: '/v1/chat/completions',
  protocol: 'openai-chat-completions', input_media_types: ['image'], model_id: 'local-vision' };
const bytes = Uint8Array.of(137, 80, 78, 71, 13, 10, 26, 10, 1, 2, 3, 4);
const request = { modelId: 'image-model', prompt: 'a blue square', seed: 1 };

test('動画の意味評価は三時点を順序付きで送り取消と不正応答を区別する', async () => {
  let allowed = true, sends = 0, answer = '{"outcome":"improve","score":0.4,"evidence":"Subject changes color."}';
  const assessment = createLocalImageQualityAssessment({ getProfile: () => profile, readImage: async () => assert.fail(),
    sendCompletion: async (_, body) => {
      sends++;
      assert.equal(body.messages[0].content.filter(part => part.type === 'image_url').length, 3);
      assert.match(body.messages[0].content[0].text, /chronological/u);
      if (sends === 2) assert.match(body.messages[0].content[0].text, /short interval near the middle/u);
      return { choices: [{ finish_reason: 'stop', message: { content: answer } }] };
    } });
  const verify = async () => { if (!allowed) throw Error('revoked'); };
  assert.equal((await assessment.evaluateSequence([bytes, bytes, bytes], request, { verify })).outcome, 'improve');
  assert.equal((await assessment.evaluateSequence([bytes, bytes, bytes], request, { verify, motion: true })).outcome, 'improve');
  answer = '{}';
  assert.equal((await assessment.evaluateSequence([bytes, bytes, bytes], request, { verify })).outcome, 'indeterminate');
  allowed = false;
  await assert.rejects(assessment.evaluateSequence([bytes, bytes, bytes], request, { verify }), /revoked/u);
  await assert.rejects(assessment.evaluateSequence([bytes], request));
  assert.equal(sends, 3);
});

test('外見比較は二つの許可済み画像を順序付きで送り取消と不正応答を区別する', async () => {
  let revoked = false, sends = 0, answer = '{"outcome":"pass","score":0.9,"evidence":"Same colors."}';
  const assessment = createLocalImageQualityAssessment({ getProfile: () => profile,
    readImage: async id => {
      if (revoked && id === 'candidate') throw Error('revoked');
      return { bytes, metadata: { sha256: (id === 'reference' ? 'a' : 'b').repeat(64) } };
    }, sendCompletion: async (_, body) => {
      sends++;
      assert.equal(body.messages[0].content.filter(part => part.type === 'image_url').length, 2);
      return { choices: [{ finish_reason: 'stop', message: { content: answer } }] };
    } });
  assert.equal((await assessment.compare('reference', 'candidate')).outcome, 'pass');
  answer = '{"outcome":"pass","score":2,"evidence":"invalid"}';
  assert.equal((await assessment.compare('reference', 'candidate')).outcome, 'indeterminate');
  await assert.rejects(assessment.compare('reference', 'reference'));
  revoked = true;
  await assert.rejects(assessment.compare('reference', 'candidate'), /revoked/u);
  assert.equal(sends, 2);
});

test('画像品質の意味評価はローカル画像入力を使い不完全な応答を合格にしない', async () => {
  let config = profile, answer = '{"outcome":"improve","score":0.4,"evidence":"The square is red."}', calls = [];
  const assessment = createLocalImageQualityAssessment({ getProfile: () => config,
    readImage: async () => ({ bytes, metadata: { sha256: 'a'.repeat(64) } }),
    sendCompletion: async (profile, body) => {
      calls.push({ profile, body }); return { choices: [{ finish_reason: 'stop', message: { content: answer } }] };
    } });
  const result = await assessment.evaluate({ id: 'id', sha256: 'a'.repeat(64) }, request);
  assert.equal(result.outcome, 'improve');
  assert.equal(calls[0].body.messages[0].content[1].type, 'image_url');
  assert.match(calls[0].body.messages[0].content[0].text, /blue square/u);
  answer = '{"outcome":"pass","score":2,"evidence":"bad"}';
  assert.equal((await assessment.evaluate({ id: 'id', sha256: 'a'.repeat(64) }, request)).outcome, 'indeterminate');
  config = { ...profile, api_server: 'https://example.com' };
  await assert.rejects(assessment.evaluate({ id: 'id', sha256: 'a'.repeat(64) }, request), /local/iu);
  assert.equal(calls.length, 2);
});

test('再生成用の修正は検証済みプロンプトだけを変更し画像の指示を権限にしない', async () => {
  const assessment = createLocalImageQualityAssessment({ getProfile: () => profile,
    readImage: async () => { throw new Error('unexpected'); },
    sendCompletion: async () => ({ choices: [{ finish_reason: 'stop', message: { content: '{"prompt":"a blue square on white"}' } }] }) });
  const revision = await assessment.revise(request, { checks: { semantic: { evidence: 'Background is unclear.' } } });
  assert.deepEqual(revision, { ...request, prompt: 'a blue square on white' });
});

test('画像評価は接続設定の読込中に参照が取り消された画像を送信しない', async () => {
  let allowed = true, sent = 0;
  const assessment = createLocalImageQualityAssessment({
    getProfile: () => { allowed = false; return profile; },
    readImage: async () => { if (!allowed) throw Error('revoked'); return { bytes, metadata: { sha256: 'a'.repeat(64) } }; },
    sendCompletion: async () => { sent++; throw Error('unexpected'); }
  });
  await assert.rejects(assessment.evaluate({ id: 'id', sha256: 'a'.repeat(64) }, request), /revoked/u);
  assert.equal(sent, 0);
});

test('画像評価は応答待ち中に取り消された結果を返さない', async () => {
  let allowed = true;
  const assessment = createLocalImageQualityAssessment({ getProfile: () => profile,
    readImage: async () => { if (!allowed) throw Error('revoked'); return { bytes, metadata: { sha256: 'a'.repeat(64) } }; },
    sendCompletion: async () => { allowed = false; return { choices: [{ finish_reason: 'stop', message: {
      content: '{"outcome":"pass","score":1,"evidence":"synthetic"}' } }] }; }
  });
  await assert.rejects(assessment.evaluate({ id: 'id', sha256: 'a'.repeat(64) }, request), /revoked/u);
});
