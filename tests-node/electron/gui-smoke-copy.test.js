import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { inspectCodeCopy } from '../../src/electron/gui-smoke-copy.js';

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
  const result = await inspectCodeCopy('p', 's', { document });
  assert.equal(clicked, true);
  assert.equal(result.copied, true);
  assert.equal(result.originalSessionSelected, true);
  assert.equal(result.button_count, 1);
});

test('コードコピー検査を表示版と非表示版で共有する', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  assert.ok((main.match(/inspectCodeCopy\.toString\(\)/gu) ?? []).length >= 2);
});
