import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const renderer = await readFile(new URL('../../src/electron/project-ui.js', import.meta.url), 'utf8');
const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
const report = await readFile(new URL('./gui-smoke-report.js', import.meta.url), 'utf8');

test('Session切替時に進行中のフォローアップ候補を取消し古い結果statusを破棄する', () => {
  const cancel = renderer.slice(renderer.indexOf('function cancelFollowUpSuggestionsForSessionChange'),
    renderer.indexOf('followUpCancel.addEventListener'));
  const selectSession = renderer.slice(renderer.indexOf('async function selectSession'),
    renderer.indexOf('async function createProjectSession'));
  assert.ok(cancel.includes('followUpOperationId = undefined')
    && cancel.includes('followUpSuggestions.cancel(operationId)'),
  'Session遷移時に操作IDを先に無効化してから取消要求を送ってください');
  assert.ok(selectSession.includes('await cancelFollowUpSuggestionsForSessionChange()')
    && selectSession.indexOf('await cancelFollowUpSuggestionsForSessionChange()') < selectSession.indexOf('selectedSession = { projectName')
    && selectSession.includes('if (!isCurrentSelection()) return;'),
  '取消IPC完了後も最新の選択要求だけがSessionを切り替えるようにしてください');
  assert.ok(main.includes('guiSmokeFollowUpGate') && main.includes('followUpSessionSwitchRaceSafe')
    && report.includes('followUpSessionSwitchRaceSafe'),
  '遅延候補生成の画面遷移を可視smokeと受入れレポートへ接続してください');
});

test('候補生成中の明示キャンセルは操作IDを無効化して遅延応答によるダイアログ再表示を防ぐ', () => {
  assert.ok(/followUpCancel\.addEventListener\('click',\s*\(\)\s*=>\s*\{\s*void cancelFollowUpSuggestionsForSessionChange\(\);\s*\}\)/u.test(renderer),
    'キャンセルボタンをSession切替と共通の候補取消処理へ接続してください');
  assert.ok(main.includes('nextRequestCancelled') && main.includes('followUpSuggestionsOperation'),
    'GUI smokeは取消後の未表示と操作終了を確認してください');
});
