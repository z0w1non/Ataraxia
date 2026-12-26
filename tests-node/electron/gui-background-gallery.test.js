import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { connectGuiBackground } from '../../src/electron/gui-background-ui.js';
import { createElement } from 'react';
import { BackgroundImages, BackgroundFolders } from '../../src/electron/react-background-gallery.js';

function backgroundRuntime(document) {
  function materialize(element) {
    if (Array.isArray(element)) return element.map(materialize);
    if (typeof element === 'string' || element == null) return element;
    if (typeof element.type === 'function') return materialize(element.type(element.props));
    const node = document.createElement(element.type);
    for (const [name, value] of Object.entries(element.props)) {
      if (name === 'children') continue;
      if (name === 'onClick') node.addEventListener('click', () => value({ currentTarget: node }));
      else if (name === 'className') node.className = value;
      else if (name.startsWith('data-')) node.dataset[name.slice(5)] = value;
      else node.setAttribute(name, value);
    }
    const children = materialize(element.props.children);
    if (Array.isArray(children)) node.append(...children.filter(Boolean));
    else if (children) node.append(children);
    return node;
  }
  return { createElement, BackgroundImages, BackgroundFolders, flushSync: (callback) => callback(),
    createRoot(target) { return { render(elements) { target.replaceChildren(...elements.flatMap(materialize)); },
      unmount() { target.replaceChildren(); } }; } };
}

function backgroundControls(nodes, Element, document) {
  for (const name of ['scope', 'source', 'none', 'inherit', 'position', 'play', 'import', 'auto-select']) {
    nodes.set('#gui-background-' + name, new Element());
  }
  const scope = nodes.get('#gui-background-scope');
  scope.value = 'global'; scope.querySelector = () => ({ disabled: false });
  document.addEventListener = document.removeEventListener = () => {};
  return { createViewport: () => ({ update() {}, cancel() {}, dispose() {} }), validateMedia: async () => {},
    connectTags: () => ({ processNew() {} }) };
}

function scopedState(state) {
  const global = { image: state.selected, x: 0.5, y: 0.5, scale: 1, playing: true };
  return { ...state, scopes: { global, project: null, session: null }, effective: { scope: 'global', value: global } };
}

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
  const api = { getScoped: async () => scopedState(state), getMedia: async () => '', getThumbnail: async () => 'data:image/png;base64,YQ==',
    setScoped: async ({ value }) => { calls.push(value.image); state = { ...state, selected: value.image }; return state; },
    removeFolder: async (id) => { calls.push(id); state = { ...state, folders: [] }; return state; } };
  const controls = backgroundControls(nodes, Element, document);
  await connectGuiBackground({ document, api, translate: (text) => text, reactRuntime: backgroundRuntime(document), ...controls });
  const images = nodes.get('#gui-background-images');
  const folders = nodes.get('#gui-background-folders');
  const settle = () => new Promise((resolve) => setImmediate(resolve));
  const button = images.children[0].children[0];
  button.click(); await settle();
  assert.equal(images.children[0].children[0].attributes['aria-pressed'], 'true');
  images.children[0].children[0].click(); await settle();
  folders.children[0].children[2].click(); await settle();
  assert.deepEqual(calls, ['a', '', 'f']);
  assert.equal(folders.children.length, 0);
});

test('旧一覧の遅延サムネイルと監視通知は新しい一覧へ反映しない', async () => {
  for (const releaseBeforeReopen of [true, false]) {
  class Element {
    children = []; listeners = {}; dataset = {}; style = { setProperty() {}, removeProperty() {} };
    append(...items) { this.children.push(...items); }
    replaceChildren(...items) { this.children = items; }
    addEventListener(name, handler) { this.listeners[name] = handler; }
    setAttribute() {}
    click() { this.listeners.click?.(); }
  }
  const observers = [];
  class Observer {
    removed = [];
    constructor(callback) { this.callback = callback; observers.push(this); }
    observe() {}
    unobserve(target) { this.removed.push(target); }
    disconnect() {}
  }
  const nodes = new Map(['images', 'folders', 'status', 'add-folder'].map((name) => ['#gui-background-' + name, new Element()]));
  const document = { querySelector: (selector) => nodes.get(selector), createElement: () => new Element(),
    documentElement: new Element(), defaultView: { IntersectionObserver: Observer }, dispatchEvent() {} };
  const image = { id: 'a', name: 'a.png' };
  const state = (images) => ({ images, folders: [], selected: '', dataUrl: '' });
  const thumbnails = [];
  let displayed = state([image]);
  const api = { getScoped: async () => scopedState(displayed), getThumbnail: (id) => new Promise((resolve) => thumbnails.push({ id, resolve })),
    addFolder: async () => { displayed = state([]); } };
  const controls = backgroundControls(nodes, Element, document);
  await connectGuiBackground({ document, api, translate: (value) => value, reactRuntime: backgroundRuntime(document), ...controls });
  const images = nodes.get('#gui-background-images');
  const oldRow = images.children[0];
  observers[0].callback([{ isIntersecting: true, target: oldRow }]);
  nodes.get('#gui-background-add-folder').click();
  await new Promise((resolve) => setImmediate(resolve));
  if (releaseBeforeReopen) {
    thumbnails[0].resolve('data:image/png;base64,YQ==');
    await new Promise((resolve) => setImmediate(resolve));
  }
  api.addFolder = async () => { displayed = state([image]); };
  nodes.get('#gui-background-add-folder').click();
  await new Promise((resolve) => setImmediate(resolve));
  observers[0].callback([{ isIntersecting: true, target: oldRow }]);
  assert.deepEqual(observers[0].removed, [oldRow]);
  assert.deepEqual(observers.at(-1).removed, []);
  observers.at(-1).callback([{ isIntersecting: true, target: images.children[0] }]);
  await new Promise((resolve) => setImmediate(resolve));
  if (!releaseBeforeReopen) {
    assert.deepEqual(thumbnails.map(({ id }) => id), ['a']);
    thumbnails[0].resolve('data:image/png;base64,YQ==');
    await new Promise((resolve) => setImmediate(resolve));
  }
  assert.deepEqual(thumbnails.map(({ id }) => id), ['a', 'a']);
  thumbnails[1].resolve('data:image/png;base64,Yg==');
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(images.children[0].children[0].children[0].src, 'data:image/png;base64,Yg==');
  }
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
