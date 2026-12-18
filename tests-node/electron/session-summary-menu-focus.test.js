import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';

test('要約編集を閉じた後の復帰先は非表示になるメニュー項目ではなく操作ボタン', async () => {
  const source = await readFile(new URL('../../src/electron/project-ui.js', import.meta.url), 'utf8');
  const start = source.indexOf('const editSummaryButton =');
  const end = source.indexOf('const restoreSummaryButton =', start);
  assert.ok(start >= 0 && end > start);
  const trigger = { id: 'session-actions-trigger' };
  const session = { id: 'session' };
  let called;
  const context = { document: {}, session, projectName: 'project', sessionActionsSummary: trigger, translate: (value) => value,
    createUiControlElement: () => ({ dataset: {}, addEventListener(_name, handler) { this.click = handler; } }),
    openSessionSummary: (...args) => { called = args; } };
  runInNewContext(source.slice(start, end) + '\neditSummaryButton.click();', context);
  assert.equal(called[0], 'project');
  assert.equal(called[1], session);
  assert.equal(called[2], trigger);
});

test('要約ダイアログをキャンセルした後の実フォーカス復帰を非表示検査の合否に含める', async () => {
  const [probe, gate] = await Promise.all([
    readFile(new URL('../../src/electron/gui-smoke-session-management.js', import.meta.url), 'utf8'),
    readFile(new URL('../../src/electron/gui-smoke-related-conversation.js', import.meta.url), 'utf8'),
  ]);
  assert.match(probe, /document\.activeElement === summaryTrigger/u);
  assert.match(gate, /summaryResult\.focusReturned/u);
});
