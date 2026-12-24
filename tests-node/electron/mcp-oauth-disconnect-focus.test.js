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
  assert.match(ui, /connectDialogFocusReturn\(oauthDisconnectDialog,\s*\(\)\s*=>\s*oauthConnected\s*\?\s*oauthDisconnect\s*:\s*select\)/u,
    '解除前はdialog起点へ、解除後は有効なserver選択へ共有dialog adapterでfocusを戻してください');
  assert.match(handler, /if \(disconnected\) select\.focus\(\);/u,
    '解除成功後に更新済みserver選択へfocusする必要があります');
  assert.match(main, /oauthDisconnectGuiResult\.disconnectFocusReturned/u,
    '実GUI smokeで解除後のfocus先を確認する必要があります');
  const flow = main.slice(main.indexOf('const oauthDisconnectGuiResult ='),
    main.indexOf('const activeElementKind =', main.indexOf('const oauthDisconnectGuiResult =')));
  assert.match(flow, /waitForGuiDomState\.toString\(\)[\s\S]*?status\.textContent === messages\.disconnected[\s\S]*?timeoutMs: 8000/u,
    '解除statusの変更通知または期限で待機してください');
  assert.match(flow, /waitForGuiDomState\.toString\(\)[\s\S]*?document\.activeElement === select[\s\S]*?timeoutMs: 2000[\s\S]*?events: \['focusin'\]/u,
    'フォーカス通知を購読して解除後のserver選択への復帰を待ってください');
  assert.doesNotMatch(flow, /setTimeout\(resolve, (?:20|25)\)/u,
    '状態が変わらない間の固定間隔pollを繰り返さないでください');
  assert.match(main, /remove\.focus\(\);\s*remove\.click\(\);[\s\S]*?dialog\.open\)\s*confirm\.click\(\)/u,
    'OAuth解除dialogは実クリックと同様に起点buttonへfocusしてから開いてください');
  assert.match(main, /cancelledPreservedConnected[\s\S]*?remove\.focus\(\);\s*remove\.click\(\)/u,
    '取消後に再度dialogを開く操作もfocus可能な実クリック経路にしてください');
  assert.match(main, /activeElementKind = document\.activeElement === select \? 'expected-target'[\s\S]*?dialog-descendant/u,
    'focus復帰失敗時は個人情報を含まない固定カテゴリで実際のfocus先を診断してください');
  assert.match(main, /mcpOAuthDisconnectFocusReturned: oauthDisconnectGuiResult\.disconnectFocusReturned/u,
    '解除後のfocus確認をGUI smoke必須条件にする必要があります');
});

test('MCP OAuth smokeは設定画面とdrawerを表示状態にして実操作する', async () => {
  const main = await readFile(path.join(repositoryRoot, 'src', 'electron', 'main.js'), 'utf8');
  const tools = await readFile(path.join(repositoryRoot, 'src', 'electron', 'gui-smoke-mcp-tools.js'), 'utf8');
  const start = main.indexOf('const mcpSettingsResult = await mainWindow.webContents.executeJavaScript');
  const end = main.indexOf('const oauthConnection = await inspectMcpOAuthConnection', start);
  assert.ok(start >= 0 && end > start, 'MCP共有検査がOAuth操作より先に実行される');
  const flow = main.slice(start, end);
  assert.match(tools, /const settingsPanel = document\.querySelector\('#settings-panel'\);[\s\S]{0,260}if \(settingsPanel\.hidden\) document\.querySelector\('#settings-view-toggle'\)\.click\(\)/u,
    '非表示の設定項目をDOMから操作せず設定画面を実際に表示してください');
  assert.match(tools, /if \(!details\.open\) details\.querySelector\(':scope > summary'\)\?\.click\(\)/u,
    '既定で開いているMCP detailsを操作開始時に閉じないでください');
  assert.doesNotMatch(tools + flow, /^\s*details\.querySelector\(':scope > summary'\)\?\.click\(\);/mu,
    '現在の開閉状態を反転する無条件クリックを使わないでください');
});
