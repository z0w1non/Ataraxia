import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

test('Electron GUI smokeはOpenAPI資格情報削除後の実フォーカス遷移を検証する', async () => {
  const main = await readFile(path.join(repositoryRoot, 'src', 'electron', 'main.js'), 'utf8');
  const smoke = await readFile(path.join(repositoryRoot, 'src', 'electron', 'gui-smoke-openapi.js'), 'utf8');
  assert.match(main, /inspectOpenApiOperations\.toString\(\)/u);
  const openapi = await readFile(path.join(repositoryRoot, 'src', 'electron', 'openapi-ui.js'), 'utf8');
  const [html, css] = await Promise.all([
    readFile(path.join(repositoryRoot, 'src', 'electron', 'index.html'), 'utf8'),
    readFile(path.join(repositoryRoot, 'src', 'electron', 'styles.css'), 'utf8'),
  ]);
  assert.match(smoke, /const credentialDeleted = await waitFor\(\(\) => credentialDelete\.disabled\s*&& credentialStatus\.textContent\.includes\('未登録です'\)\);/u,
    '資格情報状態の更新完了を待つ必要があります');
  assert.match(smoke, /const deleteFocusReturned = await waitFor\(\(\) => document\.activeElement === credentialScheme && !credentialScheme\.disabled, 2000\);/u,
    '資格情報状態更新の後、実際の有効な認証スキーム欄へfocusが戻るまでbounded waitする必要があります');
  assert.match(smoke, /credentialDelete\.focus\(\);\s*credentialDelete\.click\(\);/u,
    '削除dialogは実際のクリック起点にfocusしてから開いてください');
  assert.match(smoke, /activeElementKind = document\.activeElement === credentialScheme \? 'expected-target'[\s\S]*?dialog-descendant/u,
    '資格情報削除後のfocus先を個人情報のない固定カテゴリで診断してください');
  assert.match(openapi, /connectDialogFocusReturn\(deleteDialog,\s*\(\)\s*=>\s*credentialDelete\.disabled\s*\?\s*schemeInput\s*:\s*credentialDelete\)/u,
    '取消時は削除起点へ、削除後は無効化された起点でなく認証スキーム欄へ共有dialog adapterでfocusを戻してください');
  assert.match(smoke, /const deleteCancelFocusedInitially = document\.activeElement === deleteCancel;/u);
  assert.ok(smoke.includes("deleteAriaDescribedBy.split(/\\s+/u)"),
    '複数説明IDのうちdialog説明を正しく分割してください');
  assert.match(smoke, /deleteFocusReturned, deleteFocusDiagnostics, deleteDialogLayoutValid, deleteDialogGeometry, credentialDeleted/u,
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
  assert.match(html, /id="mcp-oauth-disconnect-dialog"[^>]*class="confirmation-dialog ui-dialog"/u);
  assert.match(html, /id="mcp-tool-confirmation-dialog"[^>]*class="confirmation-dialog ui-dialog"/u);
  assert.match(html, /id="openapi-credential-delete-dialog"[^>]*class="confirmation-dialog ui-dialog"/u);
  assert.match(css, /#mcp-tool-confirmation-dialog,\s*\.confirmation-dialog,[\s\S]*?\{[^}]*width:\s*min\(36rem,\s*calc\(100vw\s*-\s*3rem\)\)/u,
    '確認dialogは共有された読みやすい幅規則を使う必要があります');
  assert.match(main, /const oauthOriginalWindowBounds = mainWindow\.getBounds\(\);\s*mainWindow\.setSize\(900, 600\);/u,
    'OAuth dialogを最小Windowで実測する必要があります');
  assert.match(main, /const openApiOriginalWindowBounds = mainWindow\.getBounds\(\);\s*mainWindow\.setSize\(900, 600\);/u,
    'OpenAPI dialogを最小Windowで実測する必要があります');
});

test('OpenAPI credentials smokeは対象drawerとdetailsを表示状態にして操作する', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  const start = main.indexOf('let openApiGuiResult = await mainWindow.webContents.executeJavaScript');
  const end = main.indexOf('const openApiOriginalWindowBounds', start);
  const flow = await readFile(new URL('../../src/electron/gui-smoke-openapi.js', import.meta.url), 'utf8');
  assert.ok(start >= 0 && end > start && main.includes('inspectOpenApiSettings.toString()'));
  assert.match(flow, /const settingsPanel = document\.querySelector\('#settings-panel'\);[\s\S]{0,260}if \(settingsPanel\.hidden\) document\.querySelector\('#settings-view-toggle'\)\.click\(\)/u,
    'OpenAPI tabを操作する前に設定画面を実際に表示してください');
  assert.match(flow, /if \(openApiDetails && !openApiDetails\.open\) openApiDetails\.querySelector\(':scope > summary'\)\?\.click\(\)/u,
    '認証入力を隠すdetailsを操作前に開いてください');
  assert.ok(flow.includes("if (openApiTab?.getAttribute('aria-selected') !== 'true') openApiTab?.click();")
    && /const openApiPageVisible = await waitFor\(\(\) => settingsPanel\.hidden === false[\s\S]*?openApiPage\?\.hidden === false/u.test(flow),
    '資格情報操作前にOpenAPI tabとpageが選択表示状態になったことを待ってください');
  assert.doesNotMatch(flow, /^\s*document\.querySelector\('#openapi-settings-details'\)\?\.querySelector\(':scope > summary'\)\?\.click\(\);/mu,
    'OpenAPI detailsを無条件で閉じないでください');
});

test('OpenAPI operation smokeは後続画面遷移後もOpenAPI drawerを再選択する', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  const start = main.indexOf('const openApiOperationResult = await mainWindow.webContents.executeJavaScript');
  const end = main.indexOf("reportGuiSmokeStage('OpenAPI実操作')", start);
  const smoke = await readFile(new URL('../../src/electron/gui-smoke-openapi.js', import.meta.url), 'utf8');
  const flow = smoke.slice(smoke.indexOf('export async function inspectOpenApiOperations'));
  assert.ok(start >= 0 && end > start && main.includes('inspectOpenApiOperations.toString()'));
  assert.ok(flow.includes("if (openApiTab?.getAttribute('aria-selected') !== 'true') openApiTab?.click();"),
    '別の設定画面を操作した後にOpenAPI tabを再選択してください');
  assert.match(flow, /openApiPageVisible = await waitFor\([\s\S]{0,300}openApiPage\?\.hidden === false/u,
    '資格情報削除操作の前に対象pageが可視になるまで待ってください');
});
