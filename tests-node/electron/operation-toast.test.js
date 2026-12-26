import test from 'node:test';
import assert from 'node:assert/strict';
import { initializeOperationToast, setPersistentOperationFeedback } from '../../src/electron/operation-toast.js';
import { readFile } from 'node:fs/promises';

test('共通操作の失敗は閉じるまで通知領域に残り、モーダル内でも確認できる', async () => {
  const [html, renderer] = await Promise.all([
    readFile(new URL('../../src/electron/index.html', import.meta.url), 'utf8'),
    readFile(new URL('../../src/electron/project-ui.js', import.meta.url), 'utf8'),
  ]);
  assert.match(html, /id="workspace-operation-feedback-message" role="alert" data-persistent-status="true"/u);
  assert.match(html, /id="workspace-operation-feedback-close"[^>]*type="button"/u);
  const report = renderer.match(/function reportProjectOperationFailure\(message\) \{[\s\S]*?\n\}/u)?.[0] ?? '';
  assert.match(report, /document\.querySelector\('dialog:modal'\)/u);
  assert.match(report, /projectFeedback\.hidden = false;\s*projectFeedbackMessage\.textContent = message/u);
  assert.match(renderer, /projectFeedback\.hidden = true;\s*projectFeedbackMessage\.textContent = ''/u);
});

test('対応が必要な状態は操作箇所に残り、次の成功通知はToastへ移る', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let notify;
  class Observer { constructor(callback) { notify = callback; } observe() {} disconnect() {} }
  const document = { body: {}, querySelectorAll: () => [] };
  const toastElement = { textContent: '', hidden: true, contains: () => false, ownerDocument: document };
  const attributes = new Map();
  const status = { textContent: '', hidden: true, dataset: {}, nodeType: 1,
    closest(selector) { return selector === 'dialog' ? null : this; },
    removeAttribute: name => attributes.delete(name), setAttribute: (name, value) => attributes.set(name, value) };
  const toast = initializeOperationToast(toastElement, { MutationObserver: Observer, setTimeout, clearTimeout }, { document });
  setPersistentOperationFeedback(status, '確認待ち');
  notify([{ target: status, addedNodes: [] }]);
  t.mock.timers.tick(5000);
  assert.equal(status.hidden, false);
  assert.equal(status.textContent, '確認待ち');
  assert.equal(toastElement.hidden, true);
  status.textContent = '完了';
  notify([{ target: status, addedNodes: [] }]);
  assert.equal(status.hidden, true);
  assert.equal(toastElement.textContent, '完了');
  t.mock.timers.tick(3000);
  assert.equal(toastElement.hidden, true);
  setPersistentOperationFeedback(status, '再確認');
  notify([{ target: status, addedNodes: [] }]);
  status.textContent = '完了';
  notify([{ target: status, addedNodes: [] }]);
  assert.equal(toastElement.textContent, '完了');
  toast.dispose();
});

test('会話の実行とメディアの通知は永続表示せず共通Toastへ送る', async () => {
  const html = await readFile(new URL('../../src/electron/index.html', import.meta.url), 'utf8');
  for (const id of ['workflow-status', 'media-tool-status', 'workspace-reference-status']) {
    const tag = html.match(new RegExp(`<p id="${id}"[^>]*>`))?.[0];
    assert.ok(tag);
    assert.doesNotMatch(tag, /data-persistent-status/);
    assert.match(tag, /role="status"/);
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

test('Toastは更新時に期限を再開始し、境界で消去し、破棄後のタイマーを解除する', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let notify;
  class Observer {
    constructor(callback) { notify = callback; }
    observe() {}
    disconnect() {}
  }
  const document = { body: {}, querySelectorAll: () => [] };
  const element = { textContent: '', hidden: true, contains: () => false, ownerDocument: document };
  const window = { MutationObserver: Observer, setTimeout, clearTimeout };
  const toast = initializeOperationToast(element, window, { durationMs: 2500, document });
  const show = (message) => {
    element.textContent = message;
    notify([{ target: element, addedNodes: [] }]);
  };
  show('最初');
  t.mock.timers.tick(2499);
  assert.equal(element.hidden, false);
  show('更新');
  t.mock.timers.tick(1);
  assert.equal(element.textContent, '更新');
  t.mock.timers.tick(2498);
  assert.equal(element.hidden, false);
  t.mock.timers.tick(1);
  assert.equal(element.hidden, true);
  assert.equal(element.textContent, '');
  show('破棄前');
  toast.dispose();
  t.mock.timers.tick(2500);
  assert.equal(element.textContent, '破棄前');
  assert.equal(element.hidden, false);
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
