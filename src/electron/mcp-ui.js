import { createLocalizedTemplateTag } from './ui-localization.js';
import { createExternalDataPresentation } from './external-data-presentation.js';
import { connectDialogFocusReturn } from './dialog-focus-return.js';
import { createReactOptionsRenderer } from './react-options-renderer.js';
import { createReactList } from './react-list.js';
import { connectSchemaArgumentEditor } from './schema-argument-editor.js';

export function initializeMcpSettingsUi(document, bridge, translate = (value) => value, reactRuntime, settingsEditor) {
  const options = createReactOptionsRenderer(reactRuntime);
  const formatUi = createLocalizedTemplateTag(translate);
  const externalData = createExternalDataPresentation(translate);
  const form = document.querySelector('#mcp-settings-form');
  const json = document.querySelector('#mcp-settings-json');
  const save = document.querySelector('#mcp-settings-save');
  const status = document.querySelector('#mcp-settings-status');
  const select = document.querySelector('#mcp-server-select');
  const bearerToken = document.querySelector('#mcp-bearer-token');
  const bearerSave = document.querySelector('#mcp-bearer-save');
  const bearerDelete = document.querySelector('#mcp-bearer-delete');
  const bearerStatus = document.querySelector('#mcp-bearer-status');
  const oauthClientId = document.querySelector('#mcp-oauth-client-id');
  const oauthScopes = document.querySelector('#mcp-oauth-scopes');
  const oauthConnect = document.querySelector('#mcp-oauth-connect');
  const oauthCancel = document.querySelector('#mcp-oauth-cancel');
  const oauthStatus = document.querySelector('#mcp-oauth-status');
  const oauthDisconnect = document.querySelector('#mcp-oauth-disconnect');
  const oauthDisconnectDialog = document.querySelector('#mcp-oauth-disconnect-dialog');
  connectDialogFocusReturn(oauthDisconnectDialog, () => oauthConnected ? oauthDisconnect : select);
  const oauthDisconnectStatus = document.querySelector('#mcp-oauth-disconnect-status');
  const oauthDisconnectCancel = document.querySelector('#mcp-oauth-disconnect-cancel');
  const oauthDisconnectConfirm = document.querySelector('#mcp-oauth-disconnect-confirm');
  const discover = document.querySelector('#mcp-tools-discover');
  const result = document.querySelector('#mcp-tools-result');
  const callForm = document.querySelector('#mcp-tool-call-form');
  const toolSelect = document.querySelector('#mcp-tool-select');
  const argumentsInput = document.querySelector('#mcp-tool-arguments');
  const toolReview = document.querySelector('#mcp-tool-review');
  const callStatus = document.querySelector('#mcp-tool-call-status');
  const callResult = document.querySelector('#mcp-tool-call-result');
  const confirmation = document.querySelector('#mcp-tool-confirmation-dialog');
  const confirmationSummary = document.querySelector('#mcp-tool-confirmation-summary');
  const confirmationArguments = document.querySelector('#mcp-tool-confirmation-arguments');
  const confirmationCancel = document.querySelector('#mcp-tool-confirmation-cancel');
  const confirmationAccept = document.querySelector('#mcp-tool-confirmation-accept');
  const resourceOpen = document.querySelector('#mcp-resources-open');
  const resourceDialog = document.querySelector('#mcp-resource-dialog');
  connectDialogFocusReturn(resourceDialog, () => resourceOpen);
  const resourceSelect = document.querySelector('#mcp-resource-select');
  const resourceFields = document.querySelector('#mcp-resource-template-fields');
  const resourceUri = document.querySelector('#mcp-resource-uri');
  const resourceDiscover = document.querySelector('#mcp-resource-discover');
  const resourceRead = document.querySelector('#mcp-resource-read');
  const resourcePreview = document.querySelector('#mcp-resource-preview');
  const resourceStatus = document.querySelector('#mcp-resource-status');
  const resourceCancel = document.querySelector('#mcp-resource-cancel');
  const resourceInsert = document.querySelector('#mcp-resource-insert');
  const promptOpen = document.querySelector('#mcp-prompts-open');
  const promptDialog = document.querySelector('#mcp-prompt-dialog');
  connectDialogFocusReturn(promptDialog, () => promptOpen);
  const promptSelect = document.querySelector('#mcp-prompt-select');
  const promptSchema = document.querySelector('#mcp-prompt-schema');
  const promptArguments = document.querySelector('#mcp-prompt-arguments');
  const toolArgumentsEditor = connectSchemaArgumentEditor({ input: argumentsInput, translate });
  const promptArgumentsEditor = connectSchemaArgumentEditor({ input: promptArguments, translate });
  const promptDiscover = document.querySelector('#mcp-prompt-discover');
  const promptGet = document.querySelector('#mcp-prompt-get');
  const promptPreview = document.querySelector('#mcp-prompt-preview');
  const promptStatus = document.querySelector('#mcp-prompt-status');
  const promptClose = document.querySelector('#mcp-prompt-close');
  const promptInsert = document.querySelector('#mcp-prompt-insert');
  const composer = document.querySelector('#conversation-request');
  let servers = [];
  let advertisedTools = [];
  let advertisedToolsServerId = '';
  let toolDiscoveryRevision = 0;
  let pendingCall = null;
  let resourceEntries = [];
  let resourceOperationId = null;
  let resourceOperationServerId = '';
  let selectedResource = null;
  let discoveredServerId = '';
  let promptEntries = [];
  let promptServerId = '';
  let promptOperationId = null;
  let promptOperationServerId = '';
  let selectedPrompt = null;
  let oauthOperationId = null;
  let oauthCancelRequested = false;
  let oauthConnected = false;
  let credentialStatusRevision = 0;
  let credentialOperationRevision = 0;
  let oauthStatusRevision = 0;

  function renderServers() {
    const selectedServerId = select.value;
    options.update(select, servers.map((server) => ({ value: server.id,
      label: `${server.name}${server.enabled ? '' : translate('（無効）')}`,
      disabled: !server.enabled || !['stdio', 'streamable-http'].includes(server.transport) })));
    if (servers.some((server) => server.id === selectedServerId && server.enabled
        && ['stdio', 'streamable-http'].includes(server.transport))) select.value = selectedServerId;
    discover.disabled = !servers.some((server) => server.id === select.value && server.enabled
      && ['stdio', 'streamable-http'].includes(server.transport));
    refreshCredentialStatus();
    refreshOAuthStatus();
  }

  async function refreshCredentialStatus() {
    const refreshRevision = ++credentialStatusRevision;
    const server = servers.find((candidate) => candidate.id === select.value);
    const supported = server?.transport === 'streamable-http';
    bearerToken.disabled = !supported || oauthConnected;
    bearerSave.disabled = !supported || oauthConnected;
    bearerDelete.disabled = !supported;
    bearerStatus.textContent = supported ? translate('保存済み状態を確認しています。') : translate('Bearer認証はStreamable HTTPサーバーで利用できます。');
    if (!supported) return;
    try {
      const state = await bridge.mcpServers.getCredentialStatus(server.id);
      if (refreshRevision !== credentialStatusRevision || select.value !== server.id) return;
      bearerDelete.disabled = !state.stored;
      bearerToken.disabled = !supported || oauthConnected;
      bearerSave.disabled = !supported || oauthConnected;
      bearerStatus.textContent = state.stored ? translate('Bearer tokenはOS保護の暗号化形式で保存済みです。') : translate('Bearer tokenは未登録です。');
    } catch {
      if (refreshRevision !== credentialStatusRevision || select.value !== server.id) return;
      bearerStatus.textContent = translate('Bearer tokenの保存状態を確認できませんでした。OSの暗号化機能を確認してください。');
    }
  }

  async function refreshOAuthStatus() {
    const refreshRevision = ++oauthStatusRevision;
    const server = servers.find((candidate) => candidate.id === select.value);
    const supported = server?.transport === 'streamable-http';
    oauthClientId.disabled = !supported || Boolean(oauthOperationId);
    oauthScopes.disabled = !supported || Boolean(oauthOperationId);
    oauthConnect.disabled = !supported || Boolean(oauthOperationId) || oauthConnected;
    oauthCancel.disabled = !oauthOperationId;
    oauthDisconnect.disabled = !oauthConnected || Boolean(oauthOperationId);
    oauthStatus.textContent = supported ? translate('OAuth接続状態を確認しています。') : translate('OAuthはStreamable HTTPサーバーで利用できます。');
    if (!supported) { oauthConnected = false; return; }
    if (server.oauth_client_id) oauthClientId.value = server.oauth_client_id;
    try {
      const state = await bridge.mcpServers.getOAuthStatus(server.id);
      if (refreshRevision !== oauthStatusRevision || select.value !== server.id) return;
      oauthConnected = state.connected === true;
      oauthStatus.textContent = oauthConnected ? translate('OAuth接続済みです。tokenは暗号化して保存されます。') : translate('OAuth未接続です。');
      oauthConnect.disabled = !supported || Boolean(oauthOperationId) || oauthConnected;
      oauthDisconnect.disabled = !oauthConnected || Boolean(oauthOperationId);
      bearerToken.disabled = !supported || oauthConnected;
      bearerSave.disabled = !supported || oauthConnected;
      if (oauthConnected) bearerStatus.textContent = translate('OAuth接続中はBearer認証情報を使用しません。');
    } catch {
      if (refreshRevision !== oauthStatusRevision || select.value !== server.id) return;
      oauthConnected = false;
      oauthStatus.textContent = translate('OAuth接続状態を確認できませんでした。');
    }
  }

  select.addEventListener('change', () => {
    credentialOperationRevision += 1;
    bearerToken.value = '';
    void refreshCredentialStatus();
    void refreshOAuthStatus();
    toolDiscoveryRevision += 1;
    advertisedTools = [];
    advertisedToolsServerId = '';
    options.update(toolSelect, []);
    toolArgumentsEditor.load(null);
    toolSelect.disabled = true;
    toolReview.disabled = true;
    result.textContent = translate('');
    callResult.textContent = translate('');
    callStatus.textContent = translate('');
    discover.disabled = !servers.some((server) => server.id === select.value && server.enabled
      && ['stdio', 'streamable-http'].includes(server.transport));
    status.textContent = translate('最新のtools/listを取得してから実行してください。');
  });
  bearerSave.addEventListener('click', async () => {
    const serverId = select.value;
    const token = bearerToken.value;
    const revision = ++credentialOperationRevision;
    credentialStatusRevision += 1;
    const isCurrent = () => revision === credentialOperationRevision && select.value === serverId;
    bearerToken.value = '';
    bearerSave.disabled = true;
    try {
      await bridge.mcpServers.setCredential(serverId, token);
      if (!isCurrent()) return;
      bearerStatus.textContent = translate('Bearer tokenを暗号化して保存しました。');
      await refreshCredentialStatus();
    } catch {
      if (isCurrent()) bearerStatus.textContent = translate('Bearer tokenを保存できませんでした。入力値とOSの暗号化機能を確認してください。');
    } finally {
      if (isCurrent()) bearerSave.disabled = oauthConnected;
    }
  });
  bearerDelete.addEventListener('click', async () => {
    const serverId = select.value;
    const revision = ++credentialOperationRevision;
    credentialStatusRevision += 1;
    const isCurrent = () => revision === credentialOperationRevision && select.value === serverId;
    bearerDelete.disabled = true;
    try {
      await bridge.mcpServers.deleteCredential(serverId);
      if (isCurrent()) bearerStatus.textContent = translate('保存済みBearer tokenを削除しました。');
    } catch {
      if (isCurrent()) bearerStatus.textContent = translate('保存済みBearer tokenを削除できませんでした。');
    } finally { if (isCurrent()) await refreshCredentialStatus(); }
  });

  oauthConnect.addEventListener('click', async () => {
    const serverId = select.value;
    const clientId = oauthClientId.value.trim();
    const scopes = oauthScopes.value.trim() ? oauthScopes.value.trim().split(/\s+/u) : [];
    oauthCancelRequested = false;
    oauthConnect.disabled = true;
    oauthClientId.disabled = true;
    oauthScopes.disabled = true;
    oauthStatus.textContent = translate('OAuth metadataを確認して認証ページを開いています。');
    let finalOAuthStatus;
    try {
      const operation = await bridge.mcpServers.beginOAuth(serverId, clientId, scopes);
      oauthOperationId = operation.operationId;
      oauthCancel.disabled = false;
      oauthStatus.textContent = translate('ブラウザーで認証し、完了するまでこの画面を開いたままにしてください。');
      const connected = await bridge.mcpServers.completeOAuth(oauthOperationId);
      oauthOperationId = null;
      servers = await bridge.mcpServers.list();
      json.value = JSON.stringify(servers, null, 2);
      settingsEditor?.load();
      renderServers();
      oauthStatus.textContent = translate('OAuth接続済みです。認可scope: {scopes}')
        .replace('{scopes}', (connected.grantedScopes ?? []).join(' ') || translate('なし'));
    } catch {
      oauthOperationId = null;
      finalOAuthStatus = oauthCancelRequested ? translate('OAuth認証をキャンセルしました。資格情報は保存されていません。')
        : translate('OAuth認証に失敗しました。認可情報、接続先、OSの暗号化機能を確認してください。');
      oauthStatus.textContent = finalOAuthStatus;
    } finally {
      oauthCancel.disabled = true;
      await refreshOAuthStatus();
      if (finalOAuthStatus) oauthStatus.textContent = finalOAuthStatus;
      oauthClientId.disabled = false;
      oauthScopes.disabled = false;
      oauthConnect.disabled = false;
    }
  });

  oauthCancel.addEventListener('click', async () => {
    const operationId = oauthOperationId;
    if (!operationId) return;
    oauthCancel.disabled = true;
    oauthCancelRequested = true;
    try { await bridge.mcpServers.cancelOAuth(operationId); }
    catch { oauthStatus.textContent = translate('OAuth認証のキャンセル要求に失敗しました。'); }
  });

  oauthDisconnect.addEventListener('click', () => {
    if (!oauthConnected || oauthOperationId || oauthDisconnectDialog.open) return;
    oauthDisconnectStatus.textContent = '';
    oauthDisconnectDialog.showModal();
  });
  oauthDisconnectCancel.addEventListener('click', () => oauthDisconnectDialog.close());
  oauthDisconnectDialog.addEventListener('cancel', (event) => {
    if (oauthDisconnectConfirm.disabled) event.preventDefault();
  });
  oauthDisconnectConfirm.addEventListener('click', async () => {
    const serverId = select.value;
    let disconnectMessage;
    let disconnected = false;
    oauthDisconnectConfirm.disabled = true;
    oauthDisconnectCancel.disabled = true;
    oauthDisconnectStatus.textContent = translate('OAuth接続を解除しています。');
    oauthStatus.textContent = translate('認可サーバーへrefresh tokenとaccess tokenの失効を要求しています。');
    try {
      await bridge.mcpServers.disconnectOAuth(serverId);
      servers = await bridge.mcpServers.list();
      json.value = JSON.stringify(servers, null, 2);
      settingsEditor?.load();
      oauthConnected = false;
      oauthDisconnectDialog.close();
      renderServers();
      disconnectMessage = translate('OAuth接続を解除し、remote tokenと暗号化資格情報を削除しました。');
      disconnected = true;
    } catch {
      disconnectMessage = translate('OAuth接続を解除できませんでした。tokenとclient ID設定は保持されています。');
      oauthDisconnectStatus.textContent = disconnectMessage;
    } finally {
      oauthDisconnectConfirm.disabled = false;
      oauthDisconnectCancel.disabled = false;
      await refreshOAuthStatus();
      if (disconnectMessage) oauthStatus.textContent = disconnectMessage;
      if (disconnected) select.focus();
    }
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!form.reportValidity()) return;
    save.disabled = true;
    try {
      const candidate = settingsEditor ? settingsEditor.read() : JSON.parse(json.value);
      servers = await bridge.mcpServers.update(candidate);
      json.value = JSON.stringify(servers, null, 2);
      settingsEditor?.load();
      renderServers();
      status.textContent = translate('MCP設定を保存しました。');
    } catch {
      status.textContent = translate('MCP設定を保存できませんでした。JSON配列、stdioコマンド許可ID、接続先を確認してください。');
    } finally {
      save.disabled = false;
    }
  });

  discover.addEventListener('click', async () => {
    const refreshRevision = ++toolDiscoveryRevision;
    const serverId = select.value;
    discover.disabled = true;
    options.update(toolSelect, []);
    toolSelect.disabled = true;
    toolReview.disabled = true;
    advertisedTools = [];
    advertisedToolsServerId = '';
    status.textContent = translate('tools/listを取得しています。');
    try {
      const tools = await bridge.mcpServers.discoverTools(serverId);
      if (refreshRevision !== toolDiscoveryRevision || select.value !== serverId) return;
      advertisedTools = tools;
      advertisedToolsServerId = serverId;
      result.textContent = JSON.stringify(tools, null, 2);
      options.update(toolSelect, tools.map((tool) => ({ value: tool.name, label: `${tool.title} (${tool.name})` })));
      toolSelect.disabled = tools.length === 0;
      toolArgumentsEditor.load(tools[0]?.inputSchema);
      toolReview.disabled = tools.length === 0;
      status.textContent = translate('{count}件のMCPツールを取得しました。').replace('{count}', String(tools.length));
    } catch {
      if (refreshRevision !== toolDiscoveryRevision || select.value !== serverId) return;
      result.textContent = translate('');
      status.textContent = translate('MCPツール一覧を取得できませんでした。サーバー設定、許可規則、ログを確認してください。');
    } finally {
      if (refreshRevision === toolDiscoveryRevision) renderServers();
    }
  });

  toolSelect.addEventListener('change', () => {
    toolArgumentsEditor.load(advertisedTools.find(tool => tool.name === toolSelect.value)?.inputSchema);
  });

  function cancelPendingCall() {
    if (!pendingCall) return;
    const { operationId } = pendingCall;
    pendingCall = null;
    void bridge.mcpServers.cancelToolCall(operationId).catch(() => {});
    callStatus.textContent = translate('MCPツールの実行をキャンセルしました。');
  }

  callForm.addEventListener('submit', (event) => {
    event.preventDefault();
    if (!callForm.reportValidity()) return;
    const tool = advertisedTools.find((candidate) => candidate.name === toolSelect.value);
    if (!tool || advertisedToolsServerId !== select.value) {
      callStatus.textContent = translate('最新のtools/listを取得してから実行してください。');
      return;
    }
    let args;
    try {
      args = toolArgumentsEditor.read();
      if (!args || typeof args !== 'object' || Array.isArray(args)) throw new TypeError();
    } catch {
      callStatus.textContent = translate('引数はJSONオブジェクトで入力してください。');
      return;
    }
    const server = servers.find((candidate) => candidate.id === select.value);
    confirmationSummary.textContent = formatUi`サーバー: ${server?.name ?? select.value}\nツール: ${tool.title} (${tool.name})\n${tool.description}`;
    confirmationArguments.textContent = JSON.stringify(args, null, 2);
    pendingCall = { serverId: select.value, toolName: tool.name, args };
    confirmation.showModal();
    confirmationCancel.focus();
    callStatus.textContent = translate('サーバー、ツール、引数を確認してください。');
  });

  function cancelResourceOperation() {
    const operationId = resourceOperationId;
    resourceOperationId = null;
    resourceOperationServerId = '';
    if (operationId) void bridge.mcpServers.cancelToolCall(operationId).catch(() => {});
  }
  function clearResourceResult() {
    resourcePreview.value = '';
    resourceInsert.disabled = true;
    selectedResource = null;
  }
  function selectedResourceDescriptor() {
    const item = resourceEntries[Number(resourceSelect.value)];
    if (!item) return null;
    if (!item.template) return item.value;
    const values = {};
    for (const field of resourceFields.querySelectorAll('input[data-template-variable]')) values[field.dataset.templateVariable] = field.value;
    if (Object.keys(values).length !== item.value.variables.length) return null;
    let uri = item.value.uriTemplate;
    for (const name of item.value.variables) {
      const value = values[name];
      if (!value?.trim() || value.length > 512 || /[\/\\\x00-\x1f\x7f]/u.test(value)) return null;
      uri = uri.replace(`{${name}}`, encodeURIComponent(value));
    }
    if (/[{}]/u.test(uri) || uri.length > 2048) return null;
    return { ...item.value, uri };
  }
  let resourceFieldsView;
  function renderResourceSelection() {
    const item = resourceEntries[Number(resourceSelect.value)];
    if (!resourceFieldsView) resourceFieldsView = createReactList(resourceFields, reactRuntime);
    resourceFieldsView.updateElements([reactRuntime.createElement(reactRuntime.McpResourceFields, {
      names: item?.template ? item.value.variables : [], onInput: updateResourceSelection,
    })]);
    updateResourceSelection();
  }
  function updateResourceSelection() {
    const descriptor = selectedResourceDescriptor();
    resourceUri.textContent = descriptor ? formatUi`読み込み先URI: ${descriptor.uri}` : '';
    resourceRead.disabled = !descriptor || Boolean(resourceOperationId);
  }
  resourceOpen.addEventListener('click', () => {
    cancelResourceOperation();
    resourceEntries = [];
    discoveredServerId = '';
    options.update(resourceSelect, []);
    resourceSelect.disabled = true;
    resourceDiscover.disabled = false;
    resourceRead.disabled = true;
    resourceFieldsView?.updateElements([]);
    resourceUri.textContent = translate('');
    resourceStatus.textContent = translate('');
    clearResourceResult();
    resourceDialog.showModal();
    resourceCancel.focus();
  });
  resourceDiscover.addEventListener('click', async () => {
    cancelResourceOperation();
    clearResourceResult();
    resourceEntries = [];
    options.update(resourceSelect, []);
    resourceFieldsView?.updateElements([]);
    resourceSelect.disabled = true;
    resourceDiscover.disabled = true;
    resourceRead.disabled = true;
    const operationId = crypto.randomUUID();
    resourceOperationId = operationId;
    const serverId = select.value;
    resourceOperationServerId = serverId;
    resourceStatus.textContent = translate('MCP resourcesを取得しています。');
    try {
      const catalog = await bridge.mcpServers.discoverResources(operationId, serverId);
      if (resourceOperationId !== operationId || !resourceDialog.open || select.value !== serverId) return;
      discoveredServerId = serverId;
      resourceEntries = [
        ...catalog.resources.map((value) => ({ template: false, value })),
        ...catalog.templates.map((value) => ({ template: true, value })),
      ];
      options.update(resourceSelect, resourceEntries.map((item, index) => ({ value: String(index),
        label: item.template ? `${item.value.title}（template）` : item.value.title })));
      resourceSelect.disabled = resourceEntries.length === 0;
      resourceStatus.textContent = translate('{count}件のresourceを取得しました。').replace('{count}', String(resourceEntries.length));
      renderResourceSelection();
    } catch {
      if (resourceOperationId === operationId && select.value === serverId) {
        resourceStatus.textContent = translate('MCP resourcesを取得できませんでした。サーバー設定を確認してください。');
      }
    } finally {
      if (resourceOperationId === operationId) {
        resourceOperationId = null;
        resourceOperationServerId = '';
        if (select.value === serverId) {
          resourceDiscover.disabled = false;
          resourceRead.disabled = !selectedResourceDescriptor();
        }
      }
    }
  });
  resourceSelect.addEventListener('change', () => { clearResourceResult(); renderResourceSelection(); });
  resourceRead.addEventListener('click', async () => {
    const resource = selectedResourceDescriptor();
    if (!resource || discoveredServerId !== select.value) {
      resourceStatus.textContent = translate('resource一覧を取得し直してください。');
      clearResourceResult();
      return;
    }
    clearResourceResult();
    const operationId = crypto.randomUUID();
    resourceOperationId = operationId;
    resourceRead.disabled = true;
    resourceDiscover.disabled = true;
    resourceStatus.textContent = translate('resourceを読み込んでいます。');
    try {
      const result = await bridge.mcpServers.readResource(operationId, discoveredServerId, resource);
      if (resourceOperationId !== operationId || !resourceDialog.open) return;
      selectedResource = { ...resource, server: servers.find((server) => server.id === discoveredServerId) };
      resourcePreview.value = externalData.resource({ server: selectedResource.server?.name ?? discoveredServerId,
        title: resource.title ?? resource.name, uri: result.uri, text: result.text });
      resourceInsert.disabled = false;
      resourceStatus.textContent = translate('resourceを読み込みました。本文を確認してください。');
    } catch {
      if (resourceOperationId === operationId) resourceStatus.textContent = translate('resourceを読み込めませんでした。resource一覧を更新してください。');
    } finally {
      if (resourceOperationId === operationId) resourceOperationId = null;
      resourceDiscover.disabled = false;
      resourceRead.disabled = !selectedResourceDescriptor();
    }
  });
  function closeResourceDialog() {
    cancelResourceOperation();
    resourceDialog.close();
    clearResourceResult();
    resourceStatus.textContent = translate('resource閲覧を終了しました。');
  }
  resourceCancel.addEventListener('click', closeResourceDialog);
  resourceDialog.addEventListener('cancel', cancelResourceOperation);
  resourceDialog.addEventListener('close', () => {
    if (resourceDialog.open) return;
    cancelResourceOperation(); clearResourceResult();
  });
  resourceInsert.addEventListener('click', () => {
    if (!selectedResource || !composer || composer.disabled) return;
    composer.value = `${composer.value}${composer.value ? '\n\n' : ''}${resourcePreview.value}`;
    composer.dispatchEvent(new Event('input', { bubbles: true }));
    closeResourceDialog();
    composer.focus();
  });
  select.addEventListener('change', () => {
    if (resourceDialog.open && ((resourceOperationServerId && resourceOperationServerId !== select.value)
        || (discoveredServerId && discoveredServerId !== select.value))) {
      cancelResourceOperation();
      discoveredServerId = '';
      resourceEntries = [];
      options.update(resourceSelect, []);
      resourceSelect.disabled = true;
      resourceFieldsView?.updateElements([]);
      resourceUri.textContent = translate('');
      resourceStatus.textContent = translate('サーバーが変わったため、一覧を取得し直してください。');
      resourceDiscover.disabled = false;
      resourceRead.disabled = true;
      clearResourceResult();
    }
  });

  function cancelPromptOperation() {
    const operationId = promptOperationId; promptOperationId = null; promptOperationServerId = '';
    if (operationId) void bridge.mcpServers.cancelToolCall(operationId).catch(() => {});
  }
  function clearPromptResult() { selectedPrompt = null; promptPreview.value = ''; promptInsert.disabled = true; }
  function renderPromptSelection() {
    const prompt = promptEntries[Number(promptSelect.value)];
    promptArgumentsEditor.load(prompt?.inputSchema);
    promptSchema.textContent = prompt ? JSON.stringify(prompt.inputSchema, null, 2) : '';
    promptGet.disabled = !prompt || promptServerId !== select.value || Boolean(promptOperationId);
  }
  promptOpen.addEventListener('click', () => {
    cancelPromptOperation(); promptEntries = []; promptServerId = ''; options.update(promptSelect, []); promptSelect.disabled = true;
    promptDiscover.disabled = false;
    promptSchema.textContent = translate(''); promptArguments.value = '{}'; promptStatus.textContent = translate(''); clearPromptResult();
    promptDialog.showModal(); promptClose.focus();
  });
  promptDiscover.addEventListener('click', async () => {
    cancelPromptOperation(); clearPromptResult(); promptEntries = []; options.update(promptSelect, []); promptSelect.disabled = true;
    const operationId = crypto.randomUUID(); promptOperationId = operationId; const serverId = select.value;
    promptOperationServerId = serverId;
    promptDiscover.disabled = true; promptStatus.textContent = translate('MCP prompts/listを取得しています。');
    try {
      const entries = await bridge.mcpServers.discoverPrompts(operationId, serverId);
      if (promptOperationId !== operationId || !promptDialog.open || select.value !== serverId) return;
      promptEntries = entries; promptServerId = serverId;
      options.update(promptSelect, entries.map((entry, index) => ({ value: String(index), label: `${entry.title} (${entry.name})` })));
      promptSelect.disabled = entries.length === 0; promptStatus.textContent = translate('{count}件のpromptを取得しました。').replace('{count}', String(entries.length)); renderPromptSelection();
    } catch {
      if (promptOperationId === operationId && select.value === serverId) {
        promptStatus.textContent = translate('MCP prompt一覧を取得できませんでした。サーバー設定を確認してください。');
      }
    } finally {
      if (promptOperationId === operationId) {
        promptOperationId = null;
        promptOperationServerId = '';
        if (select.value === serverId) { promptDiscover.disabled = false; renderPromptSelection(); }
      }
    }
  });
  promptSelect.addEventListener('change', () => { clearPromptResult(); renderPromptSelection(); });
  promptGet.addEventListener('click', async () => {
    const prompt = promptEntries[Number(promptSelect.value)];
    if (!prompt || promptServerId !== select.value) { promptStatus.textContent = translate('prompt一覧を取得し直してください。'); return; }
    let args;
    try { args = promptArgumentsEditor.read(); if (!args || typeof args !== 'object' || Array.isArray(args)) throw new TypeError(); }
    catch { promptStatus.textContent = translate('引数はJSONオブジェクトで入力してください。'); return; }
    clearPromptResult(); const operationId = crypto.randomUUID(); promptOperationId = operationId;
    promptGet.disabled = true; promptDiscover.disabled = true; promptStatus.textContent = translate('MCP promptを取得しています。');
    try {
      const result = await bridge.mcpServers.getPrompt(operationId, promptServerId, prompt.name, args);
      if (promptOperationId !== operationId || !promptDialog.open) return;
      selectedPrompt = { prompt, server: servers.find((item) => item.id === promptServerId) };
      promptPreview.value = externalData.prompt({ server: selectedPrompt.server?.name ?? promptServerId,
        title: prompt.title, name: prompt.name, text: result.text });
      promptInsert.disabled = false; promptStatus.textContent = translate('promptを取得しました。内容を確認してください。');
    } catch { if (promptOperationId === operationId) promptStatus.textContent = translate('MCP promptを取得できませんでした。引数とサーバー設定を確認してください。'); }
    finally { if (promptOperationId === operationId) promptOperationId = null; promptDiscover.disabled = false; renderPromptSelection(); }
  });
  function closePromptDialog() { cancelPromptOperation(); promptDialog.close(); clearPromptResult(); }
  promptClose.addEventListener('click', closePromptDialog);
  promptDialog.addEventListener('cancel', cancelPromptOperation);
  promptDialog.addEventListener('close', () => {
    if (promptDialog.open) return;
    cancelPromptOperation(); clearPromptResult(); promptDiscover.disabled = false;
  });
  promptInsert.addEventListener('click', () => {
    if (!selectedPrompt || !composer || composer.disabled) return;
    composer.value = `${composer.value}${composer.value ? '\n\n' : ''}${promptPreview.value}`;
    composer.dispatchEvent(new Event('input', { bubbles: true })); closePromptDialog(); composer.focus();
  });
  select.addEventListener('change', () => {
    if (promptDialog.open && ((promptOperationServerId && promptOperationServerId !== select.value)
        || (promptServerId && promptServerId !== select.value))) {
      cancelPromptOperation(); promptServerId = ''; promptEntries = []; options.update(promptSelect, []); promptSelect.disabled = true;
      promptDiscover.disabled = false;
      promptSchema.textContent = translate(''); promptStatus.textContent = translate('サーバーが変わったため、一覧を取得し直してください。'); clearPromptResult();
    }
  });

  confirmationCancel.addEventListener('click', () => {
    if (pendingCall?.operationId) cancelPendingCall();
    else pendingCall = null;
    confirmation.close();
  });
  confirmation.addEventListener('cancel', () => {
    if (pendingCall?.operationId) cancelPendingCall();
    else pendingCall = null;
  });
  confirmationAccept.addEventListener('click', async () => {
    if (!pendingCall || pendingCall.operationId) return;
    const operationId = crypto.randomUUID();
    pendingCall.operationId = operationId;
    confirmationAccept.disabled = true;
    confirmationCancel.textContent = translate('実行を中止');
    callResult.textContent = translate('');
    callStatus.textContent = translate('MCPツールを実行しています。');
    try {
      const response = await bridge.mcpServers.callTool(operationId, pendingCall.serverId,
        pendingCall.toolName, pendingCall.args);
      callResult.textContent = JSON.stringify(response, null, 2);
      callStatus.textContent = response.isError ? translate('MCPサーバーがツール実行エラーを返しました。結果は未検証データです。')
        : translate('MCPツールの結果を受け取りました。結果は未検証データです。');
    } catch {
      if (pendingCall?.operationId === operationId) callStatus.textContent = translate('MCPツールを実行できませんでした。サーバー設定とログを確認してください。');
    } finally {
      if (pendingCall?.operationId === operationId) pendingCall = null;
      confirmationAccept.disabled = false;
      confirmationCancel.textContent = translate('キャンセル');
      if (confirmation.open) confirmation.close();
    }
  });

  return bridge.mcpServers.list().then((loaded) => {
    servers = loaded;
    json.value = JSON.stringify(servers, null, 2);
    settingsEditor?.load();
    renderServers();
  }).catch(() => {
    status.textContent = translate('MCP設定を読み込めませんでした。');
    save.disabled = true;
    discover.disabled = true;
  }).then(() => () => {
    resourceFieldsView?.dispose();
    options.disposeAll();
  });
}
