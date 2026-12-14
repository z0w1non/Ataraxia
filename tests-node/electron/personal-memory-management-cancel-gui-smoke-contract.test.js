import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const source = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
const projectUi = await readFile(new URL('../../src/electron/project-ui.js', import.meta.url), 'utf8');
const runner = await readFile(new URL('../run-electron-gui-smoke.js', import.meta.url), 'utf8');
const start = source.indexOf('const personalMemorySessionRow = currentSessionButton?.closest(\'li\');');
const end = source.indexOf('const selectedSessionId =', start);
const flow = source.slice(start, end);

test('個人メモリ管理の取消は実button click後にcatalog・dialog・focusを確認する', () => {
  assert.match(flow, /personalMemoryManageSessionActionsTrigger[\s\S]*?\.click\(\)[\s\S]*?personalMemoryManageSessionActions\?\.matches\(':popover-open'\)[\s\S]*?personalMemoryManageButton\.click\(\)/u,
    'Session操作Popoverを表示してから、その配下の実管理buttonを操作してください');
  assert.match(flow, /personalMemoryManageButton\?\.isConnected/u,
    'focus復帰先となる起点buttonが現行DOMに接続していることを確認してください');
  assert.match(flow, /personalMemoryCatalogBeforeCancel[\s\S]*?personalMemoryCatalogAfterCancel/u,
    '取消前後の保存catalogを比較してください');
  assert.match(flow, /const memoryCancelStatus[\s\S]*?querySelector\('#personal-memory-manage-cancel'\)\.click\(\);\s*await new Promise\(\(resolve\) => requestAnimationFrame\(resolve\)\);\s*const personalMemoryManagementCancelStatusMatchesAtClose/u,
    '短時間で消える取消通知はdialogを閉じた直後に採取し、後続のfocus待ちと分離してください');
  assert.match(flow, /memoryCatalogDraft\.entries\.push\(\{ id: 'smoke-cancel-draft'/u,
    '空catalogでも未保存の取消fixtureを生成できるようにしてください');
  assert.match(flow, /personalMemoryManagementCancelPreserved[\s\S]*?personalMemoryCancelFocusReturned/u,
    '取消後のcatalog不変とtrigger focus復帰を合否へ接続してください');
  assert.match(flow, /個人メモリの管理をキャンセルしました。保存データは変更されていません。/u,
    '取消完了の文脈付きstatusを画面で確認してください');
  assert.match(source, /personalMemoryManagementCancelPreserved:\s*sessionResult\.personalMemoryManagementCancelPreserved/u,
    '取消結果をGUI smoke合否へ接続してください');
  assert.match(runner, /personalMemoryManagementCancelPreserved:\s*result\.personalMemoryManagementCancelPreserved/u,
    '取消結果をsmoke summaryへ出力してください');
  const start = projectUi.indexOf('async function openPersonalMemoryManagement(trigger, returnFocus = trigger)');
  const end = projectUi.indexOf('\nasync function openAgentProfileManagement()', start);
  const implementation = projectUi.slice(start, end);
  assert.match(projectUi, /openPersonalMemoryManagement\(managePersonalMemoriesButton,\s*sessionActionsSummary\)/u,
    '閉じるSession操作Popover内の項目ではなく、常時表示されるmenu起点をfocus復帰先にしてください');
  assert.match(implementation, /trigger\.disabled = false;\s*if \(returnFocus\.isConnected && !returnFocus\.disabled\) returnFocus\.focus\(\)/u,
    'dialog終了時に起点を再有効化してから有効なfocus復帰先へ戻してください');
  assert.match(projectUi, /let personalMemoryManageFocusTarget;[\s\S]*?connectDialogFocusReturn\(personalMemoryManageDialog,\s*\(\)\s*=>\s*personalMemoryManageFocusTarget\)/u,
    '個人メモリ管理dialogのfocus復帰先をclose後に解決してください');
  assert.match(implementation, /personalMemoryManageFocusTarget\s*=\s*returnFocus/u,
    '非同期のdialog終了後にmenuの可視起点へfocusを戻してください');
});
