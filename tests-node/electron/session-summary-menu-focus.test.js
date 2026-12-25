import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';

test('要約編集を閉じた後の復帰先は非表示になるメニュー項目ではなく操作ボタン', async () => {
  const source = await readFile(new URL('../../src/electron/project-ui.js', import.meta.url), 'utf8');
  const menu = await readFile(new URL('../../src/electron/react-session-menu.js', import.meta.url), 'utf8');
  assert.match(source, /\(_button, trigger\) => openSessionSummary\(projectName, session, trigger\)/u);
  assert.match(menu, /executeMenuOperation\(action, \{ button, trigger: trigger\.current/u);
  assert.match(menu, /ref: trigger,[\s\S]*?popoverTarget: popupId/u);
});

test('要約ダイアログをキャンセルした後の実フォーカス復帰を非表示検査の合否に含める', async () => {
  const [probe, gate] = await Promise.all([
    readFile(new URL('../../src/electron/gui-smoke-session-management.js', import.meta.url), 'utf8'),
    readFile(new URL('../../src/electron/gui-smoke-related-conversation.js', import.meta.url), 'utf8'),
  ]);
  assert.match(probe, /document\.activeElement === summaryTrigger/u);
  assert.match(gate, /summaryResult\.focusReturned/u);
});
