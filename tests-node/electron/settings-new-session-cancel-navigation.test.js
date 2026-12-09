import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const [renderer, smoke] = await Promise.all([
  readFile(new URL('../../src/electron/project-ui.js', import.meta.url), 'utf8'),
  readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8'),
]);

test('Ctrl+Nで下書き破棄を取消したら設定画面のまま維持する', () => {
  const shortcut = renderer.match(/async function runWindowShortcut\(action\) \{[\s\S]*?\n\}/u)?.[0] ?? '';
  const newSessionFlow = shortcut.split("if (action !== 'new_session') return;")[1] ?? '';
  const confirmIndex = newSessionFlow.indexOf('confirmDraftDiscard(projectName)');
  const viewSwitchIndex = newSessionFlow.indexOf("setPrimaryView('conversation')");
  assert.ok(confirmIndex >= 0 && viewSwitchIndex > confirmIndex,
    '破棄確認を承認した後にだけ会話画面へ移動してください');
  assert.match(smoke, /newSessionCancelStayedInSettings/u,
    'GUI smokeで設定からCtrl+Nを取消し、画面・下書き・focusが維持されることを確認してください');
  assert.match(smoke, /newSessionCancelStayedInSettings:\s*keyboardShortcutGuiResult\.newSessionCancelStayedInSettings[\s\S]{0,100}newSessionKeyboardCreated/u,
    '設定画面での取消結果を最終GUI受け入れgateへ結線してください');
  assert.match(smoke, /newSessionCancelStayedInSettings:\s*checks\.newSessionCancelStayedInSettings/u,
    '設定画面での取消結果をGUI smokeレポートへ含めてください');
});
