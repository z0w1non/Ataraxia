import test from 'node:test';
import assert from 'node:assert/strict';
import { registerAudioGalleryIpc } from '../../src/electron/audio-gallery-ipc.js';
import { createSyntheticStereoWave } from '../../src/electron/gui-smoke-speech.js';

test('音声一覧の参照はページをまたいで有効になり再読み込みで失効する', async () => {
  const handlers = new Map(), window = { webContents: { id: 1, getURL: () => 'file:///app' } };
  const event = { sender: { id: 1 }, senderFrame: { parent: null, url: 'file:///app' } };
  const refs = ['abc', 'abd'].map(suffix => ({ kind: 'audio', id: '12345678-1234-4234-8234-123456789' + suffix,
    sha256: 'a'.repeat(64), metadata: { label: 'synthetic' } }));
  const storage = { list: async ({ offset }) => ({ records: [refs[offset ? 1 : 0]], nextOffset: offset ? null : 100 }),
    read: async () => ({ bytes: createSyntheticStereoWave() }), save: async () => {}, setFavorite: async () => {}, revoke: async () => {} };
  const gallery = registerAudioGalleryIpc({ ipcMain: { handle: (key, fn) => handlers.set(key, fn), removeHandler: key => handlers.delete(key) },
    getMainWindow: () => window, storage, chooseAudio: async () => null, readFile: async () => {},
    chooseDestination: async () => null, writeFile: async () => {}, confirmRevoke: async () => true });
  const call = (key, ...args) => handlers.get('ataraxia:audio-gallery:' + key)(event, ...args);
  const a = await call('list', 0), b = await call('list', a.nextOffset);
  assert.equal(b.nextOffset, null); assert.equal(await call('favorite', a.records[0], true), true);
  await call('list', 0);
  assert.throws(() => call('preview', b.records[0]));
  assert.throws(() => call('list', -1)); gallery.dispose();
});

test('音素材IPCは送信元と参照を検証し取消後の再生を拒否する', async () => {
  const handlers = new Map(), records = new Map();
  const ref = { kind: 'audio', id: '12345678-1234-4234-8234-123456789abc', sha256: 'a'.repeat(64) };
  const window = { webContents: { id: 1, getURL: () => 'file:///app' } };
  const event = { sender: { id: 1 }, senderFrame: { parent: null, url: 'file:///app' } };
  const storage = {
    save: async (_bytes, metadata) => { records.set(ref.id, { ...ref, metadata }); return ref; },
    read: async () => ({ ...records.get(ref.id), bytes: createSyntheticStereoWave() }),
    list: async () => [...records.values()], setFavorite: async () => {}, revoke: async () => records.clear()
  };
  const gallery = registerAudioGalleryIpc({ ipcMain: { handle: (key, fn) => handlers.set(key, fn), removeHandler: key => handlers.delete(key) },
    getMainWindow: () => window, storage, chooseAudio: async () => 'C:/synthetic.wav', readFile: async () => Uint8Array.of(1),
    chooseDestination: async () => 'C:/out.wav', writeFile: async () => 'out.wav', confirmRevoke: async () => true });
  const call = (name, ...args) => handlers.get('ataraxia:audio-gallery:' + name)(event, ...args);
  assert.throws(() => handlers.get('ataraxia:audio-gallery:list')({ ...event, sender: { id: 2 } }));
  assert.throws(() => call('preview', ref));
  const saved = await call('import', 'music');
  assert.equal(saved.metadata.kind, 'music');
  assert.match(await call('preview', ref), /^data:audio\/wav;base64,/u);
  const peaks = await call('thumbnail', ref);
  assert.equal(peaks.length, 96); assert.equal(peaks[0], 1000 / 32768);
  assert.equal(await call('favorite', ref, true), true);
  assert.equal(await call('revoke', ref), true);
  assert.throws(() => call('preview', ref));
  assert.throws(() => call('thumbnail', ref));
  assert.deepEqual(await call('list'), []);
  gallery.dispose(); assert.equal(handlers.size, 0);
});
