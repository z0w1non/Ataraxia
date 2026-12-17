import test from 'node:test';
import assert from 'node:assert/strict';
import { runWhisperLocalEvaluation } from '../support/whisper-local-evaluation.js';

const wav = Buffer.alloc(44);
wav.write('RIFF', 0, 'ascii');
wav.write('WAVEfmt ', 8, 'ascii');

test('Whisper実測は合成音声をアプリ経由で採点し文字起こしを返さない', async () => {
  let sent;
  const result = await runWhisperLocalEvaluation({ apiServer: 'http://127.0.0.1:5001', synthesize: async () => wav,
    transcribe: async (config, media, options) => { sent = { config, media, options }; return { text: 'Turn left at the next street.' }; },
    now: (() => { let time = 10; return () => time++; })() });
  assert.equal(result.passed, true);
  assert.equal(result.transcript_content_recorded, false);
  assert.equal(result.sample_bytes, wav.length);
  assert.equal(sent.config.api_server, 'http://127.0.0.1:5001');
  assert.equal(sent.options.language, 'en');
  assert.deepEqual(Buffer.from(sent.media.data_base64, 'base64'), wav);
  assert.ok(!JSON.stringify(result).includes('Turn left'));
});

test('Whisper実測は外部接続と不正音声を拒否し不一致回答を不合格にする', async () => {
  let calls = 0;
  const ports = { synthesize: async () => { calls++; return wav; }, transcribe: async () => { calls++; return { text: 'Turn right.' }; }, now: () => 0 };
  await assert.rejects(runWhisperLocalEvaluation({ ...ports, apiServer: 'https://example.com' }), /loopback/u);
  assert.equal(calls, 0);
  await assert.rejects(runWhisperLocalEvaluation({ ...ports, apiServer: 'http://127.0.0.1:5001', synthesize: async () => Buffer.from('invalid') }), /WAV/u);
  assert.equal(calls, 0);
  assert.equal((await runWhisperLocalEvaluation({ ...ports, apiServer: 'http://127.0.0.1:5001' })).passed, false);
});
