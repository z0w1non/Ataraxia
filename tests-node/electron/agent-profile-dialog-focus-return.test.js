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
