import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
const source = await readFile(new URL('../../src/electron/mcp-ui.js', import.meta.url), 'utf8');
const start = main.indexOf('const mcpSettingsResult = await mainWindow.webContents.executeJavaScript');
const end = main.indexOf('const credentialIdentity = createHash', start);
const flow = main.slice(start, end);

test('MCP server切替は古いtool実行結果を消し、実GUI smokeで状態を確認する', () => {
  assert.match(flow, /mcpServerSwitchClearedCallResult/u,
    'MCP server切替後の実行結果消去を実GUI操作で確認してください');
  assert.match(main, /mcpServerSwitchClearedCallResult:\s*mcpSettingsResult\.mcpServerSwitchClearedCallResult/u,
    'server切替の結果をGUI受入れgateへ接続してください');
  const changeHandler = source.match(/select\.addEventListener\('change',\s*\(\)\s*=>\s*\{([\s\S]*?)\}\);/u)?.[1] ?? '';
  assert.match(changeHandler, /callResult\.textContent\s*=\s*translate\(''\)/u,
    'server変更時に前serverのtool応答を表示から除去してください');
  assert.match(changeHandler, /callStatus\.textContent\s*=\s*translate\(''\)/u,
    'server変更時に前serverのtool実行statusを表示から除去してください');
});
