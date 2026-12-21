import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const projectUi = await readFile(new URL('../../src/electron/project-ui.js', import.meta.url), 'utf8');

for (const [name, startMarker, endMarker, trigger] of [
  ['作業プロフィール管理', 'async function openAgentProfileManagement()', '\nasync function openAgentProfileImport(', 'agentProfileManageOpen'],
  ['作業プロフィール取込', 'async function openAgentProfileImport(', '\nagentProfileImportSillyTavernButton.addEventListener', 'trigger'],
]) {
  test(`${name} dialogは起動buttonを再有効化してからfocusを戻す`, () => {
    const start = projectUi.indexOf(startMarker);
    const end = projectUi.indexOf(endMarker, start + startMarker.length);
    const implementation = projectUi.slice(start, end);
    assert.ok(start >= 0 && end > start, `${name}の実装範囲が見つかりません`);
    assert.match(implementation, /let restoreFocus\s*=\s*false/u);
    assert.match(implementation, /restoreFocus\s*=\s*true/u);
    assert.match(implementation, new RegExp(`finally\\s*\\{\\s*${trigger}\\.disabled\\s*=\\s*false;\\s*if\\s*\\(restoreFocus\\)\\s*${trigger}\\.focus\\(\\);`, 'u'),
      'disabled状態のtriggerへfocusを送らず、再有効化後に復帰してください');
  });
}

test('作業プロフィール管理dialogはnative focus復元完了後にも起点へfocusを戻す', () => {
  assert.match(projectUi, /connectDialogFocusReturn\(agentProfileManageDialog,\s*\(\)\s*=>\s*agentProfileManageOpen\)/u,
    'close直後のnative focus restoreが起点buttonへの復帰を上書きしないよう共有dialog契約を使ってください');
});

test('作業プロフィール取込dialogはnative focus復元完了後にも種類別の起点へfocusを戻す', () => {
  const start = projectUi.indexOf('async function openAgentProfileImport(');
  const end = projectUi.indexOf('\nagentProfileImportSillyTavernButton.addEventListener', start);
  const implementation = projectUi.slice(start, end);
  assert.match(projectUi, /let agentProfileImportFocusTarget;[\s\S]{0,140}connectDialogFocusReturn\(agentProfileImportDialog,\s*\(\)\s*=>\s*agentProfileImportFocusTarget\)/u,
    'close eventが発火する前に破棄されない共有focus復帰Adapterを使ってください');
  assert.match(implementation, /agentProfileImportFocusTarget\s*=\s*trigger/u);
  assert.doesNotMatch(implementation, /focusReturnAdapter|connectDialogFocusReturn|\.dispose\(\)/u,
    'dialogのclose eventが配送される前に一時Adapterを破棄しないでください');
  assert.match(implementation, /setTimeout\(\(\)\s*=>\s*\{\s*if\s*\(agentProfileImportFocusRevision === focusRevision\)\s*agentProfileImportFocusTarget\s*=\s*undefined;\s*\},\s*DIALOG_FOCUS_RELEASE_DELAY_MS\)/u,
    'native focus復元後に起点参照を消してください');
});
