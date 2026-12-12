import test from 'node:test';
import assert from 'node:assert/strict';
import { inspectMicrophoneWaveMedia } from '../../src/electron/microphone-wave-diagnostics.js';
import { readFile } from 'node:fs/promises';

function waveFixture(payloadByteLength = 4) {
  const bytes = Buffer.alloc(44 + payloadByteLength);
  bytes.write('RIFF', 0, 'ascii'); bytes.writeUInt32LE(bytes.length - 8, 4); bytes.write('WAVE', 8, 'ascii');
  bytes.write('fmt ', 12, 'ascii'); bytes.writeUInt32LE(16, 16); bytes.writeUInt16LE(1, 20);
  bytes.writeUInt16LE(1, 22); bytes.writeUInt32LE(16_000, 24); bytes.writeUInt32LE(32_000, 28);
  bytes.writeUInt16LE(2, 32); bytes.writeUInt16LE(16, 34); bytes.write('data', 36, 'ascii'); bytes.writeUInt32LE(bytes.length - 44, 40);
  return { path: 'audio/microphone.wav', mime_type: 'audio/wav', data_base64: bytes.toString('base64'), byte_length: bytes.length };
}

test('validates the base64 IPC media contract as mono 16 kHz PCM WAV', () => {
  assert.equal(inspectMicrophoneWaveMedia(waveFixture()), true);
});

test('rejects incorrect media types, inconsistent lengths, and malformed WAV headers', () => {
  const valid = waveFixture();
  assert.equal(inspectMicrophoneWaveMedia({ ...valid, mime_type: 'audio/mpeg' }), false);
  assert.equal(inspectMicrophoneWaveMedia({ ...valid, byte_length: valid.byte_length + 1 }), false);
  assert.equal(inspectMicrophoneWaveMedia({ ...valid, data_base64: Buffer.from('not a wave').toString('base64'), byte_length: 10 }), false);
});

test('rejects noncanonical base64 padding bits', () => {
  const valid = waveFixture(2);
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const value = valid.data_base64;
  assert.ok(value.endsWith('=='));
  const index = alphabet.indexOf(value.at(-3));
  assert.ok(index >= 0 && index % 16 === 0);
  const malformed = `${value.slice(0, -3)}${alphabet[index + 1]}==`;
  assert.equal(inspectMicrophoneWaveMedia({ ...valid, data_base64: malformed }), false);
});

test('microphone WAV diagnostics use Web byte APIs without importing Node Buffer', async () => {
  const source = await readFile(new URL('../../src/electron/microphone-wave-diagnostics.js', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /node:buffer|\bBuffer\b/u);
});
