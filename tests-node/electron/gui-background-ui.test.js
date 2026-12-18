import test from 'node:test';
import assert from 'node:assert/strict';
import { connectGuiBackground } from '../../src/electron/gui-background-ui.js';
import { registerGuiBackgroundIpc } from '../../src/electron/gui-background-ipc.js';
import { createGuiBackgroundPicker } from '../../src/electron/gui-background-picker.js';

test('背景ピッカーはファイルとフォルダを分け、取消を空の選択にする', async () => {
  const calls = [];
  const results = [{ canceled: false, filePaths: ['a.png', 'b.jpg'] }, { canceled: true, filePaths: [] },
    { canceled: false, filePaths: ['folder'] }];
  const picker = createGuiBackgroundPicker({ dialog: { showOpenDialog: async (owner, options) => {
    calls.push({ owner, options }); return results.shift();
  } }, getMainWindow: () => 'window', realpath: async (value) => `resolved:${value}` });
  assert.deepEqual(await picker.selectFiles(), ['a.png', 'b.jpg']);
  assert.equal(await picker.selectFolder(), '');
  assert.equal(await picker.selectFolder(), 'resolved:folder');
  assert.deepEqual(calls.map(({ options }) => options.properties), [['openFile', 'multiSelections'], ['openDirectory'], ['openDirectory']]);
  assert.ok(calls.every(({ owner }) => owner === 'window'));
});

test('背景設定は選択を反映し、失敗時に保存済み状態へ戻す', async () => {
  const elements = new Map();
  const element = () => ({ value: '', disabled: false, textContent: '', listeners: {},
    addEventListener(name, fn) { this.listeners[name] = fn; },
    replaceChildren(...children) { this.children = children; this.value = children[0]?.value ?? ''; } });
  for (const name of ['image', 'folder', 'remove-folder', 'status', 'import', 'add-folder']) elements.set(`#gui-background-${name}`, element());
  const properties = new Map();
  const document = { querySelector: (id) => elements.get(id), createElement: () => element(),
    documentElement: { dataset: {}, style: { setProperty: (key, value) => properties.set(key, value),
      removeProperty: (key) => properties.delete(key) } } };
  const state = { images: [{ id: 'one', name: 'one.png' }], folders: [{ id: 'folder', name: 'folder' }],
    selected: 'one', dataUrl: 'data:image/png;base64,YQ==' };
  const api = { get: async () => state, selectImage: async () => { throw new Error('save failed'); } };
  await connectGuiBackground({ document, api, translate: (value) => value });
  assert.equal(document.documentElement.dataset.guiBackground, 'true');
  assert.match(properties.get('--gui-background-image'), /data:image\/png/u);
  const images = elements.get('#gui-background-image');
  assert.equal(images.value, 'one');
  images.value = '';
  images.listeners.change();
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(images.value, 'one');
  assert.match(elements.get('#gui-background-status').textContent, /更新できません/u);
});

test('背景IPCはメインウィンドウのトップフレームだけを許可する', () => {
  const handlers = new Map();
  const ipcMain = { handle: (key, fn) => handlers.set(key, fn), removeHandler: (key) => handlers.delete(key) };
  const dispose = registerGuiBackgroundIpc({ ipcMain, getMainWindow: () => ({ webContents: { id: 1, getURL: () => 'file:///app' } }),
    application: { selectImage: (id) => id } });
  const select = handlers.get('ataraxia:gui-background:selectImage');
  assert.equal(select({ sender: { id: 1 }, senderFrame: { url: 'file:///app', parent: null } }, 'one'), 'one');
  assert.throws(() => select({ sender: { id: 2 }, senderFrame: { url: 'file:///app', parent: null } }, 'one'));
  assert.throws(() => select({ sender: { id: 1 }, senderFrame: { url: 'file:///app', parent: {} } }, 'one'));
  dispose();
  assert.equal(handlers.size, 0);
});
