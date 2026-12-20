import test from 'node:test';
import assert from 'node:assert/strict';
import { initializeOperationToast } from '../../src/electron/operation-toast.js';
import { readFile } from 'node:fs/promises';

test('会話の実行とメディアの通知は永続表示せず共通Toastへ送る', async () => {
  const html = await readFile(new URL('../../src/electron/index.html', import.meta.url), 'utf8');
  for (const id of ['workflow-status', 'media-tool-status', 'workspace-reference-status']) {
    const tag = html.match(new RegExp(`<p id="${id}"[^>]*>`))?.[0];
    assert.ok(tag);
    assert.doesNotMatch(tag, /data-persistent-status/);
    assert.match(tag, /role="status"/);
  }
});

test('添付解除は参考文書と媒体の両方でゴミ箱と対象付き説明を使う', async () => {
  const source = await readFile(new URL('../../src/electron/project-ui.js', import.meta.url), 'utf8');
  for (const name of ['renderWorkspaceReferenceAttachments', 'renderWorkspaceMediaAttachments']) {
    const body = source.split(`function ${name}()`)[1].split('\nfunction ')[0];
    assert.match(body, /remove\.dataset\.icon = 'trash'/u);
    assert.match(body, /remove\.dataset\.tooltip = /u);
  }
});

test('共通Toastへ直接設定した操作結果も一定時間後に消える', () => {
  let observerCallback;
  let nextTimer = 0;
  const timers = new Map();
  class FakeMutationObserver {
    constructor(callback) { observerCallback = callback; }
    observe() {}
    disconnect() {}
  }
  const element = { textContent: '', hidden: true, contains: () => false, ownerDocument: null };
  const document = { body: {}, querySelectorAll: () => [] };
  element.ownerDocument = document;
  const window = {
    MutationObserver: FakeMutationObserver,
    setTimeout(callback) { const id = ++nextTimer; timers.set(id, callback); return id; },
    clearTimeout(id) { timers.delete(id); },
  };
  initializeOperationToast(element, window, { durationMs: 2500, document });

  element.textContent = '表示設定を保存しました。';
  observerCallback([{ target: element, addedNodes: [] }]);
  assert.equal(element.hidden, false);
  assert.equal(element.textContent, '表示設定を保存しました。');
  const dismiss = [...timers.values()].at(-1);
  dismiss();
  assert.equal(element.hidden, true);
  assert.equal(element.textContent, '');
});

test('Toastのコピーは表示中の文面だけを渡し操作中は自動消去を保留する', async () => {
  let observerCallback;
  let nextTimer = 0;
  const timers = new Map();
  const listeners = new Map();
  const buttonListeners = new Map();
  class Observer { constructor(callback) { observerCallback = callback; } observe() {} disconnect() {} }
  const document = { body: {}, querySelectorAll: () => [] };
  const element = { textContent: '', hidden: true, contains: () => false, ownerDocument: document };
  const container = { hidden: true, addEventListener: (name, fn) => listeners.set(name, fn),
    removeEventListener: (name) => listeners.delete(name), contains: () => false };
  const copyButton = { addEventListener: (name, fn) => buttonListeners.set(name, fn),
    removeEventListener: (name) => buttonListeners.delete(name) };
  const copied = [];
  const window = { MutationObserver: Observer, setTimeout(callback) { const id = ++nextTimer; timers.set(id, callback); return id; },
    clearTimeout(id) { timers.delete(id); } };
  const toast = initializeOperationToast(element, window, { document, container, copyButton,
    writeClipboard: async (text) => { copied.push(text); } });
  element.textContent = '保存しました。';
  observerCallback([{ target: element, addedNodes: [] }]);
  assert.equal(container.hidden, false);
  listeners.get('pointerenter')();
  assert.equal(timers.size, 0);
  await buttonListeners.get('click')();
  assert.deepEqual(copied, ['保存しました。']);
  assert.equal(container.hidden, true);
  toast.dispose();
  assert.equal(listeners.size, 0);
  assert.equal(buttonListeners.size, 0);
});
