import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { registerAudioMixingIpc } from '../../src/electron/audio-mixing-ipc.js';
import { createSyntheticSpeechWave, createSyntheticStereoWave } from '../../src/electron/gui-smoke-speech.js';

test('音声混合IPCは選択済み素材だけを読み、取消時に保存しない', async () => {
  const handlers = new Map();
  const ipcMain = { handle: (key, fn) => handlers.set(key, fn), removeHandler: key => handlers.delete(key) };
  const window = { webContents: { id: 7, getURL: () => 'file:///app' } };
  const event = { sender: { id: 7 }, senderFrame: { parent: null, url: 'file:///app' } };
  const source = path.resolve('synthetic.wav');
  let destination = null, reads = 0, writes = 0;
  const dispose = registerAudioMixingIpc({ ipcMain, getMainWindow: () => window, createId: () => 'track1',
    chooseFiles: async () => [source], chooseDestination: async () => destination,
    readFile: async file => { assert.equal(file, source); reads++; return createSyntheticSpeechWave(); },
    writeFile: async (file, bytes) => { assert.equal(file, destination); assert.ok(bytes.length > 44); writes++; return 'mix.wav'; } });
  const select = handlers.get('ataraxia:audio-mix:select'), run = handlers.get('ataraxia:audio-mix:run');
  await assert.rejects(select({ ...event, sender: { id: 8 } }), /Untrusted/u);
  await assert.rejects(run(event, { tracks: [{ id: 'unknown' }], normalize: false }));
  assert.deepEqual(await select(event), [{ id: 'track1', name: 'synthetic.wav' }]);
  const request = { tracks: [{ id: 'track1', offsetMs: 0, gain: 1, loopMs: null }], normalize: true };
  assert.deepEqual(await run(event, request), { cancelled: true });
  assert.equal(reads, 0); assert.equal(writes, 0);
  destination = path.resolve('mix.wav');
  assert.deepEqual(await run(event, request), { cancelled: false, name: 'mix.wav' });
  assert.equal(reads, 2); assert.equal(writes, 1);
  const effect = handlers.get('ataraxia:audio-mix:effect');
  const generated = await effect(event, { kind: 'noise', durationMs: 100, volume: 0.5, seed: 1, loop: true });
  assert.equal(generated.cancelled, false); assert.equal(generated.name, 'mix.wav');
  assert.equal(generated.observation.durationMs, 100); assert.equal(generated.observation.format, 'PCM16');
  assert.equal(typeof generated.observation.seamStep, 'number');
  await assert.rejects(effect(event, { kind: 'invalid' }));
  assert.equal(writes, 2);
  assert.throws(() => handlers.get('ataraxia:audio-mix:cancel')({ ...event, senderFrame: { parent: {}, url: 'file:///app' } }), /Untrusted/u);
  dispose(); assert.equal(handlers.size, 0);
});

test('管理音素材の混合は実行時にも権限を再確認し派生元を記録する', async () => {
  const handlers = new Map(), window = { webContents: { id: 1, getURL: () => 'file:///app' } };
  const event = { sender: { id: 1 }, senderFrame: { parent: null, url: 'file:///app' } };
  const ref = { kind: 'audio', id: '12345678-1234-4234-8234-123456789abc', sha256: 'a'.repeat(64) };
  let permitted = true, metadata;
  const dispose = registerAudioMixingIpc({ ipcMain: { handle: (key, fn) => handlers.set(key, fn), removeHandler: key => handlers.delete(key) },
    getMainWindow: () => window, createId: () => 'track1', chooseFiles: async () => null, chooseDestination: async () => 'out.wav',
    readFile: async () => {}, writeFile: async () => 'out.wav',
    readGallery: async () => { if (!permitted) throw new Error('revoked'); return { ...ref,
      metadata: { label: 'sample' }, bytes: createSyntheticSpeechWave() }; },
    registerGenerated: async (_bytes, value) => { metadata = value; } });
  const call = (name, ...args) => handlers.get('ataraxia:audio-mix:' + name)(event, ...args);
  const track = await call('gallery', ref);
  const request = { tracks: [{ id: track.id, gain: 1, offsetMs: 0, loopMs: null }], normalize: false, saveToGallery: true };
  assert.equal((await call('run', request)).gallerySaved, true);
  assert.deepEqual(metadata.parents, [ref]);
  permitted = false; await assert.rejects(call('run', request), /revoked/u);
  assert.equal(await call('forget-gallery', ref), true);
  await assert.rejects(call('run', request));
  dispose();
});

test('ステレオ分離は選択済み素材と明示保存先だけを使用する', async () => {
  const handlers = new Map(), window = { webContents: { id: 1, getURL: () => 'file:///app' } };
  const event = { sender: { id: 1 }, senderFrame: { parent: null, url: 'file:///app' } };
  let destination = null, reads = 0, writes = 0;
  const dispose = registerAudioMixingIpc({ ipcMain: { handle: (key, fn) => handlers.set(key, fn), removeHandler: key => handlers.delete(key) },
    getMainWindow: () => window, createId: () => 'one', chooseFiles: async () => [path.resolve('input.wav')],
    chooseDestination: async () => destination, readFile: async () => { reads++; return createSyntheticStereoWave(); },
    writeFile: async () => { writes++; return 'center.wav'; } });
  const call = (name, ...args) => handlers.get('ataraxia:audio-mix:' + name)(event, ...args);
  await call('select');
  await assert.rejects(call('separate', { id: 'unknown', stem: 'center' }));
  assert.deepEqual(await call('separate', { id: 'one', stem: 'center' }), { cancelled: true });
  assert.equal(reads, 0); assert.equal(writes, 0);
  destination = path.resolve('center.wav');
  assert.deepEqual(await call('separate', { id: 'one', stem: 'center' }), { cancelled: false, name: 'center.wav' });
  assert.deepEqual(await call('separate', { id: 'one', stem: 'percussive' }), { cancelled: false, name: 'center.wav' });
  await assert.rejects(call('separate', { id: 'one', stem: 'vocals' }));
  assert.equal(reads, 4); assert.equal(writes, 2); dispose();
});

test('参照音による分離は異なる選択済み素材だけを読み直して保存する', async () => {
  const handlers = new Map(), window = { webContents: { id: 1, getURL: () => 'file:///app' } };
  const event = { sender: { id: 1 }, senderFrame: { parent: null, url: 'file:///app' } };
  let next = 0, reads = 0, writes = 0, change = false;
  const dispose = registerAudioMixingIpc({ ipcMain: { handle: (key, fn) => handlers.set(key, fn), removeHandler: key => handlers.delete(key) },
    getMainWindow: () => window, createId: () => 'track' + ++next,
    chooseFiles: async () => [path.resolve('mix.wav'), path.resolve('reference.wav')], chooseDestination: async () => 'out.wav',
    readFile: async () => { reads++; const bytes = createSyntheticStereoWave(); if (change && reads === 7) bytes[44] ^= 1; return bytes; },
    writeFile: async () => { writes++; return 'out.wav'; } });
  const call = (name, value) => handlers.get('ataraxia:audio-mix:' + name)(event, value);
  try {
    await call('select');
    await assert.rejects(call('separate', { id: 'track1', referenceId: 'track1', stem: 'reference' }));
    await assert.rejects(call('separate', { id: 'track1', referenceId: 'unknown', stem: 'reference' }));
    await assert.rejects(call('separate', { id: 'track1', referenceId: 'track2', interferenceId: 'unknown', stem: 'reference' }));
    await assert.rejects(call('separate', { id: 'track1', referenceId: 'track2', interferenceId: 'track2', stem: 'reference' }));
    assert.deepEqual(await call('separate', { id: 'track1', referenceId: 'track2', stem: 'reference' }),
      { cancelled: false, name: 'out.wav' });
    assert.equal(reads, 4); assert.equal(writes, 1);
    change = true;
    await assert.rejects(call('separate', { id: 'track1', referenceId: 'track2', stem: 'residual' }), /changed/u);
    assert.equal(writes, 1);
  } finally { dispose(); }
});
