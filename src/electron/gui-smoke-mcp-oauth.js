import { createHash } from 'node:crypto';
import { access, readFile } from 'node:fs/promises';
import path from 'node:path';
import { resolveUiTranslationKeys } from './ui-localization.js';

export function createMcpOAuthSmokeMessages(locale, translations) {
  const keys = ['OAuth認証をキャンセルしました。資格情報は保存されていません。',
    'OAuth接続済みです。tokenは暗号化して保存されます。', 'OAuth接続済みです。認可scope: {scopes}',
    'OAuth接続を解除し、remote tokenと暗号化資格情報を削除しました。'];
  const [cancelled, connected, connectedWithScopes, disconnected] = locale === 'ja'
    ? keys : resolveUiTranslationKeys(translations, keys);
  return { cancelled, connected, connectedWithScopes, disconnected };
}

export async function inspectMcpOAuthControls(action, messages) {
  const select = document.querySelector('#mcp-server-select');
  const client = document.querySelector('#mcp-oauth-client-id');
  const scopes = document.querySelector('#mcp-oauth-scopes');
  const connect = document.querySelector('#mcp-oauth-connect');
  const cancel = document.querySelector('#mcp-oauth-cancel');
  const status = document.querySelector('#mcp-oauth-status');
  const json = document.querySelector('#mcp-settings-json');
  const wait = async (predicate) => {
    const deadline = Date.now() + 8000;
    while (Date.now() < deadline) {
      if (predicate()) return true;
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
    return false;
  };
  if (!select || !client || !scopes || !connect || !cancel || !status || !json) return { passed: false };
  if (action === 'start') {
    select.value = 'smoke_http';
    select.dispatchEvent(new Event('change', { bubbles: true }));
    for (const [control, value] of [[client, 'smoke-public-client'], [scopes, 'read']]) {
      control.value = value;
      control.dispatchEvent(new Event('input', { bubbles: true }));
    }
    if (!await wait(() => !connect.disabled)) return { passed: false };
    connect.click();
    return { passed: true };
  }
  if (action === 'cancel') {
    const enabled = await wait(() => !cancel.disabled);
    if (!enabled) return { passed: false };
    cancel.click();
    const message = await wait(() => status.textContent === messages.cancelled);
    const clientIdNotPersisted = JSON.parse(json.value).find((server) => server.id === 'smoke_http')?.oauth_client_id === '';
    return { passed: message && clientIdNotPersisted, cancelEnabledDuringAuthorization: enabled,
      cancellationMessagePreserved: message, clientIdNotPersisted };
  }
  if (action === 'connected') {
    const connected = await wait(() => status.textContent === messages.connected
      || status.textContent === messages.connectedWithScopes.replace('{scopes}', 'read'));
    const clientIdPersistedInSettings = JSON.parse(json.value).find((server) => server.id === 'smoke_http')?.oauth_client_id === 'smoke-public-client';
    return { passed: connected && clientIdPersistedInSettings, connected, clientIdPersistedInSettings };
  }
  if (action === 'disconnect') {
    const remove = document.querySelector('#mcp-oauth-disconnect');
    const dialog = document.querySelector('#mcp-oauth-disconnect-dialog');
    const dismiss = document.querySelector('#mcp-oauth-disconnect-cancel');
    const confirm = document.querySelector('#mcp-oauth-disconnect-confirm');
    if (!remove || !dialog || !dismiss || !confirm || remove.disabled) return { passed: false };
    remove.focus();
    remove.click();
    const dialogShown = dialog.open && document.activeElement === dismiss
      && dialog.getAttribute('aria-describedby') === 'mcp-oauth-disconnect-description mcp-oauth-disconnect-status';
    dismiss.click();
    const cancelledPreservedConnected = !dialog.open && (status.textContent === messages.connected
      || status.textContent === messages.connectedWithScopes.replace('{scopes}', 'read'));
    remove.focus();
    remove.click();
    if (dialog.open) confirm.click();
    const escape = new Event('cancel', { cancelable: true });
    dialog.dispatchEvent(escape);
    const busyEscapeBlocked = dialog.open && dismiss.disabled && escape.defaultPrevented;
    const disconnected = await wait(() => !dialog.open && status.textContent === messages.disconnected);
    const focusReturned = await wait(() => document.activeElement === select && !select.disabled);
    const clientIdCleared = JSON.parse(json.value).find((server) => server.id === 'smoke_http')?.oauth_client_id === '';
    return { passed: dialogShown && cancelledPreservedConnected && busyEscapeBlocked && disconnected && focusReturned && clientIdCleared,
      dialogShown, cancelledPreservedConnected, busyEscapeBlocked, disconnected, focusReturned, clientIdCleared };
  }
  return { passed: false };
}

export async function inspectMcpOAuthConnection(window, userDataRoot, state, messages) {
  const run = (action) => window.webContents.executeJavaScript(
    `(${inspectMcpOAuthControls.toString()})(${JSON.stringify(action)}, ${JSON.stringify(messages)})`, true);
  const identity = createHash('sha256').update('oauth\nsmoke_http\nhttps://mcp.example.test/mcp\nsmoke-public-client').digest('hex');
  const file = path.join(userDataRoot, 'credentials', identity + '.json');
  const absent = async () => {
    try { await access(file); return false; } catch (error) { return error?.code === 'ENOENT'; }
  };
  state.reset(true);
  let cancelled;
  try {
    const started = await run('start');
    const waiting = started.passed && await state.waitForAuthorization();
    cancelled = waiting ? await run('cancel') : { passed: false };
    cancelled.cancelledWithoutCredential = waiting && cancelled.passed && await absent();
  } finally { state.reset(false); }
  if (!cancelled.cancelledWithoutCredential) return { passed: false, cancelled };
  const started = await run('start');
  const connected = started.passed ? await run('connected') : { passed: false };
  let encrypted = false;
  try {
    const contents = await readFile(file, 'utf8');
    encrypted = !contents.includes('SYNTHETIC-OAUTH-ACCESS') && !contents.includes('SYNTHETIC-OAUTH-REFRESH')
      && JSON.parse(contents).identityHash === identity;
  } catch { encrypted = false; }
  let authorizationPageOpened = false;
  let callbackObserved = false;
  try {
    const authorization = new URL(state.authorizationUrl());
    const callback = new URL(state.callbackUrl());
    authorizationPageOpened = authorization.searchParams.get('client_id') === 'smoke-public-client'
      && authorization.searchParams.get('response_type') === 'code'
      && authorization.searchParams.get('code_challenge_method') === 'S256'
      && authorization.searchParams.get('scope') === 'read';
    callbackObserved = callback.searchParams.get('code') === 'synthetic-oauth-code'
      && callback.searchParams.has('state') && callback.searchParams.get('iss') === 'https://issuer.example.test/';
  } catch { /* Invalid callback or authorization URL fails the gate. */ }
  return { passed: connected.passed && encrypted && authorizationPageOpened && callbackObserved,
    cancelled, connected, encrypted, authorizationPageOpened, callbackObserved };
}

export async function inspectMcpOAuthDisconnect(window, userDataRoot, messages) {
  const result = await window.webContents.executeJavaScript(
    `(${inspectMcpOAuthControls.toString()})("disconnect", ${JSON.stringify(messages)})`, true);
  const identity = createHash('sha256').update('oauth\nsmoke_http\nhttps://mcp.example.test/mcp\nsmoke-public-client').digest('hex');
  let deleted = false;
  try { await access(path.join(userDataRoot, 'credentials', identity + '.json')); }
  catch (error) { deleted = error?.code === 'ENOENT'; }
  return { ...result, deleted, passed: result.passed && deleted };
}
