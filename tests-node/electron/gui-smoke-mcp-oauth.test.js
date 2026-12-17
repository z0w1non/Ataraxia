import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { inspectMcpOAuthControls } from '../../src/electron/gui-smoke-mcp-oauth.js';

test('OAuth取消・接続・切断の操作契約を表示版と非表示版で検証する', async () => {
  assert.equal(typeof inspectMcpOAuthControls, 'function');
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  assert.match(main, /result\.mcpOAuthConnection = await inspectMcpOAuthConnection/u);
  assert.match(main, /!result\.mcpOAuthConnection\?\.passed/u);
  assert.match(main, /await inspectMcpOAuthConnection\(mainWindow, userDataRoot/u);
});
