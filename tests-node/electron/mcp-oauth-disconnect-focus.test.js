import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

test('MCP OAuth解除後は無効化される起点buttonでなくserver選択へfocusする', async () => {
  const [ui, main] = await Promise.all([
    readFile(path.join(repositoryRoot, 'src', 'electron', 'mcp-ui.js'), 'utf8'),
    readFile(path.join(repositoryRoot, 'src', 'electron', 'main.js'), 'utf8'),
  ]);
  const handler = ui.match(/oauthDisconnectConfirm\.addEventListener\('click',[\s\S]*?\n  \}\);/u)?.[0];
  assert.ok(handler, 'OAuth解除の操作handlerが必要です');
  assert.match(handler, /if \(disconnected\) select\.focus\(\);/u,
    '解除成功後に更新済みserver選択へfocusする必要があります');
  assert.match(main, /oauthDisconnectGuiResult\.disconnectFocusReturned/u,
    '実GUI smokeで解除後のfocus先を確認する必要があります');
  assert.match(main, /mcpOAuthDisconnectFocusReturned: oauthDisconnectGuiResult\.disconnectFocusReturned/u,
    '解除後のfocus確認をGUI smoke必須条件にする必要があります');
});
