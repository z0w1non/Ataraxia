import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { inspectCodeCopy, inspectStatusCopy } from '../../src/electron/gui-smoke-copy.js';

test('コードコピー検査は対象回答のボタンを押し、完了通知を確認する', async () => {
  let clicked = false;
  const session = { dataset: { sessionId: 's' }, getAttribute: () => 'true' };
  const report = { textContent: '合成GUIスモークの最終回答' };
  const button = { disabled: false, closest: () => report, click: () => {
    clicked = true;
    button.disabled = true;
    queueMicrotask(() => { button.disabled = false; });
  } };
  const row = { dataset: { projectName: 'p' }, querySelectorAll: () => [session] };
  const document = {
    querySelectorAll: (selector) => selector.includes('project-list') ? [row] : [button],
    querySelector: (selector) => selector.includes('assistant_report') ? report
      : selector === '#conversation-entries' ? report : { textContent: clicked ? 'Copied' : '' },
  };
  const result = await inspectCodeCopy('p', 's', { document, waitForDom: async (predicate) => {
    await Promise.resolve();
    return predicate();
  } });
  assert.equal(clicked, true);
  assert.equal(result.copied, true);
  assert.equal(result.originalSessionSelected, true);
  assert.equal(result.button_count, 1);
});

test('コードコピー検査を表示版と非表示版で共有する', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  assert.ok((main.match(/inspectCodeCopy\.toString\(\)/gu) ?? []).length >= 2);
  assert.ok((main.match(/inspectCodeCopy\.toString\(\)[^\n]*waitForGuiDomState\.toString\(\)/gu) ?? []).length >= 2);
  assert.ok((main.match(/inspectStatusCopy\.toString\(\)[^\n]*waitForGuiDomState\.toString\(\)/gu) ?? []).length >= 2);
});

test('コピー検査は回答と完了状態をDOM条件で待機する', async () => {
  let clicked = false;
  const report = { textContent: '合成GUIスモークの最終回答' };
  const session = { dataset: { sessionId: 's' }, getAttribute: () => 'true' };
  const button = { disabled: false, closest: () => report, click: () => { clicked = true; button.disabled = true; } };
  const row = { dataset: { projectName: 'p' }, querySelectorAll: () => [session] };
  const document = {
    documentElement: {},
    querySelectorAll: (selector) => selector.includes('project-list') ? [row] : [button],
    querySelector: (selector) => selector.includes('assistant_report') ? report
      : selector === '#conversation-entries' ? report : { textContent: 'Copied' },
  };
  const waits = [];
  const waitForDom = async (predicate, options) => {
    waits.push(options.timeoutMs);
    if (clicked) button.disabled = false;
    return predicate();
  };
  const result = await inspectCodeCopy('p', 's', { document, waitForDom });
  assert.equal(result.copied, true);
  assert.deepEqual(waits, [5000, 3000]);
});

test('通知コピーは非表示への変更を待ち、未完了を成功にしない', async () => {
  const container = { hidden: false };
  const button = { getBoundingClientRect: () => ({ height: 10 }), click: () => {} };
  const document = { documentElement: {}, querySelector: (selector) => selector.includes('container') ? container
    : selector.includes('copy') ? button : { textContent: 'status' } };
  let waited = false;
  const waitForDom = async (predicate, options) => {
    waited = options.timeoutMs === 3000;
    assert.equal(predicate(), false);
    return false;
  };
  assert.equal(await inspectStatusCopy({ document, waitForDom }), '');
  assert.equal(waited, true);
});

test('セッション行が再描画された場合も現在の選択を確認する', async () => {
  let selected = false;
  const oldSession = { dataset: { sessionId: 's' }, getAttribute: () => 'false', click: () => { selected = true; } };
  const newSession = { dataset: { sessionId: 's' }, getAttribute: () => 'true' };
  const row = { dataset: { projectName: 'p' }, querySelectorAll: () => [selected ? newSession : oldSession] };
  const report = { textContent: '合成GUIスモークの最終回答' };
  const button = { disabled: false, closest: () => report, click: () => { button.disabled = true; } };
  const document = { documentElement: {}, querySelectorAll: (selector) => selector.includes('project-list') ? [row] : [button],
    querySelector: (selector) => selector.includes('assistant_report') ? report
      : selector === '#conversation-entries' ? report : { textContent: 'Copied' } };
  const result = await inspectCodeCopy('p', 's', { document, waitForDom: async (predicate) => {
    if (button.disabled) button.disabled = false;
    return predicate();
  } });
  assert.equal(result.originalSessionSelected, true);
  assert.equal(result.copied, true);
});
