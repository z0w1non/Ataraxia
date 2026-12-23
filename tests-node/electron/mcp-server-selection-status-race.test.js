import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFile } from 'node:fs/promises';
import { initializeMcpSettingsUi } from '../../src/electron/mcp-ui.js';
import { reactRendererStub } from '../support/react-renderer-stub.js';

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

async function createCredentialUiHarness() {
  const elements = new Map();
  const document = {
    querySelector(selector) {
      if (!elements.has(selector)) elements.set(selector, this.createElement());
      return elements.get(selector);
    },
    createElement() {
      const listeners = new Map();
      return { value: '', textContent: '', disabled: false, classList: { add() {} },
        addEventListener(type, callback) { listeners.set(type, [...(listeners.get(type) ?? []), callback]); },
        dispatch(type) { return (listeners.get(type) ?? []).map((callback) => callback({ target: this, preventDefault() {} })).at(-1); },
        replaceChildren() {}, append() {} };
    },
  };
  const pending = deferred();
  const writes = [];
  await initializeMcpSettingsUi(document, { mcpServers: {
    list: async () => ['alpha', 'beta'].map((id) => ({ id, name: id, enabled: true, transport: 'streamable-http' })),
    getCredentialStatus: async () => ({ stored: false }),
    getOAuthStatus: async () => ({ connected: false }),
    setCredential: (id, token) => { writes.push([id, token]); return pending.promise; },
    deleteCredential: (id) => { writes.push([id]); return pending.promise; },
  } }, undefined, reactRendererStub);
  const get = (id) => document.querySelector('#' + id);
  const select = get('mcp-server-select');
  select.value = 'alpha';
  select.dispatch('change');
  await new Promise((resolve) => setImmediate(resolve));
  return { get, select, pending, writes };
}

test('MCP資格情報の保存中にサーバーを切り替えても新しい入力と状態を上書きしない', async () => {
  const { get, select, pending, writes } = await createCredentialUiHarness();
  get('mcp-bearer-token').value = 'alpha-secret';
  const saving = get('mcp-bearer-save').dispatch('click');
  select.value = 'beta';
  select.dispatch('change');
  await new Promise((resolve) => setImmediate(resolve));
  get('mcp-bearer-token').value = 'beta-draft';
  const status = get('mcp-bearer-status').textContent;
  pending.resolve();
  await saving;
  assert.deepEqual(writes, [['alpha', 'alpha-secret']]);
  assert.equal(get('mcp-bearer-token').value, 'beta-draft');
  assert.equal(get('mcp-bearer-status').textContent, status);
});

test('MCP資格情報の削除失敗が切替先や再選択したサーバーの状態を上書きしない', async () => {
  const { get, select, pending, writes } = await createCredentialUiHarness();
  const deleting = get('mcp-bearer-delete').dispatch('click');
  select.value = 'beta';
  select.dispatch('change');
  select.value = 'alpha';
  select.dispatch('change');
  await new Promise((resolve) => setImmediate(resolve));
  const status = get('mcp-bearer-status').textContent;
  assert.equal(status, 'Bearer tokenは未登録です。');
  pending.reject(new Error('synthetic deletion failure'));
  await deleting;
  assert.deepEqual(writes, [['alpha']]);
  assert.equal(get('mcp-bearer-status').textContent, status);
});

test('MCP資格情報の保存失敗でも入力を消去し再入力できる', async () => {
  const { get, pending } = await createCredentialUiHarness();
  get('mcp-bearer-token').value = 'synthetic-secret';
  const saving = get('mcp-bearer-save').dispatch('click');
  assert.equal(get('mcp-bearer-token').value, '');
  pending.reject(new Error('synthetic save failure'));
  await saving;
  assert.match(get('mcp-bearer-status').textContent, /保存できませんでした/u);
  assert.equal(get('mcp-bearer-save').disabled, false);
});
