import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFile } from 'node:fs/promises';

const sourceUrl = new URL('../../src/electron/mcp-ui.js', import.meta.url);

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((accept, decline) => { resolve = accept; reject = decline; });
  return { promise, resolve, reject };
}

async function createOAuthStatusHarness() {
  const source = await readFile(sourceUrl, 'utf8');
  const helper = source.match(/  async function refreshOAuthStatus\(\) \{[\s\S]*?\n  \}/u)?.[0];
  assert.ok(helper, '実MCP RendererのOAuth状態更新関数を抽出できること');
  const pending = [];
  const select = { value: 'alpha' };
  const serverStatus = { textContent: '', disabled: false, value: '' };
  const credentialRequests = [];
  const sandbox = {
    servers: [
      { id: 'alpha', transport: 'streamable-http', oauth_client_id: 'alpha-client' },
      { id: 'beta', transport: 'streamable-http', oauth_client_id: 'beta-client' },
    ],
    select,
    oauthClientId: { disabled: false, value: '' },
    oauthScopes: { disabled: false },
    oauthConnect: { disabled: false },
    oauthCancel: { disabled: false },
    oauthDisconnect: { disabled: false },
    oauthStatus: serverStatus,
    bearerDelete: { disabled: false },
    bearerToken: { disabled: false },
    bearerSave: { disabled: false },
    bearerStatus: { textContent: '' },
    oauthConnected: false,
    oauthOperationId: null,
    credentialStatusRevision: 0,
    oauthStatusRevision: 0,
    translate: (value) => value,
    bridge: { mcpServers: { getOAuthStatus: (serverId) => {
      const request = deferred();
      pending.push({ serverId, ...request });
      return request.promise;
    }, getCredentialStatus: (serverId) => {
      const request = deferred();
      credentialRequests.push({ serverId, ...request });
      return request.promise;
    } } },
  };
  const credentialHelper = source.match(/  async function refreshCredentialStatus\(\) \{[\s\S]*?\n  \}/u)?.[0];
  assert.ok(credentialHelper, '実MCP Rendererのcredential状態更新関数を抽出できること');
  vm.runInNewContext(`${helper}\n${credentialHelper}\nglobalThis.refreshOAuthStatus = refreshOAuthStatus;\nglobalThis.refreshCredentialStatus = refreshCredentialStatus;`, sandbox);
  return { refresh: sandbox.refreshOAuthStatus, refreshCredential: sandbox.refreshCredentialStatus,
    pending, credentialRequests, select, sandbox };
}

test('Server切替後に遅れて失敗したOAuth状態取得は切替先の表示を上書きしない', async () => {
  const harness = await createOAuthStatusHarness();
  const alphaRefresh = harness.refresh();
  harness.select.value = 'beta';
  const betaRefresh = harness.refresh();
  harness.pending[1].resolve({ connected: true });
  await betaRefresh;
  harness.pending[0].reject(new Error('synthetic stale OAuth status failure'));
  await alphaRefresh;

  assert.equal(harness.sandbox.oauthConnected, true);
  assert.equal(harness.sandbox.oauthStatus.textContent,
    'OAuth接続済みです。tokenは暗号化して保存されます。');
});

test('Server切替後に遅れて失敗したcredential状態取得は切替先の表示を上書きしない', async () => {
  const harness = await createOAuthStatusHarness();
  const alphaRefresh = harness.refreshCredential();
  harness.select.value = 'beta';
  const betaRefresh = harness.refreshCredential();
  harness.credentialRequests[1].resolve({ stored: true });
  await betaRefresh;
  harness.credentialRequests[0].reject(new Error('synthetic stale credential status failure'));
  await alphaRefresh;

  assert.equal(harness.sandbox.bearerStatus.textContent,
    'Bearer tokenはOS保護の暗号化形式で保存済みです。');
});

test('MCP Server選択の変更はcredentialとOAuthの両状態を更新する', async () => {
  const source = await readFile(sourceUrl, 'utf8');
  assert.match(source, /select\.addEventListener\('change',\s*\(\)\s*=>\s*\{[\s\S]*?refreshCredentialStatus\(\);[\s\S]*?refreshOAuthStatus\(\);[\s\S]*?\}\);/u,
    'Server切替時にOAuth状態も選択中Serverから再取得すること');
});
