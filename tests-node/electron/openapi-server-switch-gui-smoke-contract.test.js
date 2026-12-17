import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const source = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
const start = source.indexOf('let openApiGuiResult = await mainWindow.webContents.executeJavaScript');
const end = source.indexOf('const openApiCredentialIdentity =', start);
const flow = await readFile(new URL('../../src/electron/gui-smoke-openapi.js', import.meta.url), 'utf8');
assert.ok(start >= 0 && end > start && source.includes('inspectOpenApiSettings.toString()'));

test('OpenAPI server切替は古いoperation・responseを消し、credentialをserver単位に分ける', () => {
  assert.match(flow, /smoke_openapi_alt/u, '2つ目の合成serverを作成してください');
  assert.match(flow, /#openapi-server-select[\s\S]*?smoke_openapi_alt/u, 'server選択を実際に切り替えてください');
  assert.match(flow, /openApiServerSwitchClearedStaleState/u, 'operation・schema・結果・挿入状態の消去を記録してください');
  assert.match(flow, /openApiCredentialIsolatedByServer/u, 'server切替後のcredential状態を待ち、元serverと分離してください');
  assert.match(source, /openApiServerSwitchClearedStaleState:[\s\S]*?openApiGuiResult\.openApiServerSwitchClearedStaleState/u,
    'server切替の状態遷移をGUI gateへ接続してください');
});
