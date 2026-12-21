import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { connectGuiBackground } from '../../src/electron/gui-background-ui.js';

test('背景フォルダ追加は操作の接続前に実行できない', async () => {
  const html = await readFile(new URL('../../src/electron/index.html', import.meta.url), 'utf8');
  assert.ok(/<button id="gui-background-add-folder"[^>]*\bdisabled\b[^>]*>/u.test(html));
});

test('背景画像一覧は選択と解除を切り替え探索ディレクトリを行ごとに除外する', async () => {
  class Element {
    children = []; listeners = {}; attributes = {}; dataset = {}; style = { setProperty() {}, removeProperty() {} };
    append(...items) { this.children.push(...items); }
    replaceChildren(...items) { this.children = items; }
    addEventListener(name, handler) { this.listeners[name] = handler; }
    setAttribute(name, value) { this.attributes[name] = value; }
    click() { this.listeners.click?.(); }
  }
  const nodes = new Map(['images', 'folders', 'status', 'add-folder'].map((name) => ['#gui-background-' + name, new Element()]));
  const document = { querySelector: (selector) => nodes.get(selector), createElement: () => new Element(),
    documentElement: new Element(), dispatchEvent() {} };
  let state = { images: [{ id: 'a', name: 'a.png' }], folders: [{ id: 'f', name: 'C:\\images' }], selected: '', dataUrl: '' };
  const calls = [];
  const api = { get: async () => state, getThumbnail: async () => 'data:image/png;base64,YQ==',
    selectImage: async (id) => { calls.push(id); state = { ...state, selected: id }; return state; },
    removeFolder: async (id) => { calls.push(id); state = { ...state, folders: [] }; return state; } };
  await connectGuiBackground({ document, api, translate: (text) => text });
  const images = nodes.get('#gui-background-images');
  const folders = nodes.get('#gui-background-folders');
  const settle = () => new Promise((resolve) => setImmediate(resolve));
  const button = images.children[0].children[0];
  button.click(); await settle();
  assert.equal(images.children[0].children[0].attributes['aria-pressed'], 'true');
  images.children[0].children[0].click(); await settle();
  folders.children[0].children[1].click(); await settle();
  assert.deepEqual(calls, ['a', '', 'f']);
  assert.equal(folders.children.length, 0);
});

test('背景サムネイルは縦横比を維持し未対応形式を元画像へ戻す', async () => {
  const { createElectronBackgroundThumbnail } = await import('../../src/platform/electron-background-thumbnail.js');
  let dimensions;
  const image = { isEmpty: () => false, getSize: () => ({ width: 800, height: 400 }),
    resize: (value) => { dimensions = value; return { toDataURL: () => 'thumbnail' }; } };
  const thumbnail = createElectronBackgroundThumbnail({ createFromDataURL: () => image });
  assert.equal(thumbnail('original'), 'thumbnail');
  assert.deepEqual(dimensions, { width: 180, height: 90, quality: 'good' });
  image.isEmpty = () => true;
  assert.equal(thumbnail('original'), 'original');
});
