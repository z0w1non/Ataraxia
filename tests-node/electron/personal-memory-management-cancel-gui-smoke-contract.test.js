import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const source = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
const projectUi = await readFile(new URL('../../src/electron/project-ui.js', import.meta.url), 'utf8');
const runner = await readFile(new URL('../run-electron-gui-smoke.js', import.meta.url), 'utf8');
const start = source.indexOf('const personalMemoryManageButton = document.querySelector(\'#project-list > li[data-project-name="${smokeName}"] [data-manage-personal-memories]\');');
const end = source.indexOf('const selectedSessionId =', start);
const flow = source.slice(start, end);

test('個人メモリ管理の取消は実button click後にcatalog・dialog・focusを確認する', () => {
  assert.match(flow, /document\.querySelector\('#project-list > li\[data-project-name="\$\{smokeName\}"\] \[data-manage-personal-memories\]'\)[\s\S]*?personalMemoryManageButton\.click\(\)[\s\S]*?document\.querySelector\('#personal-memory-manage-cancel'\)\.click\(\)/u,
    '現行Project row上の管理buttonからdialogを開き、実取消buttonを操作してください');
  assert.match(flow, /personalMemoryManageButton\?\.isConnected/u,
    'focus復帰先となる起点buttonが現行DOMに接続していることを確認してください');
  assert.match(flow, /personalMemoryCatalogBeforeCancel[\s\S]*?personalMemoryCatalogAfterCancel/u,
    '取消前後の保存catalogを比較してください');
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
  const start = projectUi.indexOf('async function openPersonalMemoryManagement(trigger)');
  const end = projectUi.indexOf('\nasync function openAgentProfileManagement()', start);
  const implementation = projectUi.slice(start, end);
  assert.match(implementation, /trigger\.disabled = false;\s*trigger\.focus\(\)/u,
    'dialog終了時に起点を再有効化してからfocusを戻してください');
});
