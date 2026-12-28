import test from 'node:test';
import assert from 'node:assert/strict';
import { collectMediaGalleryEntries, connectMediaGallery } from '../../src/electron/media-gallery-ui.js';

test('一覧は媒体の生成条件と派生工程を検索できる形で保持する', () => {
  const entries = collectMediaGalleryEntries({ images: [{ id: 'image', sha256: 'image-hash',
    upscale: { modelId: 'realesrgan', scale: 4 }, backgroundRemoval: { method: 'birefnet' } }],
    videos: [{ id: 'video', sha256: 'video-hash', generation: { modelId: 'ltx', settings: { prompt: 'Rain' } } }],
    audio: [{ id: 'audio', sha256: 'audio-hash', metadata: { kind: 'audio', parents: [{ id: 'parent' }] } }] });
  const details = Object.fromEntries(entries.map(entry => [entry.id, JSON.stringify(entry.details)]));
  for (const term of ['image-hash', 'realesrgan', 'birefnet']) assert.ok(details.image.includes(term));
  for (const term of ['video-hash', 'Rain']) assert.ok(details.video.includes(term));
  for (const term of ['audio-hash', 'parent']) assert.ok(details.audio.includes(term));
});

test('統合一覧は媒体を検索・絞り込み・お気に入り・専用画面への移動に対応する', async () => {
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
  const api = { images: { list: async () => images, favorite: async (...args) => { favorite = args; } },
    videos: { list: async () => videos }, audio: { list: async () => audio } };
  const ui = connectMediaGallery({ document: { querySelector: key => e(key.replace('#media-gallery-', '')), createElement: () => ({}) },
    apis: api, format: key => key, open: async entry => { opened = entry; } });
  e('load').listeners.get('click')();
  await new Promise(resolve => setImmediate(resolve));
  e('search').value = 'forest'; e('search').listeners.get('input')();
  assert.equal(e('list').value, 'image:image1');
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
    apis: { images: { list: () => pending }, videos: { list: async () => [] }, audio: { list: async () => [] } },
    open: async () => {}, format: key => key });
  elements.get('load').listeners.get('click')(); ui.invalidate();
  complete([{ id: 'revoked', prompt: 'Private' }]);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(elements.get('list').value, ''); assert.equal(elements.get('details').textContent, '');
  ui.dispose();
});
