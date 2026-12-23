import { resolveUiTranslationKeys } from './ui-localization.js';

export function createGuiSmokeExternalDataTemplates(locale, translations) {
  const keys = [
    ['【未検証の外部データ】', 'サーバー: {0}', 'resource: {1}', 'URI: {2}', '', '{3}'].join('\n'),
    ['【未検証の外部データ】', 'サーバー: {0}', 'prompt: {1} ({2})', '', '{3}'].join('\n'),
  ];
  const [resource, prompt] = locale === 'ja' ? keys : resolveUiTranslationKeys(translations, keys);
  return { resource, prompt };
}

export async function inspectMcpResourcePrompt(projectName, sessionId, trace = () => {}, waitForDom, externalDataTemplates) {
  const waitUntil = (predicate, deadline) => {
    const timeoutMs = deadline - Date.now();
    return timeoutMs > 0 ? waitForDom(predicate, { timeoutMs, events: ['toggle', 'focusin', 'input', 'change'] })
      : Promise.resolve(Boolean(predicate()));
  };
  const setValue = (selector, value) => {
    const control = document.querySelector(selector);
    if (!control || control.disabled || control.readOnly) throw new Error('Unavailable MCP control: ' + selector);
    control.value = String(value);
    control.dispatchEvent(new Event(control instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true }));
  };
  const resourceOpenButton = document.querySelector('#mcp-resources-open');
  const resourceDialog = document.querySelector('#mcp-resource-dialog');
  const resourceComposer = document.querySelector('#conversation-request');
  const resourceSelect = document.querySelector('#mcp-resource-select');
  const resourcePreview = document.querySelector('#mcp-resource-preview');
  const resourceDiscoverButton = document.querySelector('#mcp-resource-discover');
  const resourceReadButton = document.querySelector('#mcp-resource-read');
  const resourceInsertButton = document.querySelector('#mcp-resource-insert');
  const resourceCancelButton = document.querySelector('#mcp-resource-cancel');
  const resourceStatus = document.querySelector('#mcp-resource-status');
  const resourceServerSelect = document.querySelector('#mcp-server-select');
  const mcpSettingsPanel = document.querySelector('#settings-panel');
  const mcpSettingsToggle = document.querySelector('#settings-view-toggle');
  if (mcpSettingsPanel.hidden) mcpSettingsToggle.click();
  document.querySelector('#settings-tab-mcp')?.click();
  const settingsDeadline = Date.now() + 3000;
  await waitUntil(() => !mcpSettingsPanel.hidden
    && document.querySelector('#settings-tab-mcp')?.getAttribute('aria-selected') === 'true', settingsDeadline);
  if (mcpSettingsPanel.hidden || document.querySelector('#settings-tab-mcp')?.getAttribute('aria-selected') !== 'true') {
    throw new Error('MCP settings tab did not open.');
  }
  const mcpSettingsViewOpened = !mcpSettingsPanel.hidden;
  const mcpSettingsDetails = resourceOpenButton.closest('details');
  const mcpSettingsSummary = mcpSettingsDetails?.querySelector(':scope > summary');
  if (mcpSettingsDetails && !mcpSettingsDetails.open) mcpSettingsSummary?.click();
  const mcpDetailsDeadline = Date.now() + 3000;
  await waitUntil(() => !mcpSettingsDetails || mcpSettingsDetails.open, mcpDetailsDeadline);
  const mcpSettingsDetailsOpened = mcpSettingsDetails?.open === true;
  if (![...resourceServerSelect.options].some((option) => option.value === 'smoke_http')) {
    const json = document.querySelector('#mcp-settings-json');
    const save = document.querySelector('#mcp-settings-save');
    setValue('#mcp-settings-json', JSON.stringify([{ id: 'smoke_http', name: '合成HTTP MCP', enabled: true,
      transport: 'streamable-http', endpoint: 'https://mcp.example.test/mcp' }], null, 2));
    save.click();
    const deadline = Date.now() + 8000;
    await waitUntil(() => [...resourceServerSelect.options].some((option) => option.value === 'smoke_http'), deadline);
    if (![...resourceServerSelect.options].some((option) => option.value === 'smoke_http')) throw new Error('Synthetic MCP setup failed.');
  }
  resourceServerSelect.value = 'smoke_http';
  resourceServerSelect.dispatchEvent(new Event('change', { bubbles: true }));
  const resourceOperationDeadline = Date.now() + 8000;
  await waitUntil(() => !resourceComposer.disabled, resourceOperationDeadline);
  const resourceDraftBeforeCancel = resourceComposer.value;
  resourceOpenButton.focus();
  const resourceOpenerFocusedBeforeOpen = document.activeElement === resourceOpenButton;
  const resourceOpenerFocusDiagnostics = { connected: resourceOpenButton.isConnected,
    disabled: resourceOpenButton.disabled, visible: resourceOpenButton.getClientRects().length > 0,
    settingsViewVisible: !mcpSettingsPanel.hidden, detailsOpen: mcpSettingsDetails?.open === true,
    focused: resourceOpenerFocusedBeforeOpen, documentHasFocus: document.hasFocus(),
    focusOnDocumentRoot: document.activeElement === document.body,
    openModalDialogCount: document.querySelectorAll('dialog[open]').length,
    openDialogKind: document.querySelector('dialog[open]')?.id ?? 'none',
    activeElementContainedInOpenDialog: [...document.querySelectorAll('dialog[open]')].some((dialog) => dialog.contains(document.activeElement)),
    openerIsDisabledByAncestor: resourceOpenButton.matches(':disabled'),
    openerHasInertAncestor: Boolean(resourceOpenButton.closest('[inert]')),
    openerVisibilityIsVisible: getComputedStyle(resourceOpenButton).visibility === 'visible',
    activeElementIsButton: document.activeElement?.tagName === 'BUTTON',
    activeElementIsInput: document.activeElement?.tagName === 'INPUT',
    activeElementIsDialog: document.activeElement?.tagName === 'DIALOG' };
  resourceOpenButton.click();
  let resourceDialogDeadline = Date.now() + 3000;
  await waitUntil(() => resourceDialog.open, resourceDialogDeadline);
  resourceCancelButton.click();
  resourceDialogDeadline = Date.now() + 3000;
  await waitUntil(() => !resourceDialog.open, resourceDialogDeadline);
  const resourceFocusDeadline = Date.now() + 3000;
  await waitUntil(() => document.activeElement === resourceOpenButton, resourceFocusDeadline);
  const resourceCancelDiagnostics = { dialogClosed: !resourceDialog.open,
    draftPreserved: resourceComposer.value === resourceDraftBeforeCancel,
    focusReturned: document.activeElement === resourceOpenButton,
    activeElementId: document.activeElement?.id ?? null };
  const resourceCancelClosedAndFocusReturned = resourceCancelDiagnostics.dialogClosed
    && resourceCancelDiagnostics.draftPreserved && resourceCancelDiagnostics.focusReturned;
  resourceOpenButton.click();
  resourceDialogDeadline = Date.now() + 3000;
  await waitUntil(() => resourceDialog.open, resourceDialogDeadline);
  resourceDiscoverButton.click();
  let resourceListDeadline = Date.now() + 8000;
  await waitUntil(() => resourceSelect.options.length > 0, resourceListDeadline);
  if (!resourceSelect.options.length) throw new Error('MCP resource list was not loaded: ' + resourceStatus.textContent);
  const mcpResourceListDisplayed = resourceSelect.options.length === 1
    && resourceSelect.selectedOptions[0]?.textContent.includes('合成ガイド');
  trace('MCP resourceを表示');
  resourceSelect.dispatchEvent(new Event('change', { bubbles: true }));
  resourceReadButton.click();
  const resourceReadDeadline = Date.now() + 8000;
  await waitUntil(() => resourcePreview.value.includes('合成resourceの未検証本文'), resourceReadDeadline);
  const resourceHeader = externalDataTemplates.resource.split('{0}')[0];
  const resourceServerLabel = externalDataTemplates.resource.split('{0}')[0] + '合成HTTP MCP';
  const resourceUriLabel = externalDataTemplates.resource.split('{2}')[0].split('{1}')[1] + 'ataraxia://smoke/guide';
  const mcpResourcePreviewReadOnly = resourcePreview.readOnly && resourcePreview.value.startsWith(resourceHeader)
    && resourcePreview.value.includes(resourceServerLabel) && resourcePreview.value.includes(resourceUriLabel);
  window.__ataraxiaGuiSmokeMarkInspected?.(resourcePreview, 'mcp-resource-preview-readonly-content', mcpResourcePreviewReadOnly);
  trace('MCP resource本文を表示');
  const entriesBeforeResourceInsert = (await window.ataraxia.conversation.get(
    projectName, sessionId)).entries.length;
  const draftBeforeResourceInsert = resourceComposer.value;
  const mcpResourceInsertEnabledAfterReview = !resourceInsertButton.disabled;
  resourceInsertButton.click();
  const mcpResourceInsertedWithoutSending = !resourceDialog.open
    && resourceComposer.value.includes(resourceHeader)
    && resourceComposer.value.includes('合成resourceの未検証本文')
    && resourceComposer.value.startsWith(draftBeforeResourceInsert)
    && (await window.ataraxia.conversation.get(projectName, sessionId)).entries.length === entriesBeforeResourceInsert;
  trace('MCP resourceを挿入');
  const promptOpenButton = document.querySelector('#mcp-prompts-open');
  const promptDialog = document.querySelector('#mcp-prompt-dialog');
  const promptSelect = document.querySelector('#mcp-prompt-select');
  const promptPreview = document.querySelector('#mcp-prompt-preview');
  const promptInsertButton = document.querySelector('#mcp-prompt-insert');
  const promptCloseButton = document.querySelector('#mcp-prompt-close');
  const promptStatus = document.querySelector('#mcp-prompt-status');
  const promptDraftBeforeCancel = resourceComposer.value;
  promptOpenButton.focus();
  const promptOpenerFocusedBeforeOpen = document.activeElement === promptOpenButton;
  const promptOpenerFocusDiagnostics = { connected: promptOpenButton.isConnected,
    disabled: promptOpenButton.disabled, visible: promptOpenButton.getClientRects().length > 0,
    settingsViewVisible: !mcpSettingsPanel.hidden, focused: promptOpenerFocusedBeforeOpen,
    documentHasFocus: document.hasFocus(), focusOnDocumentRoot: document.activeElement === document.body,
    openModalDialogCount: document.querySelectorAll('dialog[open]').length,
    openDialogKind: document.querySelector('dialog[open]')?.id ?? 'none',
    activeElementContainedInOpenDialog: [...document.querySelectorAll('dialog[open]')].some((dialog) => dialog.contains(document.activeElement)),
    openerIsDisabledByAncestor: promptOpenButton.matches(':disabled'),
    openerHasInertAncestor: Boolean(promptOpenButton.closest('[inert]')),
    openerVisibilityIsVisible: getComputedStyle(promptOpenButton).visibility === 'visible',
    activeElementIsButton: document.activeElement?.tagName === 'BUTTON',
    activeElementIsInput: document.activeElement?.tagName === 'INPUT',
    activeElementIsDialog: document.activeElement?.tagName === 'DIALOG' };
  promptOpenButton.click();
  let promptDialogDeadline = Date.now() + 3000;
  await waitUntil(() => promptDialog.open, promptDialogDeadline);
  promptCloseButton.click();
  promptDialogDeadline = Date.now() + 3000;
  await waitUntil(() => !promptDialog.open, promptDialogDeadline);
  const promptFocusDeadline = Date.now() + 3000;
  await waitUntil(() => document.activeElement === promptOpenButton, promptFocusDeadline);
  const promptCancelDiagnostics = { dialogClosed: !promptDialog.open,
    draftPreserved: resourceComposer.value === promptDraftBeforeCancel,
    focusReturned: document.activeElement === promptOpenButton,
    activeElementId: document.activeElement?.id ?? null };
  const promptCancelClosedAndFocusReturned = promptCancelDiagnostics.dialogClosed
    && promptCancelDiagnostics.draftPreserved && promptCancelDiagnostics.focusReturned;
  promptOpenButton.click();
  promptDialogDeadline = Date.now() + 3000;
  await waitUntil(() => promptDialog.open, promptDialogDeadline);
  document.querySelector('#mcp-prompt-discover').click();
  let promptListDeadline = Date.now() + 8000;
  await waitUntil(() => promptSelect.options.length > 0, promptListDeadline);
  if (!promptSelect.options.length) throw new Error('MCP prompt list was not loaded: ' + promptStatus.textContent);
  const mcpPromptListDisplayed = promptSelect.options.length === 1 && promptSelect.selectedOptions[0]?.textContent.includes('合成prompt');
  trace('MCP prompt一覧を表示');
  setValue('#mcp-prompt-select', promptSelect.value);
  setValue('#mcp-prompt-arguments', '{"topic":"確認"}');
  document.querySelector('#mcp-prompt-get').click();
  const promptReadDeadline = Date.now() + 8000;
  await waitUntil(() => promptPreview.value.includes('合成promptの未検証本文'), promptReadDeadline);
  const mcpPromptPreviewReadOnly = promptPreview.readOnly
    && promptPreview.value.startsWith(externalDataTemplates.prompt.split('{0}')[0]);
  window.__ataraxiaGuiSmokeMarkInspected?.(promptPreview, 'mcp-prompt-preview-readonly-content', mcpPromptPreviewReadOnly);
  trace('MCP prompt本文を表示');
  const promptDraftBeforeInsert = resourceComposer.value;
  const promptEntriesBeforeInsert = (await window.ataraxia.conversation.get(projectName, sessionId)).entries.length;
  const mcpPromptInsertEnabledAfterReview = !promptInsertButton.disabled;
  promptInsertButton.click();
  const mcpPromptInsertedWithoutSending = !promptDialog.open && resourceComposer.value.includes('合成promptの未検証本文')
    && resourceComposer.value.startsWith(promptDraftBeforeInsert)
    && (await window.ataraxia.conversation.get(projectName, sessionId)).entries.length === promptEntriesBeforeInsert;
  trace('MCP promptを挿入');
  if (!mcpSettingsPanel.hidden) document.querySelector('#settings-close').click();
  const mcpSettingsReturnedToConversation = mcpSettingsPanel.hidden;
  return { passed: mcpSettingsViewOpened && mcpSettingsDetailsOpened && mcpSettingsReturnedToConversation
    && resourceCancelClosedAndFocusReturned && promptCancelClosedAndFocusReturned
    && mcpResourceListDisplayed && mcpResourcePreviewReadOnly && mcpResourceInsertEnabledAfterReview && mcpResourceInsertedWithoutSending
    && mcpPromptListDisplayed && mcpPromptPreviewReadOnly && mcpPromptInsertEnabledAfterReview && mcpPromptInsertedWithoutSending,
    mcpResourceCancelClosedAndFocusReturned: resourceCancelClosedAndFocusReturned,
    mcpPromptCancelClosedAndFocusReturned: promptCancelClosedAndFocusReturned,
    mcpResourceCancelDiagnostics: resourceCancelDiagnostics,
    mcpPromptCancelDiagnostics: promptCancelDiagnostics,
    mcpSettingsViewOpened,
    mcpSettingsDetailsOpened,
    mcpSettingsReturnedToConversation,
    resourceOpenerFocusedBeforeOpen,
    resourceOpenerFocusDiagnostics,
    promptOpenerFocusedBeforeOpen,
    promptOpenerFocusDiagnostics,
    mcpResourceListDisplayed,
    mcpResourcePreviewReadOnly,
    mcpResourceInsertEnabledAfterReview,
    mcpResourceInsertedWithoutSending,
    mcpPromptListDisplayed,
    mcpPromptPreviewReadOnly,
    mcpPromptInsertEnabledAfterReview,
    mcpPromptInsertedWithoutSending };
}
