import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { registerVideoEditIpc } from '../../src/electron/video-edit-ipc.js';

test('動画一覧のページをまたいだ参照を保持し、再読み込みで破棄する', async () => {
  const handlers = new Map(), window = { webContents: { id: 1, getURL: () => 'file:///app' } };
  const event = { sender: { id: 1 }, senderFrame: { parent: null, url: 'file:///app' } };
  const refs = ['abc', 'abd'].map(suffix => ({ kind: 'video', id: '12345678-1234-4234-8234-123456789' + suffix,
    sha256: 'a'.repeat(64), created: '2026-12-27T00:00:00.000Z' }));
  const dispose = registerVideoEditIpc({ ipcMain: { handle: (key, fn) => handlers.set(key, fn), removeHandler: key => handlers.delete(key) },
    getMainWindow: () => window, chooseFile: async () => null, revealFile: async () => {},
    getRuntime: async () => ({ storage: { list: async ({ offset }) => ({ records: [refs[offset ? 1 : 0]], nextOffset: offset ? null : 50 }),
      setFavorite: async () => true } }) });
  const call = (key, ...args) => handlers.get('ataraxia:video-edit:' + key)(event, ...args);
  const a = await call('list', 0), b = await call('list', a.nextOffset);
  assert.equal(b.nextOffset, null); assert.equal(await call('favorite', { source: a.records[0], favorite: true }), true);
  await call('list', 0);
  await assert.rejects(async () => call('favorite', { source: b.records[0], favorite: true }), /authorized/u);
  assert.throws(() => call('list', -1)); await dispose();
});

test('動画編集IPCは選択済みの識別子だけを許可し派生元を維持する', async () => {
  const handlers = new Map(), ipcMain = { handle: (key, fn) => handlers.set(key, fn), removeHandler: key => handlers.delete(key) };
  const window = { webContents: { id: 4, getURL: () => 'file:///app' } };
  const event = { sender: { id: 4 }, senderFrame: { parent: null, url: 'file:///app' } };
  const source = { kind: 'video', id: '12345678-1234-4234-8234-123456789abc', sha256: 'a'.repeat(64) };
  const result = { ...source, id: '12345678-1234-4234-8234-123456789abd' };
  let revealed = null, selected = path.resolve('synthetic.mp4'), confirmed = false;
  const dispose = registerVideoEditIpc({ ipcMain, getMainWindow: () => window, chooseFile: async () => selected,
    authorizeOrigin: async origin => origin.project === 'Sample',
    confirmQuality: async () => confirmed,
    revealFile: file => { revealed = file; }, getRuntime: async canRead => ({
      assess: async ({ source: ref, description, compareSubtitles, compareMotion }) => {
        assert.equal(canRead(ref), true);
        assert.equal(compareSubtitles, ['subtitles', 'both'].includes(confirmed));
        assert.equal(compareMotion, ['motion', 'both'].includes(confirmed));
        return { status: 'pass', description };
      },
      importVideo: async file => { assert.equal(file, selected); return source; },
      edit: async ({ source: ref, edit }) => { assert.equal(canRead(ref), true); assert.equal(edit.speed, 2); return result; },
      storage: { setFavorite: async (ref, value) => { assert.equal(canRead(ref), true); return value; },
        list: async () => [{ ...source, created: '2026-12-27T00:00:00.000Z', generation: {
          modelId: 'ltxv-2b-098-fp8', modelSha256: 'b'.repeat(64), encoderSha256: 'c'.repeat(64),
          settings: { prompt: 'Synthetic scene', negative: 'blur' }, image: { private: true } } }],
        read: async ref => { assert.equal(canRead(ref), true); return { path: 'verified.mp4' }; } }
    }) });
  const call = (name, ...args) => handlers.get('ataraxia:video-edit:' + name)(event, ...args);
  await assert.rejects(handlers.get('ataraxia:video-edit:select')({ ...event, sender: { id: 5 } }), /Untrusted/u);
  await assert.rejects(call('run', { source, edit: {} }), /authorized/u);
  const listed = (await call('list'))[0];
  assert.equal(listed.id, source.id);
  assert.equal(listed.generation.settings.prompt, 'Synthetic scene');
  assert.equal(listed.generation.modelSha256, 'b'.repeat(64));
  assert.equal(listed.generation.image, undefined);
  const originSession = { project: 'Sample', session: 'session-test' };
  await assert.rejects(call('select', { project: 'Other', session: 'session-test' }), /origin/u);
  const imported = await call('select', originSession);
  assert.equal(imported.name, 'synthetic.mp4'); assert.deepEqual(imported.originSession, originSession);
  assert.equal(await call('favorite', { source, favorite: true }), true);
  assert.throws(() => call('favorite', { source, favorite: 'true' }));
  assert.equal(await call('quality', { source, description: 'scene' }), null);
  assert.throws(() => call('quality', { source, description: '' }));
  confirmed = true;
  assert.deepEqual(await call('quality', { source, description: 'scene' }), { status: 'pass', description: 'scene' });
  confirmed = 'subtitles';
  assert.deepEqual(await call('quality', { source, description: 'scene' }), { status: 'pass', description: 'scene' });
  for (const choice of ['motion', 'both']) {
    confirmed = choice;
    assert.deepEqual(await call('quality', { source, description: 'scene' }), { status: 'pass', description: 'scene' });
  }
  const edited = await call('run', { source, edit: { speed: 2 } });
  assert.equal(edited.id, result.id); assert.deepEqual(edited.originSession, originSession);
  await call('reveal', result); assert.equal(revealed, 'verified.mp4');
  await assert.rejects(call('run', { source: { ...source, sha256: 'b'.repeat(64) } }), /authorized/u);
  selected = null; assert.equal(await call('select'), null);
  dispose(); assert.equal(handlers.size, 0);
});
