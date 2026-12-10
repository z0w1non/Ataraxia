import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
const html = await readFile(new URL('../../src/electron/index.html', import.meta.url), 'utf8');
const start = main.indexOf('const sessionResult = await mainWindow.webContents.executeJavaScript');
const end = main.indexOf('const profileSettingsResult =', start);
const flow = main.slice(start, end);

test('Quick Request変数入力dialogは最初の変数へfocusし、実GUI smokeで確認する', () => {
  assert.match(flow, /quickRequestVariableDialogInitialFieldFocused/u,
    '変数dialogを開いた直後の入力focusを実操作で検証してください');
  assert.match(flow, /document\.querySelector\('#quick-request-variables-apply'\)\.click\(\)/u,
    '下書き挿入の実buttonを名前スコープから取得して操作してください');
  assert.match(flow, /quickRequestMissingVariableRejected/u,
    '必須変数が空のとき挿入と送信を拒否し、入力修正後に回復できることを実操作で確認してください');
  assert.match(flow, /window\.__ataraxiaGuiSmokeSetValue\(variable,\s*'the launch scope'\)/u,
    '必須変数の修正は実inputイベントをbubbleして操作到達台帳へ記録してください');
  assert.doesNotMatch(flow, /variable\.value\s*=\s*'the launch scope'/u,
    'inputイベントを経由しない値代入をsmokeへ残さないでください');
  assert.match(main, /quickRequestMissingVariableRejected:\s*sessionResult\.quickRequestMissingVariableRejected/u,
    '必須変数拒否と回復をGUI受入れgateへ接続してください');
  assert.match(main, /quickRequestVariableDialogInitialFieldFocused:\s*sessionResult\.quickRequestVariableDialogInitialFieldFocused/u,
    '初期入力focusをGUI受入れgateへ接続してください');
  assert.match(main, /quickRequestVariableDialogInitialFieldFocused:\s*checks\.quickRequestVariableDialogInitialFieldFocused/u,
    '実GUI smokeの報告へ入力focusの観測値を残してください');
  const dialog = html.match(/<dialog id="quick-request-variables-dialog"[\s\S]*?<\/dialog>/u)?.[0] ?? '';
  assert.doesNotMatch(dialog, /id="quick-request-variables-cancel"[^>]*autofocus/u,
    '入力dialogではcancel buttonへ自動focusしないでください');
});
