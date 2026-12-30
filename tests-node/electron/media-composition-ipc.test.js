import test from 'node:test';
import assert from 'node:assert/strict';
import { registerMediaCompositionIpc } from '../../src/electron/media-composition-ipc.js';
import { registerVideoGenerationIpc } from '../../src/electron/video-generation-ipc.js';

test('書き出しは列挙済み素材と有効な設定を要求し失効後は保存しない', async () => {
  const handlers = new Map(), ipcMain = { handle: (name, fn) => handlers.set(name, fn), removeHandler: name => handlers.delete(name) };
  const event = { sender: { id: 1 }, senderFrame: { parent: null, url: 'file:///app' } };
  const source = { kind: 'image', id: '12345678-1234-4234-8234-123456789abc', sha256: 'a'.repeat(64) };
  let permitted = true, exported = 0;
  const dispose = registerMediaCompositionIpc({ ipcMain, getMainWindow: () => ({ webContents: { id: 1, getURL: () => 'file:///app' } }),
    authorizeOrigin: async () => permitted, chooseExport: async () => 'synthetic.jpeg',
    getRuntime: async () => ({ list: async () => [{ ...source, originSession: { project: 'sample', session: 'session-test' } }],
      exportSource: async (ref, settings) => { exported++; assert.deepEqual(ref, source); assert.equal(settings.format, 'jpeg'); return 'synthetic.jpeg'; } }) });
  const call = (name, value) => handlers.get('ataraxia:media-composition:' + name)(event, value);
  assert.throws(() => call('export', { source, settings: { format: 'jpeg' } }), /authorized/u);
  await call('list');
  assert.throws(() => call('export', { source, settings: { format: 'mp4' } }));
  assert.equal(await call('export', { source, settings: { format: 'jpeg' } }), 'synthetic.jpeg');
  permitted = false;
  await assert.rejects(call('export', { source, settings: { format: 'jpeg' } }), /authorized/u);
  assert.equal(exported, 1); dispose();
});

test('合成素材の生成元が失効した場合は一覧と既存参照から利用できない', async () => {
  const handlers = new Map(), ipcMain = { handle: (name, fn) => handlers.set(name, fn), removeHandler: name => handlers.delete(name) };
  const window = { webContents: { id: 1, getURL: () => 'file:///app' } };
  const event = { sender: { id: 1 }, senderFrame: { parent: null, url: 'file:///app' } };
  const source = { kind: 'image', id: '12345678-1234-4234-8234-123456789abc', sha256: 'a'.repeat(64) };
  const originSession = { project: 'sample', session: 'session-example' };
  let allowed = true, rendered = 0;
  const dispose = registerMediaCompositionIpc({ ipcMain, getMainWindow: () => window,
    authorizeOrigin: async () => allowed,
    async getRuntime() { return { list: async () => [{ ...source, originSession, label: 'private' }],
      async render() { rendered++; } }; } });
  const call = (name, request) => handlers.get('ataraxia:media-composition:' + name)(event, request);
  assert.deepEqual(await call('list'), [{ ...source, label: 'private' }]);
  allowed = false;
  const plan = { width: 640, height: 360, scenes: [{ source, duration: 1 }], audio: [] };
  await assert.rejects(call('run', { plan }), /authorized/u);
  assert.deepEqual(await call('list'), []);
  assert.equal(rendered, 0);
  dispose();
});

test('動画ジョブの再試行は参照と生成元を再確認し、一覧に依頼本文を公開しない', async () => {
  const handlers = new Map(), ipcMain = { handle: (name, fn) => handlers.set(name, fn), removeHandler: name => handlers.delete(name) };
  const window = { webContents: { id: 1, getURL: () => 'file:///app' } };
  const event = { sender: { id: 1 }, senderFrame: { parent: null, url: 'file:///app' } };
  const image = { kind: 'image', id: '12345678-1234-4234-8234-123456789abc', sha256: 'a'.repeat(64) };
  const request = { prompt: 'sample', width: 512, height: 320, frames: 17, steps: 8, seed: 1, cfg: 3, image };
  let permitted = true, generated = 0, closed = false;
  const dispose = registerVideoGenerationIpc({ ipcMain, getMainWindow: () => window,
    listImages: async () => [image], confirm: async () => true,
    verifySources: async () => { if (!permitted) throw new Error('revoked'); },
    getRuntime: async () => ({ generate: async () => { generated++; return 'saved'; } }),
    createQueue: ({ execute }) => ({
      generate: value => execute(value), jobs: async () => [{ id: 'job', status: 'interrupted', request }],
      enqueue: async () => ({ id: 'queued', status: 'queued' }),
      retryQueued: async () => ({ id: 'job', status: 'queued' }),
      cancel: async () => ({ id: 'job', status: 'cancelled' }),
      retry: async () => execute(request), close: async () => { closed = true; }
    }) });
  const call = (name, value) => handlers.get('ataraxia:video-generation:' + name)(event, value);
  await call('images');
  assert.equal(await call('run', request), 'saved');
  assert.deepEqual(await call('enqueue', request), { id: 'queued', status: 'queued' });
  assert.deepEqual(await call('retry-queued', 'job'), { id: 'job', status: 'queued' });
  assert.deepEqual(await call('cancel-job', 'job'), { id: 'job', status: 'cancelled' });
  assert.deepEqual(await call('jobs'), [{ id: 'job', status: 'interrupted', stage: undefined, progress: undefined }]);
  permitted = false;
  await assert.rejects(call('retry', 'job'), /revoked/u);
  await assert.rejects(call('enqueue', request), /revoked/u);
  await assert.rejects(call('retry-queued', 'job'), /revoked/u);
  assert.equal(generated, 1);
  await dispose(); assert.equal(closed, true); assert.equal(handlers.size, 0);
});

test('合成IPCは列挙した素材と許可された生成元だけを使用する', async () => {
  const handlers = new Map(), ipcMain = { handle: (name, fn) => handlers.set(name, fn), removeHandler: name => handlers.delete(name) };
  const window = { webContents: { id: 1, getURL: () => 'file:///app' } };
  const event = { sender: { id: 1 }, senderFrame: { parent: null, url: 'file:///app' } };
  const source = { kind: 'image', id: '12345678-1234-4234-8234-123456789abc', sha256: 'a'.repeat(64) };
  const plan = { width: 640, height: 360, scenes: [{ source, duration: 1 }], audio: [] };
  let rendered = 0;
  const dispose = registerMediaCompositionIpc({ ipcMain, getMainWindow: () => window,
    authorizeOrigin: async origin => origin.project === 'sample',
    async getRuntime(canRead) { return { list: async () => [{ ...source, label: 'synthetic' }],
      async render() { assert.equal(canRead(source), true); rendered++; return { kind: 'video' }; } }; } });
  const call = (name, value) => handlers.get('ataraxia:media-composition:' + name)(event, value);
  assert.throws(() => handlers.get('ataraxia:media-composition:list')({ ...event, sender: { id: 2 } }));
  assert.throws(() => call('run', { plan }), /authorized/u);
  assert.equal((await call('list'))[0].id, source.id);
  assert.throws(() => call('run', { plan: { ...plan, scenes: [{ source: { ...source, sha256: 'b'.repeat(64) }, duration: 1 }] } }));
  await assert.rejects(call('run', { plan, originSession: { project: 'other', session: 'session-test' } }));
  assert.equal(rendered, 0);
  assert.deepEqual(await call('run', { plan }), { kind: 'video' });
  dispose(); assert.equal(handlers.size, 0);
});

test('動画生成IPCは未選択画像と未承認の生成を拒否する', async () => {
  const handlers = new Map(), ipcMain = { handle: (name, fn) => handlers.set(name, fn), removeHandler: name => handlers.delete(name) };
  const window = { webContents: { id: 1, getURL: () => 'file:///app' } };
  const event = { sender: { id: 1 }, senderFrame: { parent: null, url: 'file:///app' } };
  const image = { kind: 'image', id: '12345678-1234-4234-8234-123456789abc', sha256: 'a'.repeat(64) };
  const video = { ...image, kind: 'video' };
  const settings = { prompt: 'sample', width: 512, height: 320, frames: 17, steps: 8, seed: 1, cfg: 3 };
  let approved = false, generated = 0;
  const dispose = registerVideoGenerationIpc({ ipcMain, getMainWindow: () => window,
    listImages: async () => [image], listVideos: async () => [video], confirm: async () => approved,
    async getRuntime(canRead, canReadVideo) { return { async generate(request) {
      if (request.transform) assert.equal(canReadVideo(request.transform.source), true);
      else if (request.continueVideo) assert.equal(canReadVideo(request.continueVideo), true);
      else assert.equal(canRead(request.endImage), true);
      generated++; return 'saved'; } }; } });
  const call = (name, request) => handlers.get('ataraxia:video-generation:' + name)(event, request);
  assert.throws(() => call('run', { ...settings, image }));
  await call('images');
  assert.equal(await call('run', { ...settings, endImage: image }), null);
  assert.equal(generated, 0); approved = true;
  assert.equal(await call('run', { ...settings, endImage: image }), 'saved');
  assert.throws(() => call('run', { ...settings, continueVideo: video }));
  await call('videos');
  assert.equal(await call('run', { ...settings, continueVideo: video }), 'saved');
  assert.throws(() => call('run', { ...settings, image, continueVideo: video }));
  assert.equal(await call('run', { ...settings, transform: { source: video, start: 1, strength: 0.65 } }), 'saved');
  assert.throws(() => call('run', { ...settings, transform: { source: { ...video, sha256: 'b'.repeat(64) }, start: 1, strength: 0.65 } }));
  await dispose(); assert.equal(handlers.size, 0);
});

test('口唇同期IPCは列挙済み音声と画像の組だけを渡す', async () => {
  const handlers = new Map(), ipcMain = { handle: (name, fn) => handlers.set(name, fn), removeHandler: name => handlers.delete(name) };
  const window = { webContents: { id: 1, getURL: () => 'file:///app' } };
  const event = { sender: { id: 1 }, senderFrame: { parent: null, url: 'file:///app' } };
  const image = { kind: 'image', id: '12345678-1234-4234-8234-123456789abc', sha256: 'a'.repeat(64) };
  const audio = { kind: 'audio', id: '12345678-1234-4234-8234-123456789abd', sha256: 'b'.repeat(64) };
  const settings = { prompt: 'sample', width: 512, height: 320, frames: 17, steps: 8, seed: 1, cfg: 1 };
  const dispose = registerVideoGenerationIpc({ ipcMain, getMainWindow: () => window, listImages: async () => [image],
    listAudio: async () => [audio], confirm: async () => true, async getRuntime(canRead, _video, canReadAudio) {
      return { async generate(request) {
        assert.ok(canRead(request.image)); assert.ok(canReadAudio(request.lipSync.audio)); return 'saved';
      } };
    } });
  const call = (name, request) => handlers.get('ataraxia:video-generation:' + name)(event, request);
  assert.throws(() => call('run', { ...settings, image, lipSync: { audio } }));
  await call('images'); await call('audios');
  assert.throws(() => call('run', { ...settings, image, lipSync: { audio: { ...audio, sha256: 'c'.repeat(64) } } }));
  assert.equal(await call('run', { ...settings, image, lipSync: { audio } }), 'saved');
  await dispose(); assert.equal(handlers.size, 0);
});

test('動画の再利用条件は元素材を再列挙し、取消された参照を返さない', async () => {
  const handlers = new Map(), ipcMain = { handle: (name, fn) => handlers.set(name, fn), removeHandler: name => handlers.delete(name) };
  const window = { webContents: { id: 1, getURL: () => 'file:///app' } };
  const event = { sender: { id: 1 }, senderFrame: { parent: null, url: 'file:///app' } };
  const image = { kind: 'image', id: '12345678-1234-4234-8234-123456789abc', sha256: 'a'.repeat(64) };
  const audio = { kind: 'audio', id: '12345678-1234-4234-8234-123456789abd', sha256: 'b'.repeat(64) };
  const video = { kind: 'video', id: '12345678-1234-4234-8234-123456789abe', sha256: 'c'.repeat(64) };
  let allowed = true;
  const dispose = registerVideoGenerationIpc({ ipcMain, getMainWindow: () => window,
    listImages: async () => [image], listAudio: async () => allowed ? [audio] : [],
    listVideos: async options => {
      assert.equal(options.includeRecipeSources, true);
      return [{ ...video, generation: { settings: { prompt: 'synthetic' }, lipSync: true }, recipeSources: { image, audio } }];
    }, confirm: async () => true, getRuntime: async () => ({}) });
  const list = () => handlers.get('ataraxia:video-generation:videos')(event);
  const [available] = await list();
  assert.equal(available.sourcesAvailable, true); assert.deepEqual(available.sources, { image, audio });
  allowed = false;
  const [revoked] = await list();
  assert.equal(revoked.sourcesAvailable, false); assert.equal(revoked.sources, undefined);
  await dispose();
});

test('動画生成の参照一覧は古い素材をページで返し、別ページの派生元も照合する', async () => {
  const handlers = new Map(), window = { webContents: { id: 1, getURL: () => 'file:///app' } };
  const event = { sender: { id: 1 }, senderFrame: { parent: null, url: 'file:///app' } };
  const record = (n, kind) => ({ kind, id: '12345678-1234-4234-8234-' + n.toString(16).padStart(12, '0'), sha256: 'a'.repeat(64) });
  const images = Array.from({ length: 101 }, (_, i) => record(i + 1, 'image'));
  const audios = Array.from({ length: 101 }, (_, i) => record(i + 201, 'audio'));
  const videos = Array.from({ length: 51 }, (_, i) => record(i + 401, 'video'));
  videos[0].generation = { settings: { prompt: 'synthetic' } };
  videos[0].recipeSources = { image: images[100], audio: audios[100], video: videos[50] };
  const dispose = registerVideoGenerationIpc({ ipcMain: { handle: (key, fn) => handlers.set(key, fn), removeHandler: key => handlers.delete(key) },
    getMainWindow: () => window, listImages: async () => images,
    listAudio: async ({ offset = 0, limit = audios.length } = {}) => audios.slice(offset, offset + limit),
    listVideos: async () => videos,
    confirm: async () => true, getRuntime: async () => ({}) });
  const call = (name, offset) => handlers.get('ataraxia:video-generation:' + name)(event, offset);
  assert.equal((await call('images', 100))[0].id, images[100].id);
  assert.equal((await call('audios', 100))[0].id, audios[100].id);
  assert.equal((await call('videos', 50))[0].id, videos[50].id);
  assert.equal((await call('videos', 0))[0].sourcesAvailable, true);
  for (const offset of [-1, 1.5, 100001, '100']) assert.throws(() => call('images', offset));
  await dispose();
});
