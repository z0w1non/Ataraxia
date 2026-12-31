import test from 'node:test';
import assert from 'node:assert/strict';
import { collectMediaGalleryEntries, connectMediaGallery } from '../../src/electron/media-gallery-ui.js';
import { loadMediaPages } from '../../src/electron/media-page-loading.js';
import { connectMediaExport } from '../../src/electron/media-export-ui.js';

test('書き出し設定は媒体切替で項目を切り替え、選択素材と設定を渡す', async () => {
  const names = ['format', 'quality', 'width', 'height', 'fps', 'rate', 'channels', 'bitrate', 'depth', 'run',
    'quality-row', 'size-row', 'fps-row', 'rate-row', 'channels-row', 'bitrate-row', 'depth-row'];
  const elements = new Map(names.map(name => [name, { value: '', listeners: new Map(),
    addEventListener(key, fn) { this.listeners.set(key, fn); }, removeEventListener(key) { this.listeners.delete(key); },
    replaceChildren() {} }]));
  const source = { kind: 'image', id: 'image' }, status = {};
  let entry = { type: 'image', id: 'image' }, request;
  const ui = connectMediaExport({ document: { querySelector: key => elements.get(key.replace('#media-export-', '')),
    createElement: () => ({}) }, selected: () => entry, status, format: key => key, isBusy: () => false,
    api: { list: async () => [source], export: async input => { request = input; return 'out.jpeg'; } } });
  const field = name => elements.get(name);
  field('format').value = 'jpeg'; field('quality').value = '72'; field('format').listeners.get('change')();
  await field('run').listeners.get('click')();
  assert.equal(request.source, source); assert.equal(request.settings.format, 'jpeg'); assert.equal(request.settings.quality, 72);
  entry = { type: 'video', id: 'video' }; ui.update();
  assert.equal(field('fps-row').hidden, false); assert.equal(field('depth-row').hidden, true);
  entry = { type: 'music', id: 'music' }; ui.update();
  assert.equal(field('depth-row').hidden, false); assert.equal(field('size-row').hidden, true);
  entry = { type: 'image', id: 'image' }; ui.update();
  assert.equal(field('format').value, 'jpeg'); assert.equal(field('quality').value, '72');
  ui.dispose();
});

test('メディア一覧は欠損で短いページの後も読み、不正な位置と重複を拒否する', async () => {
  const calls = [];
  const result = await loadMediaPages(async offset => {
    calls.push(offset);
    return offset === 0 ? { records: [], nextOffset: 50 } : { records: [{ id: 'older' }], nextOffset: null };
  });
  assert.deepEqual(calls, [0, 50]); assert.deepEqual(result, [{ id: 'older' }]);
  await assert.rejects(loadMediaPages(async () => ({ records: [], nextOffset: 0 })), /Invalid/u);
  await assert.rejects(loadMediaPages(async offset => ({ records: [{ id: 'same' }], nextOffset: offset ? null : 50 })), /changed/u);
});

test('一覧はメディアの生成条件と派生工程を検索できる形で保持する', () => {
  const entries = collectMediaGalleryEntries({ images: [{ id: 'image', sha256: 'image-hash',
    upscale: { modelId: 'realesrgan', scale: 4 }, backgroundRemoval: { method: 'birefnet' } }],
    videos: [{ id: 'video', sha256: 'video-hash', generation: { modelId: 'ltx', modelVersion: '0.9.8', settings: { prompt: 'Rain' } } }],
    audio: [{ id: 'audio', sha256: 'audio-hash', metadata: { kind: 'audio', parents: [{ id: 'parent' }] } }] });
  const details = Object.fromEntries(entries.map(entry => [entry.id, JSON.stringify(entry.details)]));
  for (const term of ['image-hash', 'realesrgan', 'birefnet']) assert.ok(details.image.includes(term));
  for (const term of ['video-hash', 'Rain', '0.9.8']) assert.ok(details.video.includes(term));
  for (const term of ['audio-hash', 'parent']) assert.ok(details.audio.includes(term));
});

test('生成条件はゼロ値と否定指示を保持し、セッションを読みやすく表示する', () => {
  const [entry] = collectMediaGalleryEntries({ images: [{ id: 'image', seed: 0, cfg: 0, modelVersion: '1.0',
    negative: 'blur', originSession: { project: 'project', session: 'session' } }] });
  assert.deepEqual(Object.fromEntries(entry.fields.map(({ key, value }) => [key, value])), {
    negative: 'blur', version: '1.0', seed: '0', cfg: '0', session: 'project / session',
  });
});

test('動画一覧は口唇同期の生成条件を詳細と検索に含める', () => {
  const settings = { prompt: 'Synthetic video', seed: 0 };
  const [entry] = collectMediaGalleryEntries({ videos: [{ id: 'video', generation: { settings, lipSync: true } }] });
  assert.deepEqual(JSON.parse(entry.fields.find(field => field.key === 'settings').value), { ...settings, lipSync: true });
  assert.ok(entry.details.some(value => value.includes('lipSync')));
  assert.equal(settings.lipSync, undefined);
});

test('統合一覧はメディアを検索・絞り込み・お気に入り・専用画面への移動に対応する', async () => {
  const names = ['load', 'open', 'favorite', 'search', 'type', 'favorites', 'list', 'details', 'status'];
  const elements = new Map(names.map(name => [name, { value: '', listeners: new Map(), attributes: new Map(),
    addEventListener(event, fn) { this.listeners.set(event, fn); }, removeEventListener(event) { this.listeners.delete(event); },
    setAttribute(key, value) { this.attributes.set(key, value); },
    replaceChildren(...items) { this.value = items[0]?.value ?? ''; } }]));
  const e = name => elements.get(name);
  const images = [{ id: 'image1', prompt: 'Forest', created: '2026-01-01', favorite: false }];
  const videos = [{ id: 'video1', name: 'Clip', created: '2026-01-02', favorite: false }];
  const audio = [{ id: 'audio1', created: '2026-01-03', metadata: { kind: 'music', label: 'Song', parents: [], settings: {} } }];
  assert.deepEqual(collectMediaGalleryEntries({ images, videos, audio }).map(item => item.type), ['music', 'video', 'image']);
  let opened, favorite;
  const api = { images: { list: async (...args) => ({ records: await (async () => images)(...args), nextOffset: null }), favorite: async (...args) => { favorite = args; } },
    videos: { list: async (...args) => ({ records: await (async () => videos)(...args), nextOffset: null }) }, audio: { list: async (...args) => ({ records: await (async () => audio)(...args), nextOffset: null }) } };
  const ui = connectMediaGallery({ document: { querySelector: key => e(key.replace('#media-gallery-', '')), createElement: () => ({}) },
    apis: api, format: key => key, open: async entry => { opened = entry; } });
  e('load').listeners.get('click')();
  await new Promise(resolve => setImmediate(resolve));
  e('search').value = 'forest'; e('search').listeners.get('input')();
  assert.equal(e('list').value, 'image:image1');
  assert.match(e('details').textContent, /gui_media_gallery_detail_prompt Forest/u);
  await e('favorite').listeners.get('click')(); assert.deepEqual(favorite, ['image1', true]);
  await e('open').listeners.get('click')(); assert.equal(opened.id, 'image1');
  ui.invalidate(); assert.equal(e('list').value, ''); assert.equal(e('details').textContent, '');
  ui.dispose(); assert.equal([...elements.values()].reduce((n, item) => n + item.listeners.size, 0), 0);
});

test('取消後は遅れて届いた一覧を表示しない', async () => {
  const names = ['load', 'open', 'favorite', 'search', 'type', 'favorites', 'list', 'details', 'status'];
  const elements = new Map(names.map(name => [name, { value: '', listeners: new Map(),
    addEventListener(event, fn) { this.listeners.set(event, fn); }, removeEventListener(event) { this.listeners.delete(event); },
    setAttribute() {}, replaceChildren(...items) { this.value = items[0]?.value ?? ''; } }]));
  let complete;
  const pending = new Promise(resolve => { complete = resolve; });
  const ui = connectMediaGallery({ document: { querySelector: key => elements.get(key.replace('#media-gallery-', '')), createElement: () => ({}) },
    apis: { images: { list: async (...args) => ({ records: await (() => pending)(...args), nextOffset: null }) }, videos: { list: async (...args) => ({ records: await (async () => [])(...args), nextOffset: null }) }, audio: { list: async (...args) => ({ records: await (async () => [])(...args), nextOffset: null }) } },
    open: async () => {}, format: key => key });
  elements.get('load').listeners.get('click')(); ui.invalidate();
  complete([{ id: 'revoked', prompt: 'Private' }]);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(elements.get('list').value, ''); assert.equal(elements.get('details').textContent, '');
  ui.dispose();
});

test('一覧取得中に会話から開いた場合は取得を共有して指定セッションに絞る', async () => {
  const names = ['load', 'open', 'favorite', 'search', 'type', 'favorites', 'list', 'details', 'status', 'session'];
  const elements = new Map(names.map(name => [name, { value: '', listeners: new Map(),
    addEventListener(event, fn) { this.listeners.set(event, fn); }, removeEventListener(event) { this.listeners.delete(event); },
    setAttribute() {}, replaceChildren(...items) { this.value = items[0]?.value ?? ''; } }]));
  let complete, calls = 0;
  const pending = new Promise(resolve => { complete = resolve; });
  const ui = connectMediaGallery({ document: { querySelector: key => elements.get(key.replace('#media-gallery-', '')),
    createElement: () => ({}) }, format: key => key, open: async () => {}, apis: {
    images: { list: async (...args) => ({ records: await (() => { calls++; return pending; })(...args), nextOffset: null }) }, videos: { list: async (...args) => ({ records: await (async () => [])(...args), nextOffset: null }) }, audio: { list: async (...args) => ({ records: await (async () => [])(...args), nextOffset: null }) },
  } });
  elements.get('load').listeners.get('click')();
  const opening = ui.showSession({ project: 'p', session: 's' });
  complete([{ id: 'other', originSession: { project: 'p', session: 'other' } },
    { id: 'wanted', originSession: { project: 'p', session: 's' } }]);
  await opening;
  assert.equal(calls, 1);
  assert.equal(elements.get('list').value, 'image:wanted');
  assert.equal(elements.get('session').textContent, 'p / s');
  ui.dispose();
});

test('一覧取得の取消と会話からの再要求を区別し、取消後の応答は再公開しない', async () => {
  for (const invalidateAfterOpening of [false, true]) {
    const names = ['load', 'open', 'favorite', 'search', 'type', 'favorites', 'list', 'details', 'status'];
    const elements = new Map(names.map(name => [name, { value: '', listeners: new Map(),
      addEventListener(event, fn) { this.listeners.set(event, fn); }, removeEventListener(event) { this.listeners.delete(event); },
      setAttribute() {}, replaceChildren(...items) { this.value = items[0]?.value ?? ''; } }]));
    let complete, calls = 0;
    const pending = new Promise(resolve => { complete = resolve; });
    const ui = connectMediaGallery({ document: { querySelector: key => elements.get(key.replace('#media-gallery-', '')),
      createElement: () => ({}) }, format: key => key, open: async () => {}, apis: {
      images: { list: async (...args) => ({ records: await (() => ++calls === 1 ? pending : Promise.resolve([{ id: 'fresh', originSession: { project: 'p', session: 's' } }]))(...args), nextOffset: null }) },
      videos: { list: async (...args) => ({ records: await (async () => [])(...args), nextOffset: null }) }, audio: { list: async (...args) => ({ records: await (async () => [])(...args), nextOffset: null }) },
    } });
    elements.get('load').listeners.get('click')();
    if (!invalidateAfterOpening) ui.invalidate();
    const opening = ui.showSession({ project: 'p', session: 's' });
    if (invalidateAfterOpening) ui.invalidate();
    complete([{ id: 'stale', originSession: { project: 'p', session: 's' } }]);
    await opening;
    assert.equal(calls, invalidateAfterOpening ? 1 : 2);
    assert.equal(elements.get('list').value, invalidateAfterOpening ? '' : 'image:fresh');
    ui.dispose();
  }
});

test('会話から開いた一覧は同じプロジェクトとセッションの成果だけを表示する', async () => {
  const names = ['load', 'open', 'favorite', 'search', 'type', 'favorites', 'list', 'details', 'status', 'clear-session', 'session'];
  const elements = new Map(names.map(name => [name, { value: '', listeners: new Map(),
    addEventListener(event, fn) { this.listeners.set(event, fn); }, removeEventListener(event) { this.listeners.delete(event); },
    setAttribute() {}, replaceChildren(...items) { this.value = items[0]?.value ?? ''; } }]));
  let opened;
  const ui = connectMediaGallery({ document: { querySelector: key => elements.get(key.replace('#media-gallery-', '')),
    createElement: () => ({}) }, format: key => key, open: async entry => { opened = entry; }, apis: {
    images: { list: async (...args) => ({ records: await (async () => [{ id: 'a', originSession: { project: 'p', session: 's' } },
      { id: 'b', originSession: { project: 'other', session: 's' } }])(...args), nextOffset: null }) },
    videos: { list: async (...args) => ({ records: await (async () => [{ id: 'v', originSession: { project: 'p', session: 's' } }])(...args), nextOffset: null }) },
    audio: { list: async (...args) => ({ records: await (async () => [{ id: 'x', metadata: { kind: 'audio', originSession: { project: 'p', session: 'other' } } }])(...args), nextOffset: null }) },
  } });
  await ui.showSession({ project: 'p', session: 's' });
  assert.equal(elements.get('list').value, 'image:a');
  await elements.get('open').listeners.get('click')(); assert.equal(opened.id, 'a');
  assert.equal(elements.get('session').textContent, 'p / s');
  elements.get('clear-session').listeners.get('click')();
  assert.equal(elements.get('session').textContent, '');
  ui.dispose();
});

test('統合一覧の音声を明示操作で再生・保存し、取消後の応答を表示しない', async () => {
  const names = ['load', 'open', 'favorite', 'search', 'type', 'favorites', 'list', 'details', 'status',
    'play-audio', 'export-audio', 'audio-preview'];
  const elements = new Map(names.map(name => [name, { value: '', listeners: new Map(),
    addEventListener(event, fn) { this.listeners.set(event, fn); }, removeEventListener(event) { this.listeners.delete(event); },
    setAttribute() {}, removeAttribute() {}, pause() {}, load() {},
    replaceChildren(...items) { this.value = items[0]?.value ?? ''; } }]));
  let finish, exported;
  const ref = { id: 'a', metadata: { kind: 'audio', label: 'Sample' } };
  const ui = connectMediaGallery({ document: { querySelector: key => elements.get(key.replace('#media-gallery-', '')),
    createElement: () => ({}) }, format: key => key, open: async () => {}, apis: {
    images: { list: async (...args) => ({ records: await (async () => [])(...args), nextOffset: null }) }, videos: { list: async (...args) => ({ records: await (async () => [])(...args), nextOffset: null }) },
    audio: { list: async (...args) => ({ records: await (async () => [ref])(...args), nextOffset: null }), preview: () => new Promise(resolve => { finish = resolve; }),
      export: async value => { exported = value; return 'sample.wav'; } },
  } });
  const get = name => elements.get(name);
  get('load').listeners.get('click')(); await new Promise(resolve => setImmediate(resolve));
  assert.equal(get('play-audio').disabled, false);
  const pending = get('play-audio').listeners.get('click')();
  ui.invalidate(); finish('data:audio/wav;base64,AAAA'); await pending;
  assert.equal(get('audio-preview').hidden, true); assert.equal(get('play-audio').disabled, true);
  get('load').listeners.get('click')(); await new Promise(resolve => setImmediate(resolve));
  const preview = get('play-audio').listeners.get('click')();
  finish('data:audio/wav;base64,AAAA'); await preview;
  assert.equal(get('audio-preview').hidden, false); assert.equal(get('audio-preview').src, 'data:audio/wav;base64,AAAA');
  await get('export-audio').listeners.get('click')(); assert.equal(exported, ref);
  assert.match(get('status').textContent, /sample\.wav/u); ui.dispose(); assert.equal(get('audio-preview').hidden, true);
});
