import test from 'node:test';
import assert from 'node:assert/strict';
import { initializeOperationToast } from '../../src/electron/operation-toast.js';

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
