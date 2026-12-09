import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

test('Electron GUI smokeはOpenAPI資格情報削除後の実フォーカス遷移を検証する', async () => {
  const main = await readFile(path.join(repositoryRoot, 'src', 'electron', 'main.js'), 'utf8');
  const [html, css] = await Promise.all([
    readFile(path.join(repositoryRoot, 'src', 'electron', 'index.html'), 'utf8'),
    readFile(path.join(repositoryRoot, 'src', 'electron', 'styles.css'), 'utf8'),
  ]);
  assert.match(main, /const credentialDeleted = await waitFor\(\(\) => credentialDelete\.disabled\s*&& credentialStatus\.textContent\.includes\('未登録です'\)\);/u,
    '資格情報状態の更新完了を待つ必要があります');
  assert.match(main, /const deleteFocusReturned = document\.activeElement === credentialScheme && !credentialScheme\.disabled;/u,
    '削除後に実際の有効な認証スキーム要素へfocusしたことを確認する必要があります');
  assert.match(main, /const deleteCancelFocusedInitially = document\.activeElement === deleteCancel;/u);
  assert.ok(main.includes("deleteAriaDescribedBy.split(/\\\\s+/u)"),
    '複数説明IDのうちdialog説明を正しく分割できるようtemplate内のescapeを保持してください');
  assert.match(main, /deleteFocusReturned, deleteDialogLayoutValid, deleteDialogGeometry, credentialDeleted/u,
    'focus結果をGUI smokeの返却値へ含める必要があります');
  assert.match(main, /openApiCredentialDeleteFocusReturned: openApiGuiResult\.deleteFocusReturned/u,
    'focus遷移がGUI smoke受入れgateになる必要があります');
  assert.match(main, /openApiCredentialDeleteDialogLayoutValid: openApiGuiResult\.deleteDialogLayoutValid/u,
    '実OpenAPI dialogのviewport内矩形と操作button包含を受入れ条件にする必要があります');
  assert.match(main, /openApiCredentialDeleteDialogGeometry: openApiGuiResult\.deleteDialogGeometry/u,
    'OpenAPI dialogの実測矩形を可視smoke証跡に含める必要があります');
  assert.match(main, /mcpOAuthDisconnectDialogLayoutValid: oauthDisconnectGuiResult\.dialogLayoutValid/u,
    '実MCP OAuth dialogのviewport内矩形と操作button包含を受入れ条件にする必要があります');
  assert.match(main, /mcpOAuthDisconnectDialogGeometry: oauthDisconnectGuiResult\.dialogGeometry/u,
    'MCP OAuth dialogの実測矩形を可視smoke証跡に含める必要があります');
  assert.match(main, /mcpOAuthDisconnectDialogLayoutValid: checks\.mcpOAuthDisconnectDialogLayoutValid/u,
    'MCP OAuth dialogの配置合否を可視smoke結果へ含める必要があります');
  assert.match(main, /mcpToolConfirmationDialogLayoutValid: mcpSettingsResult\.toolDialogLayoutValid/u,
    'MCP tool確認dialogも共有幅規則と操作領域を受入れgateで確認する必要があります');
  assert.match(main, /dialogGeometry = \{ viewport: \{ width: innerWidth, height: innerHeight \}, dialog: box\([^)]+\),\s*cancel: box\([^)]+\), confirm: box\(/u,
    'dialog矩形・viewport・取消/確定操作の実寸を証跡へ保存する必要があります');
  assert.match(html, /id="mcp-oauth-disconnect-dialog"[^>]*class="confirmation-dialog"/u);
  assert.match(html, /id="mcp-tool-confirmation-dialog"[^>]*class="confirmation-dialog"/u);
  assert.match(html, /id="openapi-credential-delete-dialog"[^>]*class="confirmation-dialog"/u);
  assert.match(css, /#mcp-tool-confirmation-dialog,\s*\.confirmation-dialog,[\s\S]*?\{[^}]*width:\s*min\(36rem,\s*calc\(100vw\s*-\s*3rem\)\)/u,
    '確認dialogは共有された読みやすい幅規則を使う必要があります');
  assert.match(main, /const oauthOriginalWindowBounds = mainWindow\.getBounds\(\);\s*mainWindow\.setSize\(900, 600\);/u,
    'OAuth dialogを最小Windowで実測する必要があります');
  assert.match(main, /const openApiOriginalWindowBounds = mainWindow\.getBounds\(\);\s*mainWindow\.setSize\(900, 600\);/u,
    'OpenAPI dialogを最小Windowで実測する必要があります');
});
