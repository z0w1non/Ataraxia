import test from 'node:test';
import assert from 'node:assert/strict';
import { createAudioTranscriptionHttpPort } from '../../src/platform/audio-transcription-http-port.js';

const media = { path: 'audio/sample.wav', mime_type: 'audio/wav', data_base64: Buffer.from('RIFF0000WAVEfmt ').toString('base64'), byte_length: 16 };
const config = { api_server: 'http://127.0.0.1:5001', generate_path: '/api/v1/generate' };
const response = (body, { status = 200, type = 'application/json' } = {}) => ({ ok: status >= 200 && status < 300, status,
  headers: new Headers({ 'content-type': type }), text: async () => body });

test('posts validated audio as bounded multipart data to the fixed local transcription endpoint', async () => {
  let captured;
  const port = createAudioTranscriptionHttpPort({ fetchImpl: async (url, options) => {
    captured = { url: String(url), options }; return response('{"text":"hello"}');
  } });
  assert.deepEqual(await port(config, media, { language: 'en-US' }), { text: 'hello' });
  assert.equal(captured.url, 'http://127.0.0.1:5001/v1/audio/transcriptions');
  assert.equal(captured.options.redirect, 'error');
  assert.equal(captured.options.method, 'POST');
  assert.equal(captured.options.body.get('language'), 'en-US');
  assert.equal(captured.options.body.get('suppress_non_speech'), 'true');
  assert.equal(captured.options.body.get('file').type, 'audio/wav');
  assert.equal(captured.options.body.get('file').name, 'sample.wav');
});

test('rejects remote endpoints, redirects, invalid JSON and oversized responses before accepting a transcript', async () => {
  const port = createAudioTranscriptionHttpPort({ fetchImpl: async () => response('{"text":"ok"}') });
  await assert.rejects(port({ ...config, api_server: 'https://example.test' }, media));
  const redirect = createAudioTranscriptionHttpPort({ fetchImpl: async (_url, options) => {
    assert.equal(options.redirect, 'error'); throw new TypeError('redirect blocked');
  } });
  await assert.rejects(redirect(config, media));
  const malformed = createAudioTranscriptionHttpPort({ fetchImpl: async () => response('not json') });
  await assert.rejects(malformed(config, media));
  const tooLarge = createAudioTranscriptionHttpPort({ maxResponseBytes: 8, fetchImpl: async () => response('{"text":"long"}') });
  await assert.rejects(tooLarge(config, media), RangeError);
});

test('時刻形式が拒否された場合は内容形式へ一度だけ戻す', async () => {
  const formats = [];
  const port = createAudioTranscriptionHttpPort({ fetchImpl: async (url, options) => {
    formats.push([String(url), typeof options.body === 'string' ? JSON.parse(options.body) : options.body.get('language')]);
    return formats.length === 1 ? response('{}', { status: 400 }) : response('{"text":"hello"}');
  } });
  assert.deepEqual(await port(config, media, { timestamps: true }), { text: 'hello' });
  assert.deepEqual(formats, [
    ['http://127.0.0.1:5001/api/extra/transcribe', { audio_data: media.data_base64, language: 'auto', suppress_non_speech: true, return_timestamps: true }],
    ['http://127.0.0.1:5001/v1/audio/transcriptions', 'auto']
  ]);
});

test('KoboldCpp の単語時刻を字幕照合用の区間へ渡す', async () => {
  const port = createAudioTranscriptionHttpPort({ fetchImpl: async () => response(
    '{"text":"hello world","words":[{"word":"hello","start":0.1,"end":0.5},{"word":"world","start":0.6,"end":1}]}') });
  const result = await port(config, media, { timestamps: true });
  assert.deepEqual(result.segments, [{ text: 'hello', start: 0.1, end: 0.5 }, { text: 'world', start: 0.6, end: 1 }]);
});
