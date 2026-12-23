import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createMcpOAuthSmokeMessages, inspectMcpOAuthControls } from '../../src/electron/gui-smoke-mcp-oauth.js';

test('OAuth取消・接続・切断の操作契約を表示版と非表示版で検証する', async () => {
  assert.equal(typeof inspectMcpOAuthControls, 'function');
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  assert.match(main, /result\.mcpOAuthConnection = await inspectMcpOAuthConnection/u);
  assert.match(main, /!result\.mcpOAuthConnection\?\.passed/u);
  assert.match(main, /await inspectMcpOAuthConnection\(mainWindow, userDataRoot/u);
});

test('OAuth検証の期待値は言語定義から取得し不足を拒否する', () => {
  const keys = ['OAuth認証をキャンセルしました。資格情報は保存されていません。',
    'OAuth接続済みです。tokenは暗号化して保存されます。', 'OAuth接続済みです。認可scope: {scopes}',
    'OAuth接続を解除し、remote tokenと暗号化資格情報を削除しました。'];
  const translations = Object.fromEntries(keys.map((key, index) => [key, 'translated-' + index]));
  assert.equal(createMcpOAuthSmokeMessages('ja', {}).cancelled, keys[0]);
  assert.equal(createMcpOAuthSmokeMessages('en', translations).connectedWithScopes, 'translated-2');
  assert.throws(() => createMcpOAuthSmokeMessages('en', {}));
});
