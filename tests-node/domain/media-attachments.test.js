import test from 'node:test';
import assert from 'node:assert/strict';
import { createImageCaptionRequest, validateWorkspaceMedia } from '../../src/domain/media-attachments.js';

const pngBytes = Buffer.from('89504e470d0a1a0a00000000', 'hex');
const audioBytes = Buffer.from('RIFF0000WAVEfmt ', 'ascii');

test('validates bounded image and audio workspace media by safe path, extension, MIME, bytes, and signature', () => {
  const image = validateWorkspaceMedia({ path: 'images/diagram.png', mime_type: 'image/png',
    data_base64: pngBytes.toString('base64'), byte_length: pngBytes.length }, 'image');
  assert.equal(image.path, 'images/diagram.png');
  const audio = validateWorkspaceMedia({ path: 'audio/sample.wav', mime_type: 'audio/wav',
    data_base64: audioBytes.toString('base64'), byte_length: audioBytes.length }, 'audio');
  assert.equal(audio.mime_type, 'audio/wav');
});

test('rejects traversal, absolute paths, unsupported media, mismatched length, bad base64, and false signatures', () => {
  const source = { path: 'images/diagram.png', mime_type: 'image/png',
    data_base64: pngBytes.toString('base64'), byte_length: pngBytes.length };
  for (const path of ['../secret.png', 'C:/secret.png', '/secret.png', 'images\\..\\secret.png']) {
    assert.throws(() => validateWorkspaceMedia({ ...source, path }, 'image'));
  }
  assert.throws(() => validateWorkspaceMedia({ ...source, mime_type: 'image/jpeg' }, 'image'));
  assert.throws(() => validateWorkspaceMedia({ ...source, byte_length: source.byte_length + 1 }, 'image'));
  assert.throws(() => validateWorkspaceMedia({ ...source, data_base64: '%%%bad%%%' }, 'image'));
  assert.throws(() => validateWorkspaceMedia({ ...source, data_base64: Buffer.from('not an image').toString('base64'),
    byte_length: Buffer.byteLength('not an image') }, 'image'));
  const padded = Buffer.concat([pngBytes, Buffer.from([1])]);
  const canonical = padded.toString('base64');
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const paddingCharacter = canonical.at(-3);
  const nonCanonical = `${canonical.slice(0, -3)}${alphabet[alphabet.indexOf(paddingCharacter) | 1]}==`;
  assert.throws(() => validateWorkspaceMedia({ ...source, data_base64: nonCanonical, byte_length: padded.length }, 'image'));
  assert.throws(() => validateWorkspaceMedia({ ...source, path: 'image.svg', mime_type: 'image/svg+xml' }, 'image'));
});

test('accepts bounded FLAC audio and rejects audio path, MIME, byte limit, and signature mismatches', () => {
  const bytes = Buffer.from('664c614300000000', 'hex');
  const audio = { path: 'audio/sample.flac', mime_type: 'audio/flac',
    data_base64: bytes.toString('base64'), byte_length: bytes.length };
  assert.equal(validateWorkspaceMedia(audio, 'audio').path, audio.path);
  for (const candidate of [
    { ...audio, path: '../sample.flac' },
    { ...audio, path: 'audio/sample.wav' },
    { ...audio, mime_type: 'audio/wav' },
    { ...audio, path: 'audio/safe\r\nX.flac' },
    { ...audio, byte_length: 10_485_761 },
    { ...audio, data_base64: Buffer.from('not FLAC').toString('base64'), byte_length: 8 },
  ]) assert.throws(() => validateWorkspaceMedia(candidate, 'audio'));
});

test('creates an image caption request that marks visual instructions as untrusted and bounds the user prompt', () => {
  const media = { path: 'images/diagram.png', mime_type: 'image/png',
    data_base64: pngBytes.toString('base64'), byte_length: pngBytes.length };
  const request = createImageCaptionRequest({ modelId: 'local-vision', media, prompt: 'Describe labels' });
  assert.equal(request.model, 'local-vision');
  assert.equal(request.messages[0].role, 'user');
  assert.match(request.messages[0].content[0].text, /untrusted data/u);
  assert.match(request.messages[0].content[0].text, /Describe labels/u);
  assert.equal(request.messages[0].content[1].image_url.url, `data:image/png;base64,${media.data_base64}`);
  assert.throws(() => createImageCaptionRequest({ modelId: 'local-vision', media, prompt: 'x'.repeat(1001) }));
  assert.throws(() => createImageCaptionRequest({ modelId: 'bad model', media, prompt: '' }));
});
