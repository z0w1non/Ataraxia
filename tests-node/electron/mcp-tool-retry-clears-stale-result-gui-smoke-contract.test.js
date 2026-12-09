import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
const start = main.indexOf('const mcpSettingsResult = await mainWindow.webContents.executeJavaScript');
const end = main.indexOf('const credentialIdentity = createHash', start);
const flow = main.slice(start, end);

test('MCP再実行が失敗したら前回の応答を残さず実GUI smokeで確認する', () => {
  assert.match(flow, /mcpToolRetryClearedOldResult/u,
    '成功後の通信失敗で前回の結果を消す実GUI操作を確認してください');
  assert.match(main, /mcpToolRetryClearedOldResult:\s*mcpSettingsResult\.mcpToolRetryClearedOldResult/u,
    '再実行失敗後の古い結果消去をGUI受入れgateへ接続してください');
});
