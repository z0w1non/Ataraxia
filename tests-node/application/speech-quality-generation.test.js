import test from 'node:test';
import assert from 'node:assert/strict';
import { compareSpeechTranscript, createSpeechQualityGeneration } from '../../src/application/speech-quality-generation.js';
import { inspectSpeechSignal } from '../../src/domain/speech-plan.js';
import { createLocalSpeechQualityTranscription } from '../../src/application/local-speech-quality-transcription.js';
import { createSyntheticSpeechWave } from '../../src/electron/gui-smoke-speech.js';

test('文字起こし比較は表記を正規化し欠測を合格にしない', () => {
  assert.equal(compareSpeechTranscript('Ａ、こんにちは。', 'a こんにちは').outcome, 'pass');
  assert.equal(compareSpeechTranscript('こんにちは', 'こんばんは').outcome, 'improve');
  assert.equal(compareSpeechTranscript('こんにちは', '').outcome, 'indeterminate');
  assert.equal(compareSpeechTranscript('a'.repeat(4001), 'a').outcome, 'indeterminate');
});

test('音声再生成は原稿を保持し速度だけを調整する', async () => {
  const calls = []; let checked = false;
  const generate = createSpeechQualityGeneration({
    now: () => 0,
    checkTranscription: async () => { checked = true; },
    generate: async segments => { assert.equal(checked, true); calls.push(segments); return { bytes: audibleWave() }; },
    transcribe: async () => calls.length === 1 ? '違う' : '原稿です'
  });
  const result = await generate({ segments: [{ text: '原稿です', speaker: 1, settings: { speed: 1 } }] },
    { maxAttempts: 2, maxElapsedMs: 10000 });
  assert.equal(result.status, 'pass'); assert.equal(calls.length, 2);
  assert.equal(calls[1][0].text, calls[0][0].text);
  assert.equal(calls[1][0].speaker, 1); assert.equal(calls[1][0].settings.speed, 0.9);
});

test('累積文字数の上限を生成前に適用し不足分を実行しない', async () => {
  let calls = 0;
  const generate = createSpeechQualityGeneration({ now: () => 0, checkTranscription: async () => {},
    generate: async () => { calls++; return { bytes: audibleWave() }; }, transcribe: async () => '違う' });
  const request = { segments: [{ text: '原稿です', speaker: 1 }] };
  const policy = { maxAttempts: 3, maxElapsedMs: 10000 };
  assert.equal((await generate(request, { ...policy, maxResourceUnits: 3 })).status, 'limit');
  assert.equal(calls, 0);
  assert.equal((await generate(request, { ...policy, maxResourceUnits: 6 })).status, 'limit');
  assert.equal(calls, 1);
  await assert.rejects(generate(request, { ...policy, maxResourceUnits: 0 }), /resource limit/u);
});

function audibleWave() {
  return createSyntheticSpeechWave({ audible: true });
}

test('音声の内部の間を冒頭と末尾の無音から分けて観測する', () => {
  const template = audibleWave(), rate = 8000, frames = rate;
  const bytes = new Uint8Array(44 + frames * 2), view = new DataView(bytes.buffer);
  bytes.set(template.subarray(0, 44));
  view.setUint32(4, bytes.length - 8, true);
  view.setUint16(22, 1, true); view.setUint32(24, rate, true);
  view.setUint32(28, rate * 2, true); view.setUint16(32, 2, true);
  view.setUint32(40, frames * 2, true);
  for (let frame = rate / 5; frame < rate * 2 / 5; frame++) view.setInt16(44 + frame * 2, 1000, true);
  for (let frame = rate * 3 / 5; frame < rate * 4 / 5; frame++) view.setInt16(44 + frame * 2, 1000, true);
  const result = inspectSpeechSignal(bytes);
  assert.equal(result.outcome, 'pass');
  assert.match(result.evidence, /内部の低信号区間の最長は約 0\.2 秒/u);
  assert.match(result.evidence, /自然さは未判定/u);
});

test('無音とクリッピングは文字起こしが一致しても合格しない', async () => {
  const clipped = audibleWave();
  for (let offset = 44; offset < 54; offset += 2) new DataView(clipped.buffer).setInt16(offset, 32767, true);
  assert.equal(inspectSpeechSignal(createSyntheticSpeechWave()).outcome, 'failed');
  assert.equal(inspectSpeechSignal(clipped).outcome, 'improve');
  assert.equal(inspectSpeechSignal(audibleWave()).outcome, 'pass');
  let evaluated = 0;
  const generate = createSpeechQualityGeneration({ now: () => 0, checkTranscription: async () => {},
    generate: async () => ({ bytes: createSyntheticSpeechWave() }),
    transcribe: async () => { evaluated++; return '原稿'; } });
  const result = await generate({ segments: [{ text: '原稿', speaker: 1 }] }, { maxAttempts: 2, maxElapsedMs: 10000 });
  assert.equal(result.status, 'failed');
  assert.equal(evaluated, 0);
});

test('飽和時は原稿と話者を保って音量を下げて再生成する', async () => {
  const calls = [];
  const generate = createSpeechQualityGeneration({ now: () => 0, checkTranscription: async () => {},
    generate: async segments => {
      calls.push(segments);
      const bytes = audibleWave();
      if (calls.length === 1) for (let offset = 44; offset < 54; offset += 2) new DataView(bytes.buffer).setInt16(offset, 32767, true);
      return { bytes };
    }, transcribe: async () => '原稿' });
  const result = await generate({ segments: [{ text: '原稿', speaker: 1 }] }, { maxAttempts: 2, maxElapsedMs: 10000 });
  assert.equal(result.status, 'pass');
  assert.equal(calls[1][0].text, '原稿');
  assert.equal(calls[1][0].speaker, 1);
  assert.equal(calls[1][0].settings.volume, 0.8);
});

test('文字起こしは外部接続を拒否し音声と取消をローカル端点へ渡す', async () => {
  let profile = { protocol: 'koboldcpp', api_server: 'http://example.com' }, captured;
  const port = createLocalSpeechQualityTranscription({ getProfile: () => profile,
    transcribe: async (...args) => { captured = args; return { text: '原稿', segments: [{ start: 0, end: 1, text: '原稿' }] }; } });
  await assert.rejects(port.check());
  profile = { protocol: 'koboldcpp', api_server: 'http://127.0.0.1:5001' };
  await port.check();
  const signal = new AbortController().signal;
  assert.equal(await port.transcribe(createSyntheticSpeechWave(), { signal }), '原稿');
  assert.equal(captured[1].mime_type, 'audio/wav'); assert.equal(captured[2].signal, signal);
  assert.deepEqual(await port.transcribe(createSyntheticSpeechWave(), { signal, timestamps: true }),
    { text: '原稿', segments: [{ start: 0, end: 1, text: '原稿' }] });
  assert.equal(captured[2].timestamps, true);
});
