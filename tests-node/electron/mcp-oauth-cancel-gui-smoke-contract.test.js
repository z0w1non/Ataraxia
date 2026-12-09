import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('OAuthキャンセル結果を状態再読込後も表示し、認証中GUI経路と無保存を検証する', async () => {
  const [ui, main] = await Promise.all([
    readFile(new URL('../../src/electron/mcp-ui.js', import.meta.url), 'utf8'),
    readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8'),
  ]);
  const connectHandler = ui.match(/oauthConnect\.addEventListener\('click',[\s\S]*?\n  \}\);/u)?.[0] ?? '';
  assert.match(connectHandler, /oauthCancelRequested \? translate\('OAuth認証をキャンセルしました。資格情報は保存されていません。'\)/u,
    '取消後は未保存を明示する具体的なstatusを維持してください');
  assert.match(connectHandler, /await refreshOAuthStatus\(\);[\s\S]*?oauthStatus\.textContent = finalOAuthStatus/u,
    '状態再読込で取消statusを上書きしないでください');
  assert.match(main, /guiSmokeOAuthHoldCallback/u,
    '合成OAuth callbackを保留して認証中状態を実際に作ってください');
  assert.match(main, /oauthCancelGuiResult/u,
    '画面上のOAuth cancel button操作結果を保存してください');
  assert.match(main, /mcpOAuthCancelledInVisibleUi: oauthCancelGuiResult\.cancelledWithoutCredential/u,
    'GUI smoke gateでcancel表示とcredential未保存を必須にしてください');
  assert.match(main, /oauthCancelDiagnostics: oauthCancelGuiResult/u,
    'OAuth取消の利用者可視結果を失敗診断へ記録してください');
});
