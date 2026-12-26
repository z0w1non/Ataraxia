import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

test('削除処理の失敗は開いた確認dialog内へ表示され、処理中のEscapeは閉じない', async () => {
  const [html, projectUi, openApiUi, mcpUi, main] = await Promise.all([
    readFile(path.join(root, 'src/electron/index.html'), 'utf8'),
    readFile(path.join(root, 'src/electron/project-ui.js'), 'utf8'),
    readFile(path.join(root, 'src/electron/openapi-ui.js'), 'utf8'),
    readFile(path.join(root, 'src/electron/mcp-ui.js'), 'utf8'),
    readFile(path.join(root, 'src/electron/main.js'), 'utf8'),
  ]);
  assert.match(html, /id="model-parameter-preset-delete-dialog"[^>]*aria-describedby="model-parameter-preset-delete-message model-parameter-preset-delete-status"/u);
  assert.match(html, /id="model-parameter-preset-delete-status" role="status" aria-live="polite"/u);
  assert.match(html, /id="model-profile-delete-dialog"[^>]*aria-describedby="model-profile-delete-message model-profile-delete-status"/u);
  assert.match(html, /id="model-profile-delete-status" role="status" aria-live="polite"/u);
  assert.match(html, /id="openapi-credential-delete-dialog"[^>]*aria-describedby="openapi-credential-delete-description openapi-credential-delete-status"/u);
  assert.match(html, /id="openapi-credential-delete-status" role="status" aria-live="polite"/u);
  assert.match(projectUi, /setPersistentOperationFeedback\(modelParameterPresetDeleteStatus, translate\('個人プリセットを削除できませんでした。'\)\)/u);
  assert.match(projectUi, /modelParameterPresetDeleteDialog\.addEventListener\('cancel',[\s\S]*?if \(modelParameterPresetDeleteConfirm\.disabled\) event\.preventDefault\(\)/u);
  assert.match(openApiUi, /deleteStatus\.textContent = translate\('資格情報を削除できませんでした。'\)/u);
  assert.match(openApiUi, /deleteDialog\.addEventListener\('cancel',[\s\S]*?if \(deleteConfirm\.disabled\) event\.preventDefault\(\)/u);
  assert.match(html, /id="mcp-oauth-disconnect-dialog"[^>]*aria-describedby="mcp-oauth-disconnect-description mcp-oauth-disconnect-status"/u);
  assert.match(html, /id="mcp-oauth-disconnect-status" role="status" aria-live="polite"/u);
  assert.match(mcpUi, /oauthDisconnectDialog\.addEventListener\('cancel',[\s\S]*?if \(oauthDisconnectConfirm\.disabled\) event\.preventDefault\(\)/u);
  assert.match(mcpUi, /oauthDisconnectStatus\.textContent = disconnectMessage/u);
  assert.match(mcpUi, /disconnectMessage = translate\('OAuth接続を解除できませんでした。tokenとclient ID設定は保持されています。'\)[\s\S]*?oauthDisconnectStatus\.textContent = disconnectMessage/u);
  assert.match(mcpUi, /oauthDisconnectDialog\.addEventListener\('cancel',[\s\S]*?if \(oauthDisconnectConfirm\.disabled\) event\.preventDefault\(\)/u);
  assert.match(main, /const disconnectBusyEscapeBlocked = dialog\.open && cancel\.disabled && disconnectEscapeEvent\.defaultPrevented/u);
  assert.match(main, /mcpOAuthDisconnectBusyEscapeBlocked: oauthDisconnectGuiResult\.disconnectBusyEscapeBlocked/u);
});
