import { createReactOptionsRenderer } from './react-options-renderer.js';
import { connectDialogFocusReturn } from './dialog-focus-return.js';
import { createExternalDataPresentation } from './external-data-presentation.js';
import { connectSchemaArgumentEditor } from './schema-argument-editor.js';

export async function initializeOpenApiUi(document, bridge, translate = (value) => value, reactRuntime, settingsEditor) {
  const options = createReactOptionsRenderer(reactRuntime);
  const externalData = createExternalDataPresentation(translate);
  const form = document.querySelector('#openapi-settings-form');
  const settingsInput = document.querySelector('#openapi-settings-json');
  const settingsStatus = document.querySelector('#openapi-settings-status');
  const serverSelect = document.querySelector('#openapi-server-select');
  const schemeInput = document.querySelector('#openapi-credential-scheme');
  const secretInput = document.querySelector('#openapi-credential-secret');
  const credentialSave = document.querySelector('#openapi-credential-save');
  const credentialDelete = document.querySelector('#openapi-credential-delete');
  const credentialStatus = document.querySelector('#openapi-credential-status');
  const deleteDialog = document.querySelector('#openapi-credential-delete-dialog');
  const deleteStatus = document.querySelector('#openapi-credential-delete-status');
  const deleteCancel = document.querySelector('#openapi-credential-delete-cancel');
  const deleteConfirm = document.querySelector('#openapi-credential-delete-confirm');
  connectDialogFocusReturn(deleteDialog, () => credentialDelete.disabled ? schemeInput : credentialDelete);
  const discoverButton = document.querySelector('#openapi-discover');
  const operationSelect = document.querySelector('#openapi-operation-select');
  const schemaDisplay = document.querySelector('#openapi-operation-schema');
  const runForm = document.querySelector('#openapi-run-form');
  const argumentsInput = document.querySelector('#openapi-operation-arguments');
  const argumentsEditor = connectSchemaArgumentEditor({ input: argumentsInput, translate });
  const runButton = document.querySelector('#openapi-run');
  const operationStatus = document.querySelector('#openapi-operation-status');
  const resultDisplay = document.querySelector('#openapi-operation-result');
  const resultInsert = document.querySelector('#openapi-result-insert');
  const composer = document.querySelector('#conversation-request');
  let servers = [];
  let operations = [];
  let resultText = '';
  let credentialRevision = 0;
  let credentialStored = false;
  let credentialBusy = false;

  function selectedServer() { return servers.find((server) => server.id === serverSelect.value); }
  function selectedOperation() { return operations.find((operation) => operation.operationId === operationSelect.value); }

  async function refreshCredentialStatus() {
    const revision = ++credentialRevision;
    const server = selectedServer();
    const scheme = schemeInput.value.trim();
    credentialStored = false;
    updateCredentialControls();
    if (!server || !scheme) { credentialStatus.textContent = ''; return; }
    credentialStatus.textContent = translate('資格情報の保存状態を確認しています。');
    try {
      const state = await bridge.openApi.getCredentialStatus(server.id, scheme);
      if (revision !== credentialRevision || serverSelect.value !== server.id || schemeInput.value.trim() !== scheme) return;
      credentialStored = state.stored === true;
      updateCredentialControls();
      credentialStatus.textContent = translate(state.stored ? '資格情報はOS保護の暗号化形式で保存済みです。' : '資格情報は未登録です。');
    } catch {
      if (revision === credentialRevision && serverSelect.value === server.id && schemeInput.value.trim() === scheme) {
        credentialStatus.textContent = translate('資格情報の状態を確認できませんでした。');
      }
    }
  }

  function updateCredentialControls() {
    const ready = !!selectedServer() && !!schemeInput.value.trim();
    credentialSave.disabled = !ready || !secretInput.value || credentialBusy;
    credentialDelete.disabled = !ready || !credentialStored || credentialBusy;
  }

  function renderServers(preferred = serverSelect.value) {
    settingsInput.value = JSON.stringify(servers, null, 2);
    settingsEditor?.load();
    options.update(serverSelect, servers.map((server) => ({ value: server.id,
      label: `${server.name}${server.enabled ? '' : translate('（無効）')}`, disabled: !server.enabled })));
    if (servers.some((server) => server.id === preferred && server.enabled)) serverSelect.value = preferred;
    discoverButton.disabled = !selectedServer();
    operations = []; options.update(operationSelect, []); operationSelect.disabled = true; runButton.disabled = true;
    schemaDisplay.textContent = ''; resultDisplay.textContent = ''; resultInsert.disabled = true; resultText = '';
    void refreshCredentialStatus();
  }

  try { servers = await bridge.openApi.listServers(); renderServers(); }
  catch {
    settingsStatus.textContent = translate('OpenAPI設定を読み込めませんでした。');
    updateCredentialControls();
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    try { servers = await bridge.openApi.updateServers(settingsEditor ? settingsEditor.read() : JSON.parse(settingsInput.value)); renderServers(); settingsStatus.textContent = translate('OpenAPI設定を保存しました。'); }
    catch { settingsStatus.textContent = translate('OpenAPI設定を保存できませんでした。JSON配列とHTTPS/loopback URLを確認してください。'); }
  });
  serverSelect.addEventListener('change', () => renderServers(serverSelect.value));
  schemeInput.addEventListener('change', refreshCredentialStatus);
  schemeInput.addEventListener('input', refreshCredentialStatus);
  secretInput.addEventListener('input', updateCredentialControls);
  credentialSave.addEventListener('click', async () => {
    const server = selectedServer(); const scheme = schemeInput.value.trim(); const secret = secretInput.value;
    if (!server || !scheme || !secret || credentialBusy) return;
    credentialBusy = true;
    updateCredentialControls();
    try {
      await bridge.openApi.setCredential(server.id, scheme, secret);
      credentialStatus.textContent = translate('資格情報を暗号化して保存しました。');
      await refreshCredentialStatus();
    } catch { credentialStatus.textContent = translate('資格情報を保存できませんでした。scheme名、secret、OS暗号化機能を確認してください。'); }
    finally { secretInput.value = ''; credentialBusy = false; updateCredentialControls(); }
  });
  credentialDelete.addEventListener('click', () => {
    if (credentialDelete.disabled || deleteDialog.open) return;
    deleteStatus.textContent = '';
    deleteDialog.showModal();
    deleteCancel.focus();
  });
  deleteCancel.addEventListener('click', () => deleteDialog.close());
  deleteDialog.addEventListener('cancel', (event) => {
    if (deleteConfirm.disabled) event.preventDefault();
  });
  deleteConfirm.addEventListener('click', async () => {
    const server = selectedServer(); const scheme = schemeInput.value.trim();
    let deleted = false;
    deleteStatus.textContent = translate('資格情報を削除しています。');
    if (!server || !scheme || credentialBusy) return;
    credentialBusy = true;
    deleteConfirm.disabled = true; deleteCancel.disabled = true;
    try {
      await bridge.openApi.deleteCredential(server.id, scheme); deleteDialog.close();
      credentialStatus.textContent = translate('保存済み資格情報を削除しました。');
      deleted = true;
    } catch { deleteStatus.textContent = translate('資格情報を削除できませんでした。'); }
    finally {
      credentialBusy = false; deleteConfirm.disabled = false; deleteCancel.disabled = false;
      await refreshCredentialStatus();
      if (deleted) schemeInput.focus();
    }
  });
  discoverButton.addEventListener('click', async () => {
    const server = selectedServer(); if (!server) return;
    discoverButton.disabled = true; operationStatus.textContent = translate('OpenAPI仕様を取得しています。');
    try {
      const result = await bridge.openApi.discover(server.id); operations = result.operations;
      options.update(operationSelect, operations.map((operation) => ({ value: operation.operationId,
        label: `${operation.method} ${operation.path} — ${operation.title}` })));
      operationSelect.disabled = operations.length === 0; runButton.disabled = operations.length === 0;
      operationStatus.textContent = operations.length ? translate('{count} 件の操作を読み込みました。').replace('{count}', String(operations.length)) : translate('利用可能な操作がありません。');
      renderOperation();
    } catch { operationStatus.textContent = translate('OpenAPI仕様を取得または検証できませんでした。'); }
    finally { discoverButton.disabled = !selectedServer(); }
  });
  function renderOperation() {
    const operation = selectedOperation();
    argumentsEditor.load(operation?.inputSchema);
    schemaDisplay.textContent = operation ? JSON.stringify(operation.inputSchema, null, 2) : '';
    runButton.disabled = !operation;
  }
  operationSelect.addEventListener('change', renderOperation);
  runForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const server = selectedServer(); const operation = selectedOperation();
    if (!server || !operation) return;
    runButton.disabled = true; operationStatus.textContent = translate('要求確認後にHTTP要求を送信します。');
    try {
      const result = await bridge.openApi.run(server.id, operation.operationId, argumentsEditor.read());
      if (result.status === 'cancelled') { operationStatus.textContent = translate('要求は送信されませんでした。'); return; }
      resultText = `HTTP ${result.statusCode} ${result.contentType}${result.isError ? '（エラー応答）' : ''}\n${result.body}`;
      resultDisplay.textContent = resultText; resultInsert.disabled = false;
      operationStatus.textContent = translate('未検証の応答を表示しました。内容を確認してから入力欄へ追加できます。');
    } catch { operationStatus.textContent = translate('要求を実行できませんでした。入力値、資格情報、接続先を確認してください。'); }
    finally { runButton.disabled = !selectedOperation(); }
  });
  resultInsert.addEventListener('click', () => {
    if (!resultText || !composer || composer.disabled) return;
    const server = selectedServer(); const operation = selectedOperation();
    composer.value = `${composer.value}${composer.value ? '\n\n' : ''}${externalData.openApi({ server: server.name,
      operation: operation.operationId, text: resultText })}`;
    composer.dispatchEvent(new Event('input', { bubbles: true })); composer.focus();
    operationStatus.textContent = translate('未検証のOpenAPI応答を入力欄へ追加しました。');
  });
  return () => options.disposeAll();
}
