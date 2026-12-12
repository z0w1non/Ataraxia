import test from 'node:test';
import assert from 'node:assert/strict';
import { createAudioTranscriptionApplication, createImageCaptionApplication } from '../../src/application/media-tools-application.js';

const png = Buffer.from('89504e470d0a1a0a00000000', 'hex');
const wav = Buffer.from('RIFF0000WAVEfmt ', 'ascii');
const image = { path: 'images/a.png', mime_type: 'image/png', data_base64: png.toString('base64'), byte_length: png.length };
const audio = { path: 'audio/a.wav', mime_type: 'audio/wav', data_base64: wav.toString('base64'), byte_length: wav.length };
const localVision = { protocol: 'openai-chat-completions', api_server: 'http://127.0.0.1:5001', generate_path: '/v1/chat/completions', model_id: 'vision-local', input_media_types: ['image'] };
const kobold = { protocol: 'koboldcpp', api_server: 'http://localhost:5001', generate_path: '/api/v1/generate', model_id: '' };

test('caption application requires a declared loopback vision profile and returns bounded editable text', async () => {
  let captured;
  const app = createImageCaptionApplication({ getProfile: async () => localVision,
    sendCompletion: async (config, request) => { captured = { config, request }; return { choices: [{ finish_reason: 'stop', message: { content: 'A simple diagram.' } }] }; } });
  assert.deepEqual(await app.caption({ media: image, prompt: 'Describe labels' }),
    { image_path: 'images/a.png', caption: 'A simple diagram.', model_id: 'vision-local' });
  assert.equal(captured.request.messages[0].content[1].image_url.url, `data:image/png;base64,${image.data_base64}`);
  const unsupported = createImageCaptionApplication({ getProfile: async () => ({ ...localVision, input_media_types: [] }),
    sendCompletion: async () => { throw new Error('must not send'); } });
  await assert.rejects(unsupported.caption({ media: image }));
  const remote = createImageCaptionApplication({ getProfile: async () => ({ ...localVision, api_server: 'https://model.example.test' }),
    sendCompletion: async () => { throw new Error('must not send'); } });
  await assert.rejects(remote.caption({ media: image }));
});

test('audio transcription application validates a local KoboldCpp profile, media, language, and response before returning draft text', async () => {
  let captured;
  const app = createAudioTranscriptionApplication({ getProfile: async () => kobold,
    transcribe: async (...args) => { captured = args; return { text: 'Recognized words' }; } });
  assert.deepEqual(await app.transcribe({ media: audio }),
    { audio_path: 'audio/a.wav', transcript: 'Recognized words', language: 'auto' });
  assert.equal(captured[1].data_base64, audio.data_base64);
  assert.equal(captured[2].language, 'auto');
  const unsupported = createAudioTranscriptionApplication({ getProfile: async () => ({ ...kobold, protocol: 'openai-chat-completions' }),
    transcribe: async () => { throw new Error('must not send'); } });
  await assert.rejects(unsupported.transcribe({ media: audio }));
  await assert.rejects(app.transcribe({ media: audio, language: '../en' }));
  const malformed = createAudioTranscriptionApplication({ getProfile: async () => kobold,
    transcribe: async () => ({ text: '  ' }) });
  await assert.rejects(malformed.transcribe({ media: audio }));
});

test('audio transcription accepts bounded FLAC and rejects unsafe media or remote profiles before sending', async () => {
  const bytes = Buffer.from('664c614300000000', 'hex');
  const flac = { path: 'audio/sample.flac', mime_type: 'audio/flac',
    data_base64: bytes.toString('base64'), byte_length: bytes.length };
  const requests = [];
  const app = createAudioTranscriptionApplication({ getProfile: async () => kobold,
    transcribe: async (_config, media) => { requests.push(media); return { text: '  FLAC transcript  ' }; } });
  assert.deepEqual(await app.transcribe({ media: flac, language: 'en-US' }), {
    audio_path: 'audio/sample.flac', transcript: 'FLAC transcript', language: 'en-US',
  });
  for (const media of [
    { ...flac, path: '../sample.flac' },
    { ...flac, path: 'audio/sample.wav' },
    { ...flac, path: 'audio/safe\r\nX.flac' },
    { ...flac, byte_length: 10_485_761 },
  ]) await assert.rejects(app.transcribe({ media }));
  const remote = createAudioTranscriptionApplication({ getProfile: async () => ({ ...kobold, api_server: 'http://192.168.1.2:5001' }),
    transcribe: async () => { throw new Error('remote profile must not be sent'); } });
  await assert.rejects(remote.transcribe({ media: flac }), /loopback/u);
  assert.equal(requests.length, 1);
});
