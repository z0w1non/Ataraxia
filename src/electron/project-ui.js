import { connectWorkspacePanels } from './workspace-panels.js';
import { connectLocalModelImport } from './local-model-import-ui.js';
import { connectLocalRuntimeSettings } from './local-runtime-settings.js';
import { resolveLocalBackend, resolveProfileBackend } from '../domain/default-connection-profiles.js';
import { renderLocalBackendAction } from './local-backend-action.js';
import { connectStructuredJsonForm } from './structured-json-form.js';
import { mediaInputSchemas } from './media-input-schemas.js';
import { connectMediaDirectoryEditor } from './media-directory-editor.js';
import { connectMediaSearchDirectories } from './media-search-directories-ui.js';
import { connectDisplaySettingsPreview } from './display-settings-preview.js';
import { connectWorkspaceMediaSettings } from './workspace-media-settings.js';
import { readConversationMediaSettings } from './conversation-media-settings-ui.js';
import { createModelAvailabilityMonitor, createModelUnavailableNotice } from './model-availability-monitor.js';
import { connectSpeechGeneration } from './speech-generation-ui.js';
import { connectAudioMixing } from './audio-mixing-ui.js';
import { connectAudioGallery } from './audio-gallery-ui.js';
import { connectMediaGallery } from './media-gallery-ui.js';
import { connectConversationGeneratedMedia } from './conversation-generated-media.js';
import { connectVideoEditing } from './video-edit-ui.js';
import { connectMixedMediaGoal } from './mixed-media-goal-ui.js';
import { connectAgentMedia } from './agent-media-ui.js';
import { connectRemoteMedia } from './remote-media-ui.js';
import { connectMediaComposition } from './media-composition-ui.js';
import { connectVideoGeneration } from './video-generation-ui.js';
import { connectMusic } from './music-ui.js';
import { connectSoundEffect } from './sound-effect-ui.js';
import { workflowRoleExpansion, workflowDisplayStart } from './workflow-display.js';
import { focusLibraryEntry, stageLibraryCatalogDraft, duplicateLibraryEntry, LIBRARY_OPERATION_GUIDANCE } from './library-entry-navigation.js';
import { parseLibrarySnapshot, PROJECT_LIBRARY_CATEGORIES, REVIEWABLE_LIBRARY_CATEGORIES, MAX_LIBRARY_SNAPSHOT_BYTES } from '../domain/library-snapshot.js';
import { validatePromptVersions } from '../domain/prompt-versions.js';
import { connectWorkspaceCommandPalette } from './workspace-command-palette.js';
import { matchesPersonalMemoryTarget } from './personal-memory-insertion.js';
import { applyGuiTheme } from './gui-theme-renderer.js';
import { convertNarrationText } from '../domain/narration.js';
import { formatInputTokenUsage } from './input-token-usage-display.js';
import { MODEL_REQUEST_PARAMETER_RULES, validateModelRequestParameters } from '../domain/model-request-parameters.js';
import { connectGuiThemeSelection } from './gui-theme-selection.js';
import { applyGuiPanelSurface } from './gui-panel-surface.js';
import { connectGuiBackground } from './gui-background-ui.js';
import { lastConfirmedBackgroundAnswer } from '../domain/background-tags.js';
import { connectSettingsChangeReview } from './settings-change-review.js';
import { createSettingsDraftGroups } from './settings-draft-groups.js';
import { isModelPresetReviewCurrent } from './model-parameter-preset-review.js';
import { connectRoleplayUi } from './roleplay-ui.js';
import { createStructuredStateUi } from './structured-state-ui.js';
import { createAgentPermissionUi, proposePermissionFromDraft } from './agent-permission-ui.js';
import { createSessionGoalUi, formatSessionGoalResult } from './session-goal-ui.js';
import { parseSessionGoalUserRequest } from '../domain/session-goal-user-request.js';
import { parseExplicitDisplaySettingRequest } from '../domain/configuration-change-proposal.js';
import { isExplicitModelDiagnosticRequest } from '../domain/model-parameter-recommendation.js';
import { createUiDialog, createUiMenuItem, createUiButton } from './ui-control-catalog.js';
import { openRagSettingsDialog } from './rag-settings-dialog.js';
import { getSessionBranchTree } from '../domain/session-branch-navigation.js';
import { projectWorkspaceChangeReview } from '../domain/workspace-change-review.js';
import { getConversationReadingLayout } from './conversation-layout.js';
import { createChromiumNarrationAdapter } from './narration-renderer.js';
import { connectSearchableLanguageSelect, initializeLanguageSelection } from './language-selection.js';
import { connectTemporarySessionView } from './temporary-session-ui.js';
import { initializeMcpSettingsUi } from './mcp-ui.js';
import { initializeOpenApiUi } from './openapi-ui.js';
import { initializeLanWebUi } from './lan-web-ui.js';
import { formatWebPageContext, formatWebSearchContext } from '../domain/web-research-context.js';
import { createChromiumMicrophoneAdapter } from './chromium-microphone-adapter.js';
import { connectSettingsSearch, connectSettingsSearchInset, renderConfigurationSettingReferences, resolveSettingsSearchTarget, scheduleSettingsFrame } from './settings-search.js';
import { collectSettingsSearchEntries, searchSettingsEntries } from './settings-search-index.js';
import { connectSessionSearchInput } from './session-search-input.js';
import { connectExpandedComposer } from './expanded-composer.js';
import { createConversationQuoteInsertion, resolveConversationQuoteSelection } from '../domain/conversation-quote.js';
import { connectDialogFocusReturn, DIALOG_FOCUS_RELEASE_DELAY_MS } from './dialog-focus-return.js';
import { collectWorkflowClarification } from './workflow-clarification-dialog.js';
import { inspectDialogTextLayout } from './gui-smoke-dialog-text-layout.js';
import { createSessionHistoryLoader } from './session-history-loader.js';
import { setSessionWorkflowIndicator } from './session-workflow-indicator.js';
import { completePromptAutocompleteReview } from '../domain/prompt-autocomplete.js';
import { formatSnapshotCapacityFailure, formatSnapshotManagementFailure } from '../presentation/snapshot-capacity-status.js';
import { resolveWindowShortcut, shouldSuppressWindowShortcut } from '../domain/keyboard-shortcuts.js';
import { executeWindowShortcut } from '../application/window-shortcut-application.js';
import { handleComposerKeyboardShortcut } from './composer-keyboard-shortcut.js';
import { getSavedResponseComparison } from './saved-response-comparison.js';
import { getConversationMenuAvailability } from './conversation-menu-availability.js';
import { createMenuOperation, isMenuOperationAvailable, resolveMenuNavigation } from './ui-menu-operation.js';
import { getEmojiCategories, insertCatalogEmoji } from '../domain/emoji-picker.js';
import { connectEmojiPickerDialog } from './emoji-picker-dialog.js';
import { createLocalizedTemplateTag, localizeStaticDocument, resolveUiTranslationKeys, formatUiTranslation } from './ui-localization.js';
import { connectMediaCapacityDiagnostics } from './media-capacity-diagnostics-ui.js';
import { connectManagedMediaAssets } from './managed-media-assets-ui.js';
import { connectMediaModelCatalog } from './media-model-catalog-ui.js';
import { connectInitialSetup } from './initial-setup-ui.js';
import { connectTextModelAcquisition } from './text-model-acquisition-ui.js';
import { connectMediaModelAcquisition } from './media-model-acquisition-ui.js';
import { connectImageWorkflowCatalog } from './image-workflow-ui.js';
import { connectGeneratedImages } from './generated-images-ui.js';
import { formatSessionSearchStatus } from './session-search-status.js';
import { setSessionSearchResultsBusy } from './session-search-results-state.js';
import { createSessionDraftStore } from './session-draft-store.js';
import { createRequestQueueApplication } from '../application/request-queue-application.js';
import { connectTextComparisonDialog } from './text-comparison-dialog.js';
import { connectSessionHoverPreview } from './session-hover-preview.js';
import { connectProjectAccordion, captureProjectListView, restoreProjectListPosition } from './project-accordion.js';
import { resolveContextMenuPosition, resolveAnchoredContextMenuPosition } from './session-submenu-position.js';
import { projectPendingConversationRequest, getConversationDisplayPage, renderConversationEntries, setConversationNarrationState } from './conversation-entry-renderer.js';
import { conversationRowIdentity } from './conversation-row-identity.js';
import { connectConversationLatestAction } from './conversation-latest-action.js';
import { createModelParameterFields } from './model-parameter-fields.js';
import { connectCommandPolicyEditor } from './command-policy-editor.js';
import { connectStartupParametersEditor } from './startup-parameters-editor.js';
import { connectScopedModelEditor } from './scoped-model-editor.js';
import { connectTextCatalogEditor } from './text-catalog-editor.js';
import { createModelParameterEditorState } from './model-parameter-editor-state.js';
import { renderMarkdown, renderStreamingMarkdown } from './markdown-renderer.js';
import { createStreamingTextQueue } from './streaming-text-queue.js';
import { createTooltipOwnership, initializeTooltipLayer } from './tooltip-layer.js';
import { initializeControlAccessibility } from './control-accessibility.js';
import { initializeOperationToast, setPersistentOperationFeedback } from './operation-toast.js';
import { describeWorkflowFailure } from '../presentation/workflow-failure-presentation.js';
import { createReactTextRenderer } from './react-text-renderer.js';
import { createReactList, isProjectRefreshRoot } from './react-list.js';
import { createReactOptionsRenderer } from './react-options-renderer.js';
import { markRendererUiReady } from './renderer-ui-ready.js';
import { loadReactRuntime } from './react-runtime-loader.js';

const reactRuntime = await loadReactRuntime();
const reactOptions = createReactOptionsRenderer(reactRuntime);
window.addEventListener('pagehide', () => reactOptions.disposeAll(), { once: true });
const reactListViews = new Map();
const retiredProjectDialogs = new WeakSet();
function renderReactElements(list, elements) {
  if (!reactListViews.has(list)) reactListViews.set(list, createReactList(list, reactRuntime));
  reactListViews.get(list).updateElements(elements);
}
function disposeReactLists(contains = () => true) {
  const selected = [...reactListViews].filter(([list]) => contains(list)).reverse();
  for (const [list, view] of selected) {
    view.dispose();
    reactListViews.delete(list);
  }
}
function removeReactDialog(dialog) {
  disposeReactLists((root) => dialog.contains(root));
  dialog.remove();
}
window.addEventListener('pagehide', () => disposeReactLists(), { once: true });

if (window.ataraxiaGuiSmoke) {
  window.__ataraxiaGuiSmokeConversationPreview = async () => {
    const { inspectConversationPreviewPersistence } = await import('./gui-smoke-conversation-preview.js');
    return inspectConversationPreviewPersistence({ document, runtime: reactRuntime, createReactList,
      rowIdentity: conversationRowIdentity });
  };
  window.__ataraxiaGuiSmokeWorkflowFailure = () => showWorkflowFailure({ version: 1, category: 'connection', code: 'MODEL_UNAVAILABLE',
    stage: 'role_execution', role: 'researcher', recovery: 'not_required', actions: ['connection', 'logs'] }, selectedSession);
  window.__ataraxiaGuiSmokeReviewSettings = (proposal, answerId) => reviewConversationSettingsProposal(proposal, answerId);
  window.__ataraxiaGuiSmokeSelectedSession = () => selectedSession && { project: selectedSession.projectName, session: selectedSession.id };
  window.__ataraxiaGuiSmokeProjectIdle = (name) => [...activeWorkflowOperations.keys()]
    .every((key) => JSON.parse(key)[0] !== name);
  window.__ataraxiaGuiSmokeInspectWorkflowClarification = async () => {
    const previous = document.activeElement;
    const opener = document.querySelector('#settings-view-toggle');
    if (!opener) throw new Error('Clarification smoke focus target is missing.');
    opener.focus();
    try {
      const pending = { request_id: 'smoke-question', questions: [
        { id: 'target', question: '対象は何ですか。' }, { id: 'scope', question: '範囲はどこですか。' },
      ] };
      const answer = collectWorkflowClarification(pending, { document, translate, reactRuntime });
      const dialog = document.querySelector('dialog[aria-labelledby="workflow-clarification-title"]');
      if (!dialog) throw new Error('Clarification dialog did not open.');
      const inputs = [...dialog.querySelectorAll('textarea')];
      const opened = dialog.open && inputs.length === 2 && document.activeElement === inputs[0];
      const questionsVisible = [...dialog.querySelectorAll('label')].map((label) => label.textContent)
        .every((label, index) => label.includes(pending.questions[index].question));
      inputs[0].value = '対象A';
      dialog.querySelector('form').dispatchEvent(new Event('submit', { cancelable: true }));
      const incompleteStayedOpen = dialog.open && document.activeElement === inputs[1];
      inputs[1].value = '範囲B';
      dialog.querySelector('button[type="submit"]').click();
      const response = await answer;
      const submitted = response.request_id === pending.request_id && response.answers?.length === 2
        && response.answers[0].value === '対象A' && response.answers[1].value === '範囲B';
      const focusRestored = document.activeElement === opener;
      const cancelled = collectWorkflowClarification(pending, { document, translate, reactRuntime });
      document.querySelector('dialog[aria-labelledby="workflow-clarification-title"] button[type="button"]').click();
      const cancellation = await cancelled;
      return { opened, questionsVisible, incompleteStayedOpen, submitted, focusRestored,
        cancelled: cancellation.request_id === pending.request_id && cancellation.cancelled === true
          && !document.querySelector('dialog[aria-labelledby="workflow-clarification-title"]') };
    } finally { previous?.focus?.({ preventScroll: true }); }
  };
  window.__ataraxiaGuiSmokeRenderMarkdown = (source, target) => {
    const container = target ?? document.createElement('div');
    renderMarkdown(document, container, source);
    return {
      text: container.textContent,
      headingCount: container.querySelectorAll('h1').length,
      tableCount: container.querySelectorAll('table').length,
      semanticListCount: container.querySelectorAll('ul, ol').length,
      listItemCount: container.querySelectorAll('li').length,
      looseListItemCount: [...container.querySelectorAll('li')].filter((item) => !item.parentElement?.matches('ul, ol')).length,
      orderedListValues: [...container.querySelectorAll('ol > li')].map((item) => item.value),
      taskCount: container.querySelectorAll('input[type="checkbox"][disabled]').length,
      svgCount: container.querySelectorAll('svg[role="img"][aria-label]').length,
      flowchartDiamondCount: container.querySelectorAll('.markdown-flowchart-diamond').length,
      flowchartRoundNodeCount: container.querySelectorAll('.markdown-flowchart-node-round').length,
      flowchartEdgeCount: container.querySelectorAll('.markdown-flowchart-edge').length,
      flowchartArrowheadCount: container.querySelectorAll('.markdown-flowchart-arrowhead').length,
      sequenceLifelineCount: container.querySelectorAll('.markdown-sequence-lifeline').length,
      sequenceMessageCount: container.querySelectorAll('.markdown-sequence-message').length,
      sequenceDashedMessageCount: container.querySelectorAll('.markdown-sequence-message-dashed').length,
      classMemberCount: container.querySelectorAll('.markdown-class-member').length,
      classRelationCount: container.querySelectorAll('.markdown-class-relation[data-operator]').length,
      diagramAlternativeCount: container.querySelectorAll('figure.markdown-diagram > figcaption.markdown-diagram-alternative').length,
      diagramAlternativesMatchSource: [...container.querySelectorAll('svg[role="img"][aria-label]')].every((svg) =>
        svg.getAttribute('aria-label') === svg.parentElement?.querySelector('figcaption.markdown-diagram-alternative')?.textContent),
      diagramAlternativeTexts: [...container.querySelectorAll('svg[role="img"][aria-label]')]
        .map((svg) => svg.getAttribute('aria-label')),
      mathCount: container.querySelectorAll('math[aria-label]').length,
      matrixTableCount: container.querySelectorAll('math mtable').length,
      matrixRowCount: container.querySelectorAll('math mtable mtr').length,
      matrixCellCount: container.querySelectorAll('math mtable mtr mtd').length,
      matrixTexts: [...container.querySelectorAll('math')].slice(1).map((math) => math.textContent),
      mathAlternativeCount: container.querySelectorAll('figure.markdown-math > figcaption.markdown-math-source').length,
      mathAlternativesMatchSource: [...container.querySelectorAll('math')].every((math) =>
        math.getAttribute('aria-label') === math.parentElement?.querySelector('figcaption.markdown-math-source')?.textContent),
      alternativeCount: container.querySelectorAll('figcaption').length,
      scriptCount: container.querySelectorAll('script').length,
      linkCount: container.querySelectorAll('a').length,
    };
  };
}

const dialogLayer = document.querySelector('#dialog-layer');
if (!dialogLayer) throw new Error('The shared dialog layer is missing.');
for (const dialog of document.querySelectorAll('dialog')) dialogLayer.append(dialog);

if (window.ataraxiaGuiSmoke?.recordOpenedDialog) {
  const nativeShowModal = HTMLDialogElement.prototype.showModal;
  HTMLDialogElement.prototype.showModal = function showModalWithLayoutObservation(...args) {
    const result = nativeShowModal.apply(this, args);
    const dialog = this;
    const activeElementOnOpen = document.activeElement;
    const focusedElementInDialog = activeElementOnOpen === dialog || dialog.contains(activeElementOnOpen);
    const observeOpenedDialog = () => {
      if (!dialog.open) return;
      const rect = (element) => {
        const bounds = element.getBoundingClientRect();
        return { left: bounds.left, right: bounds.right, top: bounds.top, bottom: bounds.bottom,
          width: bounds.width, height: bounds.height };
      };
      const dialogRect = dialog.getBoundingClientRect();
      const surfaceStyle = getComputedStyle(dialog);
      const backdropStyle = getComputedStyle(dialog, '::backdrop');
      const interactiveElements = [...dialog.querySelectorAll('button, input, select, textarea, [role="button"], '
        + 'label:has(> input[type="checkbox"]), label:has(> input[type="radio"])')];
      const controls = interactiveElements
        .filter((element) => {
          const style = getComputedStyle(element);
          // 共通Toastはモーダルの上位レイヤーに表示され、ダイアログの配置領域を使わない。
          return !element.closest('#operation-toast-container')
            && !element.closest('details:not([open])')
            && element.getClientRects().length > 0 && style.display !== 'none' && style.visibility !== 'hidden'
            && element.type !== 'hidden';
        }).map((element) => {
          const scrollAncestors = [];
          for (let ancestor = element.parentElement; ancestor; ancestor = ancestor.parentElement) {
            const style = getComputedStyle(ancestor);
            const clipsX = /(auto|scroll|overlay|hidden|clip)/u.test(style.overflowX);
            const clipsY = /(auto|scroll|overlay|hidden|clip)/u.test(style.overflowY);
            if (clipsX || clipsY) {
              scrollAncestors.push({ rect: rect(ancestor), overflowX: style.overflowX, clientLeft: ancestor.clientLeft,
                clientWidth: ancestor.clientWidth, scrollWidth: ancestor.scrollWidth, scrollLeft: ancestor.scrollLeft,
                overflowY: style.overflowY, clientTop: ancestor.clientTop,
                clientHeight: ancestor.clientHeight, scrollHeight: ancestor.scrollHeight, scrollTop: ancestor.scrollTop });
            }
            if (ancestor === dialog) break;
          }
          return { id: element.id || null, controlIndex: interactiveElements.indexOf(element),
            containsControlIndexes: [...element.querySelectorAll('button, input, select, textarea, [role="button"]')]
              .map((nested) => interactiveElements.indexOf(nested)).filter((index) => index >= 0),
            tag: element.tagName.toLowerCase(), type: element.type || null,
            compact: element.matches('button.icon-button[data-icon]')
              && ['transparent', 'rgba(0, 0, 0, 0)'].includes(getComputedStyle(element).backgroundColor),
            disabled: Boolean(element.disabled), rect: rect(element), scrollAncestors };
        });
      window.ataraxiaGuiSmoke.recordOpenedDialog({ dialogId: dialog.id, textLayout: inspectDialogTextLayout(dialog),
        rootLayered: dialog.parentElement === dialogLayer,
        focusedElementInDialog,
        viewport: { width: innerWidth, height: innerHeight }, dialog: { rect: rect(dialog),
          appearance: { backgroundColor: surfaceStyle.backgroundColor, color: surfaceStyle.color,
            borderTopColor: surfaceStyle.borderTopColor, borderTopWidth: Number.parseFloat(surfaceStyle.borderTopWidth),
            borderTopStyle: surfaceStyle.borderTopStyle, borderTopLeftRadius: surfaceStyle.borderTopLeftRadius,
            boxSizing: surfaceStyle.boxSizing,
            padding: [surfaceStyle.paddingTop, surfaceStyle.paddingRight, surfaceStyle.paddingBottom, surfaceStyle.paddingLeft]
              .map((value) => Number.parseFloat(value)), backdropBackgroundColor: backdropStyle.backgroundColor },
          scroll: { clientWidth: dialog.clientWidth, scrollWidth: dialog.scrollWidth,
            clientHeight: dialog.clientHeight, scrollHeight: dialog.scrollHeight, scrollTop: dialog.scrollTop } },
        controls, sampledOpen: dialog.open && dialogRect.width > 0 && dialogRect.height > 0 });
    };
    observeOpenedDialog();
    requestAnimationFrame(observeOpenedDialog);
    return result;
  };
}

const localeData = await window.ataraxia.ui.getLocale();
const localizedUi = localizeStaticDocument(document, localeData.language, localeData.sourceLocale, localeData.targetLocale,
  localeData.literalTranslations);
const translate = localizedUi.translate;
const localRuntimeSettings = connectLocalRuntimeSettings(document, { translate });
const uiMessage = key => resolveUiTranslationKeys(localeData.targetLocale, [key])[0];
const sessionGoalUi = createSessionGoalUi({ document, api: window.ataraxia.sessions.goal, layer: dialogLayer, translate,
  onPermissionRequired: (target, trigger) => {
    if (target) void agentPermissionUi.openApprovals({ level: 'session', ...target }, trigger);
  },
  notify: (message, completed) => {
    projectStatus.textContent = message;
    if (completed?.completedRequest && selectedSession?.projectName === completed.project && selectedSession.id === completed.session
        && conversationRequest.value === completed.completedRequest) {
      conversationRequest.value = '';
      conversationRequest.dispatchEvent(new Event('input', { bubbles: true }));
    }
  } });
const removeGoalResultListener = window.ataraxia.sessions.goal.onResult(({ project, session, status, reason }) => {
  if (selectedSession?.projectName !== project || selectedSession.id !== session) return;
  const message = formatSessionGoalResult({ status, reason }, translate);
  if (message) projectStatus.textContent = message;
});
window.addEventListener('pagehide', removeGoalResultListener, { once: true });
const agentPermissionUi = createAgentPermissionUi({ document, api: window.ataraxia.agentPermissions, translate, layer: dialogLayer });
document.addEventListener('click', event => {
  const action = event.target.closest?.('[data-project-menu-action="permissions"]');
  const row = action?.closest('[data-project-name]');
  if (!row) return;
  const menu = action.closest('.project-context-menu');
  if (menu) closeProjectContextMenu(menu);
  void agentPermissionUi.open({ level: 'project', project: row.dataset.projectName }, row.querySelector('[data-project-actions-trigger]'));
});
document.addEventListener('click', event => {
  const button = event.target.closest?.('#application-agent-permissions');
  if (button) void agentPermissionUi.open({ level: 'application' }, button);
});
document.addEventListener('click', async event => {
  const button = event.target.closest?.('#conversation-agent-permissions');
  if (!button) return;
  if (!selectedSession) {
    if (temporarySessionView?.active) void agentPermissionUi.open({ level: 'application' }, button);
    return;
  }
  const scope = { level: 'session', project: selectedSession.projectName, session: selectedSession.id };
  if (button.dataset.pending === 'true') {
    let approvals;
    try { approvals = await window.ataraxia.agentPermissions.approvals(scope); }
    catch { void agentPermissionUi.openApprovals(scope, button); return; }
    if (selectedSession?.projectName !== scope.project || selectedSession?.id !== scope.session) return;
    delete button.dataset.pending; button.textContent = translate('権限設定');
    if (approvals.pending.length) { void agentPermissionUi.openApprovals(scope, button); return; }
  }
  void agentPermissionUi.open(scope, button, proposePermissionFromDraft(document.querySelector('#conversation-request').value));
});
const removePermissionPendingListener = window.ataraxia.agentPermissions.onPending(context => {
  if (selectedSession?.projectName === context.project && selectedSession?.id === context.session) {
    const button = document.querySelector('#conversation-agent-permissions');
    button.textContent = translate('権限の承認を確認');
    button.dataset.pending = 'true';
  }
});
window.addEventListener('pagehide', removePermissionPendingListener, { once: true });
const disposeReactControls = reactRuntime.mountInitialControls(document);
const disposeSettingsPages = reactRuntime.mountSettingsPages(document);
window.addEventListener('pagehide', disposeSettingsPages, { once: true });
const disposeComposer = reactRuntime.mountComposer(document);
window.addEventListener('pagehide', disposeComposer, { once: true });
window.addEventListener('pagehide', disposeReactControls, { once: true });
const tooltipOwnership = createTooltipOwnership();
initializeTooltipLayer(document, window, tooltipOwnership);
initializeControlAccessibility(document, window, localeData.language);
const modelParameterGrid = document.querySelector('#model-parameter-grid');
renderReactElements(modelParameterGrid, [reactRuntime.createElement(reactRuntime.ModelParameterInputs, {
  translate, messages: localeData.sourceLocale,
})]);
const modelParameterFields = createModelParameterFields({ grid: modelParameterGrid,
  stopInput: document.querySelector('#model-parameter-stop'), stopLabel: document.querySelector('#model-parameter-stop-label'),
  translate, messages: localeData.sourceLocale });
const formatUi = createLocalizedTemplateTag(translate);
const sessionDraftStore = createSessionDraftStore();
const requestQueueApplication = createRequestQueueApplication({
  newId: () => window.crypto.randomUUID(),
  now: () => new Date(),
});
window.addEventListener('beforeunload', (event) => {
  if (requestQueueApplication.pendingCount() === 0) return;
  event.preventDefault();
  event.returnValue = false;
});

const projectForm = document.querySelector('#project-create-form');
const projectCreateDialog = document.querySelector('#project-create-dialog');
const projectCreateOpen = document.querySelector('#project-create-open');
connectDialogFocusReturn(projectCreateDialog, () => projectCreateOpen);
const projectCreateCancel = document.querySelector('#project-create-cancel');
const keyboardShortcutsDialog = document.querySelector('#keyboard-shortcuts-dialog');
const keyboardShortcutsClose = document.querySelector('#keyboard-shortcuts-close');
const projectPanel = document.querySelector('#project-panel');
const guiThemeSelect = document.querySelector('#gui-theme-select');
const projectNameInput = document.querySelector('#project-name');
const projectStatus = document.querySelector('#project-status');
function reportProjectOperationFailure(message) {
  projectStatus.textContent = '';
  operationToast.notify(message);
}
const operationToast = initializeOperationToast(projectStatus, window, {
  container: document.querySelector('#operation-toast-container'), copyButton: document.querySelector('#operation-toast-copy'),
  undoButton: document.querySelector('#operation-toast-undo'), actionButton: document.querySelector('#operation-toast-action'),
  writeClipboard: (text) => window.ataraxia.ui.copyStatus(text),
  onCopyError: () => { reportProjectOperationFailure(translate('ステータスをコピーできませんでした。')); },
  onUndoError: () => { reportProjectOperationFailure(formatUiTranslation(localeData.targetLocale, 'gui_operation_undo_failed')); },
});
window.ataraxia.acquisitionRecovery?.onEvent(({ state }) => {
  if (state === 'resumed') operationToast.notify(formatUiTranslation(localeData.targetLocale, 'gui_acquisition_resumed'));
  if (state === 'blocked') operationToast.notify(formatUiTranslation(localeData.targetLocale, 'gui_acquisition_blocked'));
});
const workflowFailureDialog = document.querySelector('#workflow-failure-dialog');
document.querySelector('#workflow-failure-close').addEventListener('click', () => workflowFailureDialog.close());
function showWorkflowFailure(report, session) {
  const description = describeWorkflowFailure(report);
  const text = key => formatUiTranslation(localeData.targetLocale, key);
  const message = text(description.messageKey);
  operationToast.offerAction(message, () => {
    document.querySelector('#workflow-failure-message').textContent = message;
    document.querySelector('#workflow-failure-code').textContent = description.code;
    document.querySelector('#workflow-failure-stage').textContent = text('gui_workflow_failure_stage_' + description.stage);
    document.querySelector('#workflow-failure-role').textContent = description.role ?? '—';
    document.querySelector('#workflow-failure-recovery').textContent = text('gui_workflow_failure_recovery_' + description.recovery);
    const actions = document.querySelector('#workflow-failure-actions');
    actions.replaceChildren();
    for (const action of description.actions) {
      const button = createUiButton(document, text('gui_workflow_failure_' + action + '_action'));
      button.addEventListener('click', async () => {
        workflowFailureDialog.close();
        if (action === 'connection' || action === 'generation') {
          setPrimaryView('settings'); selectSettingsPage(action === 'connection' ? 'model-connection' : 'generation', true);
        } else if (action === 'status') setPrimaryView('conversation');
        else if (action === 'recovery' && isSelectedSession(session)) {
          openSessionSnapshotManagement(session.projectName, session, conversationRequest);
        } else if (action === 'logs' || action === 'storage' || action === 'recovery') {
          const error = action === 'storage' ? await window.ataraxia.configuration.openDataDirectory()
            : await window.ataraxia.diagnostics.openLogDirectory();
          if (error) operationToast.notify(text('gui_workflow_failure_unknown'));
        }
      });
      actions.append(button);
    }
    if (!workflowFailureDialog.open) workflowFailureDialog.showModal();
  });
}
const guiThemeStatus = projectStatus;
const projectList = document.querySelector('#project-list');
function closeProjectContextMenu(menu) {
  if (menu.matches(':popover-open')) menu.hidePopover();
  menu.style.position = '';
  menu.style.left = '';
  menu.style.top = '';
}
document.addEventListener('pointerdown', (event) => {
  for (const menu of projectList.querySelectorAll('.project-context-menu:popover-open')) {
    if (!menu.contains(event.target) && menu.previousElementSibling !== event.target) closeProjectContextMenu(menu);
  }
});
document.addEventListener('keydown', (event) => {
  const control = event.target.closest?.('button, select');
  if (!control) return;
  const childMenu = control.closest('[data-session-submenu]');
  if (childMenu && ['ArrowLeft', 'Escape'].includes(event.key)) {
    const parent = childMenu.parentElement?.querySelector(`[data-session-submenu-trigger="${childMenu.dataset.sessionSubmenu}"]`);
    parent?.focus();
    if (childMenu.matches(':popover-open')) childMenu.hidePopover();
    event.preventDefault();
    event.stopImmediatePropagation();
    return;
  }
  if (control.matches('select')) return;
  const trigger = control.matches('[data-project-actions-trigger], [data-session-actions-trigger], [data-conversation-actions-trigger]');
  if (trigger && event.key === 'ArrowDown') {
    const popup = document.getElementById(control.getAttribute('popovertarget'));
    const conversationMenu = control.closest('li[data-entry-kind]')?.querySelector('.conversation-entry-context-menu');
    if (!popup?.matches(':popover-open') && !conversationMenu) control.click();
    const menu = popup ?? control.closest('li[data-entry-kind]')?.querySelector('.conversation-entry-context-menu');
    menu?.querySelector('button:not(:disabled)')?.focus();
    event.preventDefault();
    return;
  }
  const menu = control.closest('.project-context-menu, .conversation-entry-context-menu');
  if (!menu) return;
  if (control.matches('[data-session-submenu-trigger]') && event.key === 'ArrowRight') {
    control.focus();
    const submenu = control.parentElement?.querySelector(`[data-session-submenu="${control.dataset.sessionSubmenuTrigger}"]`);
    submenu?.querySelector('button:not(:disabled), select:not(:disabled)')?.focus();
    event.preventDefault();
    return;
  }
  const buttons = [...menu.querySelectorAll('button:not(:disabled)')]
    .filter((button) => button.closest('.project-context-menu, .conversation-entry-context-menu') === menu
      && button.checkVisibility());
  const next = resolveMenuNavigation(event.key, buttons.indexOf(control), buttons.length);
  if (next !== null) { buttons[next].focus(); event.preventDefault(); }
}, true);
document.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape') return;
  const menu = [...projectList.querySelectorAll('.project-context-menu:popover-open')].at(-1);
  if (!menu) return;
  event.preventDefault();
  const trigger = menu.previousElementSibling;
  closeProjectContextMenu(menu);
  trigger?.focus();
});
function getProjectRows() {
  return [...projectList.children].filter((element) => element.matches('li[data-project-name]'));
}
const recentSessionDetails = document.querySelector('#recent-sessions-details');
const recentSessionList = document.querySelector('#recent-session-list');
const recentSessionStatus = document.querySelector('#recent-session-status');
const sessionHoverPreview = connectSessionHoverPreview({
  root: document, ownership: tooltipOwnership,
  tooltip: document.querySelector('#session-hover-preview'),
  loadConversation: (projectName, sessionId) => window.ataraxia.conversation.get(projectName, sessionId),
  labels: { loading: translate('会話プレビューを読み込み中…'), empty: translate('表示できる会話がありません。'),
    unavailable: translate('会話プレビューを取得できませんでした。'), request: translate('依頼'), response: translate('回答') },
});
const settingsPanel = document.querySelector('#settings-panel');
const settingsSearch = document.querySelector('#settings-search');
const settingsReferenceResults = document.querySelector('#settings-reference-results');
const settingsReferenceResultList = document.querySelector('#settings-reference-result-list');
const secondaryView = document.querySelector('#secondary-view');
const conversationPanel = document.querySelector('#conversation-panel');
const settingsViewToggle = document.querySelector('#settings-view-toggle');
const settingsClose = document.querySelector('#settings-close');
const discardDraftDialog = document.querySelector('#discard-draft-dialog');
const discardDraftMessage = document.querySelector('#discard-draft-message');
const discardDraftCancel = document.querySelector('#discard-draft-cancel');
const discardDraftConfirm = document.querySelector('#discard-draft-confirm');
const projectDeleteDialog = document.querySelector('#project-delete-dialog');
const projectDeleteMessage = document.querySelector('#project-delete-message');
const projectDeleteStatus = document.querySelector('#project-delete-status');
const projectDeleteCancel = document.querySelector('#project-delete-cancel');
const projectDeleteConfirm = document.querySelector('#project-delete-confirm');
const sessionRenameDialog = document.querySelector('#session-rename-dialog');
const sessionRenameForm = document.querySelector('#session-rename-form');
const sessionRenameInput = document.querySelector('#session-rename-input');
const sessionRenameMessage = document.querySelector('#session-rename-message');
const sessionRenameCancel = document.querySelector('#session-rename-cancel');
const sessionDeleteDialog = document.querySelector('#session-delete-dialog');
const sessionDeleteMessage = document.querySelector('#session-delete-message');
const sessionDeleteStatus = document.querySelector('#session-delete-status');
const sessionDeleteCancel = document.querySelector('#session-delete-cancel');
const sessionDeleteConfirm = document.querySelector('#session-delete-confirm');
const agentProfileManageOpen = document.querySelector('#agent-profile-manage-open');
const agentProfileManageDialog = document.querySelector('#agent-profile-manage-dialog');
connectDialogFocusReturn(agentProfileManageDialog, () => agentProfileManageOpen);
const agentProfileManageForm = document.querySelector('#agent-profile-manage-form');
const agentProfileCatalogJson = document.querySelector('#agent-profile-catalog-json');
const agentProfileManageStatus = document.querySelector('#agent-profile-manage-status');
const agentProfileManageCancel = document.querySelector('#agent-profile-manage-cancel');
const agentProfileManageSave = document.querySelector('#agent-profile-manage-save');
const agentProfileImportSillyTavernButton = document.querySelector('#agent-profile-import-sillytavern');
const agentProfileImportOpenWebUiButton = document.querySelector('#agent-profile-import-openwebui');
const agentProfileImportDialog = document.querySelector('#agent-profile-import-dialog');
let agentProfileImportFocusTarget;
let agentProfileImportFocusRevision = 0;
connectDialogFocusReturn(agentProfileImportDialog, () => agentProfileImportFocusTarget);
const agentProfileImportForm = document.querySelector('#agent-profile-import-form');
const agentProfileImportJson = document.querySelector('#agent-profile-import-json');
const agentProfileCatalogEditor = connectTextCatalogEditor({ json: agentProfileCatalogJson, kind: 'profile-catalog', translate });
const agentProfileImportEditor = connectTextCatalogEditor({ json: agentProfileImportJson, kind: 'profiles', translate });
const agentProfileImportSummary = document.querySelector('#agent-profile-import-summary');
const agentProfileImportStatus = document.querySelector('#agent-profile-import-status');
const agentProfileImportCancel = document.querySelector('#agent-profile-import-cancel');
const agentProfileImportSave = document.querySelector('#agent-profile-import-save');
const projectSessionSearch = document.querySelector('#project-session-search');
const projectSessionSearchStatus = document.querySelector('#project-session-search-status');
const guiFontScale = document.querySelector('#gui-font-scale');
const guiDensity = document.querySelector('#gui-density');
const guiFontFamily = document.querySelector('#gui-font-family');
const guiConversationWidth = document.querySelector('#gui-conversation-width');
const guiRoleplayIconSize = document.querySelector('#gui-roleplay-icon-size');
const guiPanelOpacity = document.querySelector('#gui-panel-opacity');
const guiPanelBlur = document.querySelector('#gui-panel-blur');
const guiPanelBlurDisabled = document.querySelector('#gui-panel-blur-disabled');
const guiPanelReset = document.querySelector('#gui-panel-surface-reset');
const guiReduceMotion = document.querySelector('#gui-reduce-motion');
const guiAutoScroll = document.querySelector('#gui-auto-scroll');
const guiDisplayStatus = projectStatus;
let guiDisplaySettings = { fontScalePercent: 100, conversationWidthPercent: 100, reduceMotion: false, autoScroll: true,
  panelSurface: { opacityPercent: 80, blurPixels: 0, blurDisabled: false } };
const settingsSearchInset = connectSettingsSearchInset({
  searchArea: document.querySelector('#settings-search-area'),
  content: document.querySelector('#settings-content'),
});
connectSettingsSearch({
  findEntries: query => searchSettingsEntries(collectSettingsSearchEntries(document, localizedUi.translate), query),
  selectEntry: entry => {
    selectSettingsPage(entry.page, false, entry.subpage);
    localRuntimeSettings.reveal(entry.target);
  },
  showEntries: (entries, choose) => {
    const list = document.querySelector('#settings-search-matches');
    list.replaceChildren();
    list.hidden = entries.length < 2;
    if (list.hidden) return;
    for (const entry of entries) {
      const button = createUiButton(document, entry.pageLabel + ' / ' + entry.label);
      button.addEventListener('click', () => choose(entry));
      list.append(button);
    }
  },
  refreshScrollInset: settingsSearchInset.refresh,
  getScrollInset: () => document.querySelector('#settings-search-area')?.getBoundingClientRect().bottom ?? 0,
  input: document.querySelector('#settings-search'),
  status: document.querySelector('#settings-search-status'),
  searchReferences: (query) => window.ataraxia.configuration.searchReferences(query),
  onReferencesChanged: (results) => renderConfigurationSettingReferences({
    container: settingsReferenceResults, list: settingsReferenceResultList, results, translate: localizedUi.translate,
  }),
  groups: {
    general: document.querySelector('#display-settings-details'),
    background: document.querySelector('#background-settings-details'),
    application: document.querySelector('#settings-page-application'),
    model: document.querySelector('#settings-page-model-connection'),
    media: document.querySelector('#settings-page-media-generation'),
    generation: document.querySelector('#model-generation-settings-details'),
    'model-profile': document.querySelector('#model-profile-manager'),
    tools: document.querySelector('#mcp-settings-details'),
    command: document.querySelector('#command-policy-details'),
    openapi: document.querySelector('#openapi-settings-details'),
    'web-search': document.querySelector('#web-search-settings-details'),
  },
  targets: Object.fromEntries([...['speech-generation-add', 'generated-image-jobs', 'video-edit-refresh', 'video-generation-run',
    'media-gallery-list', 'audio-gallery-list', 'mixed-goal-example', 'remote-media-list', 'managed-media-asset',
    'gui-background-add-folder', 'gui-theme-select', 'gui-font-family', 'gui-font-scale', 'gui-conversation-width', 'koboldcpp-build-request', 'model-profile-select',
    'model-profile-host', 'model-profile-port', 'model-profile-protocol', 'model-profile-name', 'model-profile-model-id',
    'model-profile-generate-path', 'model-profile-token-path', 'model-profile-embedding-id', 'model-profile-embedding-path',
    'model-profile-test-connection', 'core-workflow-enabled', 'mcp-prompts-open', 'mcp-resources-open', 'command-policy-json',
    'openapi-server-select', 'openapi-credential-scheme', 'openapi-credential-secret', 'openapi-operation-arguments']
    .map((id) => [id, document.getElementById(id)]),
    ...[...document.querySelectorAll('[data-config-path], #model-parameter-editor input, #model-parameter-editor select, #model-parameter-editor textarea')]
      .filter(control => control.id).map((control) => [control.id, control])]),
  scrollContainer: document.scrollingElement,
  getNavigationState: () => ({ page: document.querySelector('#settings-navigation [aria-selected="true"]')?.dataset.settingsPage,
    subpage: document.querySelector('[data-settings-subpage-button][aria-current="page"]')?.dataset.settingsSubpageButton }),
  restoreNavigationState: (state) => { if (state?.page) selectSettingsPage(state.page, false, state.subpage); },
  requestFrame: (callback) => scheduleSettingsFrame(callback, {
    requestFrame: (run) => window.requestAnimationFrame(run),
    schedule: (run, delay) => window.setTimeout(run, delay),
    cancel: (timer) => window.clearTimeout(timer),
  }),
  translate: localizedUi.translate,
  reduceMotion: () => guiDisplaySettings.reduceMotion,
  onGroupSelected: (group) => {
    if (group === 'application') document.querySelectorAll('#settings-page-application details').forEach((details) => { details.open = true; });
    const page = ({ general: 'display', background: 'background', application: 'application', model: 'model-connection', media: 'media-generation', generation: 'generation', 'model-profile': 'model-connection',
      tools: 'mcp', command: 'command-policy', openapi: 'openapi', 'web-search': 'web-search' })[group] ?? 'display';
    const target = document.getElementById(resolveSettingsSearchTarget(settingsSearch.value) ?? '');
    const targetPage = target?.closest('[data-settings-content]')?.dataset.settingsContent;
    selectSettingsPage(targetPage ?? page, false, target?.closest('[data-settings-subpage]')?.dataset.settingsSubpage
      ?? (group === 'model-profile' || group === 'model' ? 'connection' : undefined));
    localRuntimeSettings.reveal(target);
  },
});
const quickRequestPicker = document.querySelector('#quick-request-picker');
const quickRequestVariablesDialog = document.querySelector('#quick-request-variables-dialog');
connectDialogFocusReturn(quickRequestVariablesDialog, () => conversationRequest);
const quickRequestVariablesForm = document.querySelector('#quick-request-variables-form');
const quickRequestVariableFields = document.querySelector('#quick-request-variable-fields');
const quickRequestVariablesCancel = document.querySelector('#quick-request-variables-cancel');
const conversationImportChoiceDialog = document.querySelector('#conversation-import-choice-dialog');
const conversationImportChoiceForm = document.querySelector('#conversation-import-choice-form');
let conversationImportChoiceRevision = 0;
const conversationImportChoiceOptions = document.querySelector('#conversation-import-choice-options');
const conversationImportChoiceStatus = document.querySelector('#conversation-import-choice-status');
const conversationImportChoiceCancel = document.querySelector('#conversation-import-choice-cancel');
const promptComponentImportDialog = document.querySelector('#prompt-component-import-dialog');
const promptComponentImportForm = document.querySelector('#prompt-component-import-form');
const promptComponentImportJson = document.querySelector('#prompt-component-import-json');
const promptComponentEditor = connectTextCatalogEditor({ json: promptComponentImportJson, kind: 'components', translate });
const promptComponentImportSummary = document.querySelector('#prompt-component-import-summary');
const promptComponentImportStatus = document.querySelector('#prompt-component-import-status');
const promptComponentImportCancel = document.querySelector('#prompt-component-import-cancel');
const promptComponentImportSave = document.querySelector('#prompt-component-import-save');
const promptVersionDialog = document.querySelector('#prompt-version-dialog');
const promptVersionForm = document.querySelector('#prompt-version-form');
const promptVersionTarget = document.querySelector('#prompt-version-target');
const promptVersionName = document.querySelector('#prompt-version-name');
const promptVersionSave = document.querySelector('#prompt-version-save');
const promptVersionSelect = document.querySelector('#prompt-version-select');
const promptVersionConfirmOverwrite = document.querySelector('#prompt-version-confirm-overwrite');
const promptVersionStatus = document.querySelector('#prompt-version-status');
const promptVersionClose = document.querySelector('#prompt-version-close');
const promptVersionRestore = document.querySelector('#prompt-version-restore');
const promptVersionImport = document.querySelector('#prompt-version-import');
const promptVersionImportSelect = document.querySelector('#prompt-version-import-select');
const promptVersionImportPreview = document.querySelector('#prompt-version-import-preview');
const promptVersionImportSave = document.querySelector('#prompt-version-import-save');
const personalMemoryInsertButton = document.querySelector('#personal-memory-insert');
const personalMemoryManageDialog = document.querySelector('#personal-memory-manage-dialog');
let personalMemoryManageFocusTarget;
connectDialogFocusReturn(personalMemoryManageDialog, () => personalMemoryManageFocusTarget);
const personalMemoryManageForm = document.querySelector('#personal-memory-manage-form');
const personalMemoryCatalogJson = document.querySelector('#personal-memory-catalog-json');
const personalMemoryManageStatus = document.querySelector('#personal-memory-manage-status');
const personalMemoryManageCancel = document.querySelector('#personal-memory-manage-cancel');
const personalMemoryManageSave = document.querySelector('#personal-memory-manage-save');
const personalMemoryInsertDialog = document.querySelector('#personal-memory-insert-dialog');
connectDialogFocusReturn(personalMemoryInsertDialog, () => conversationRequest);
const personalMemoryInsertForm = document.querySelector('#personal-memory-insert-form');
const personalMemorySearchQuery = document.querySelector('#personal-memory-search-query');
const personalMemorySearchPath = document.querySelector('#personal-memory-search-path');
const personalMemorySearchType = document.querySelector('#personal-memory-search-type');
const personalMemoryResultSelect = document.querySelector('#personal-memory-result-select');
const personalMemoryInsertStatus = document.querySelector('#personal-memory-insert-status');
const personalMemoryInsertCancel = document.querySelector('#personal-memory-insert-cancel');
const personalMemoryInsertConfirm = document.querySelector('#personal-memory-insert-confirm');
const mstyImportDialog = document.querySelector('#msty-import-dialog');
const mstyImportForm = document.querySelector('#msty-import-form');
const mstyImportJson = document.querySelector('#msty-import-json');
const mstyImportSummary = document.querySelector('#msty-import-summary');
const mstyImportStatus = document.querySelector('#msty-import-status');
const mstyImportCancel = document.querySelector('#msty-import-cancel');
const mstyImportSave = document.querySelector('#msty-import-save');
const knowledgeNoteImportDialog = document.querySelector('#knowledge-note-import-dialog');
const knowledgeNoteImportForm = document.querySelector('#knowledge-note-import-form');
const knowledgeNoteImportJson = document.querySelector('#knowledge-note-import-json');
const knowledgeNoteImportSummary = document.querySelector('#knowledge-note-import-summary');
const knowledgeNoteImportStatus = document.querySelector('#knowledge-note-import-status');
const knowledgeNoteImportCancel = document.querySelector('#knowledge-note-import-cancel');
const knowledgeNoteImportSave = document.querySelector('#knowledge-note-import-save');
const modelSettingsForm = document.querySelector('#model-settings-form');
const modelProfileSelect = document.querySelector('#model-profile-select');
const modelThinkingEnabled = document.querySelector('#model-thinking-enabled');
const modelRequestParameters = document.querySelector('#model-request-parameters');
function readModelParameterValues() { return modelParameterFields.read(JSON.parse(modelRequestParameters.value || '{}')); }
const modelParameterEditor = createModelParameterEditorState();
let modelParameterInputValid = true;
function syncModelParameterValues() {
  let values;
  try {
    values = modelParameterFields.read();
    modelParameterInputValid = true;
  } catch {
    modelParameterInputValid = false;
    updateModelParameterPresetActions();
    return;
  }
  modelRequestParameters.value = JSON.stringify(values);
  modelParameterEditor.change(values);
  updateModelParameterPresetActions();
}
document.querySelector('#model-parameter-grid').addEventListener('input', syncModelParameterValues);
document.querySelector('#model-parameter-stop').addEventListener('input', syncModelParameterValues);
const modelSettingsSave = document.querySelector('#model-settings-save');
const modelConnectionSettingsSave = document.querySelector('#model-settings-save-connection');
const modelSettingsStatus = document.querySelector('#model-settings-status');
const diagnosticObjective = document.querySelector('#model-diagnostic-objective');
const diagnosticRun = document.querySelector('#model-diagnostic-run');
const diagnosticGpu = document.querySelector('#model-diagnostic-gpu');
const diagnosticDraft = document.querySelector('#model-diagnostic-draft');
const diagnosticStatus = document.querySelector('#model-diagnostic-status');
const diagnosticResults = document.querySelector('#model-diagnostic-results');
const trialRun = document.querySelector('#model-trial-run');
const trialCancel = document.querySelector('#model-trial-cancel');
const trialResult = document.querySelector('#model-trial-result');
let diagnosticProposal;
function clearDiagnosticProposal() {
  diagnosticProposal = undefined; diagnosticDraft.disabled = true; diagnosticResults.replaceChildren();
  trialRun.disabled = true; trialResult.textContent = '';
}
diagnosticObjective.addEventListener('change', clearDiagnosticProposal);
async function runModelDiagnostics(includeGpu = false) {
  clearDiagnosticProposal(); diagnosticRun.disabled = true; diagnosticGpu.disabled = true;
  const objective = diagnosticObjective.value;
  try {
    const result = await window.ataraxia.models.diagnoseSettings(objective, includeGpu ? { includeGpu: true } : undefined);
    if (diagnosticObjective.value !== objective) return;
    diagnosticProposal = result;
    const memory = result.observation.free_bytes;
    diagnosticStatus.textContent = translate('診断結果は推定です。GPU容量は未検出です。設定は変更していません。')
      + (result.capability_evidence?.model_limits === 'unknown' ? ' ' + translate('対応項目は接続契約に基づきます。モデル固有の上限は未確認です。') : '')
      + (memory === null ? '' : ` RAM: ${(memory / 1024 ** 3).toFixed(1)} GiB`)
      + (result.observation.available_threads === null ? '' : ` CPU: ${result.observation.available_threads}`)
      + (result.gpu_inventory?.status === 'complete' ? ` GPU: ${result.gpu_inventory.device_count}` : '');
    for (const change of result.changes) {
      const item = document.createElement('li');
      item.textContent = formatUi`${change.name}: ${change.current} → ${change.value}（${translate(change.reason)} ${translate(change.effect)}）`;
      diagnosticResults.append(item);
    }
    for (const suggestion of result.runtime_suggestions ?? []) {
      const item = document.createElement('li');
      item.textContent = formatUi`${suggestion.name}: ${suggestion.current} → ${suggestion.value}（${translate(suggestion.reason)} ${translate(suggestion.effect)}）`;
      diagnosticResults.append(item);
    }
    diagnosticDraft.disabled = !result.changes.length;
    trialRun.disabled = !result.changes.some(change => change.name !== 'context_size');
  } catch { setPersistentOperationFeedback(diagnosticStatus, translate('設定を診断できませんでした。')); }
  finally { diagnosticRun.disabled = false; diagnosticGpu.disabled = false; }
}
diagnosticRun.addEventListener('click', () => runModelDiagnostics());
diagnosticGpu.addEventListener('click', () => runModelDiagnostics(true));
trialRun.addEventListener('click', async () => {
  if (!diagnosticProposal) return;
  const candidate = Object.fromEntries(diagnosticProposal.changes.filter(change => change.name !== 'context_size')
    .map(change => [change.name, change.value]));
  trialRun.disabled = true; trialCancel.disabled = false;
  try {
    const result = await window.ataraxia.models.runSettingsTrial(candidate);
    trialResult.textContent = JSON.stringify(result, null, 2);
  } catch { trialResult.textContent = translate('比較は中止されたか、実行できませんでした。設定は変更していません。'); }
  finally { trialCancel.disabled = true; trialRun.disabled = !diagnosticProposal; }
});
trialCancel.addEventListener('click', () => { void window.ataraxia.models.cancelSettingsTrial(); });
diagnosticDraft.addEventListener('click', () => {
  if (!diagnosticProposal) return;
  const current = readModelParameterValues();
  if (diagnosticProposal.changes.some(change => current[change.name] !== change.current)) {
    clearDiagnosticProposal(); setPersistentOperationFeedback(diagnosticStatus, translate('設定が変更されたか、保存できませんでした。')); return;
  }
  for (const change of diagnosticProposal.changes) current[change.name] = change.value;
  modelParameterFields.render(current); syncModelParameterValues(); clearDiagnosticProposal();
});
const scopedLevel = document.querySelector('#model-scoped-level');
const scopedJson = document.querySelector('#model-scoped-json');
const scopedEffective = document.querySelector('#model-scoped-effective');
const scopedStatus = document.querySelector('#model-scoped-status');
const scopedSave = document.querySelector('#model-scoped-save');
const scopedClear = document.querySelector('#model-scoped-clear');
const scopedEditor = connectScopedModelEditor({
  container: document.querySelector('#model-scoped-fields'), json: scopedJson, translate,
});
scopedJson.addEventListener('input', scopedEditor.sync);
let scopedSnapshot;
const nextRequestParameters = new Map();
const scopedKey = context => JSON.stringify(context);
const scopedContext = () => selectedSession ? { project: selectedSession.projectName, session: selectedSession.id } : null;
function resetScopedEditor() {
  scopedSnapshot = undefined; scopedJson.disabled = true; scopedSave.disabled = true; scopedClear.disabled = true;
  scopedEditor.load({}); scopedJson.value = ''; scopedEffective.textContent = ''; scopedStatus.textContent = '';
  document.querySelector('#model-scoped-fields').hidden = true;
}
async function loadScopedEditor() {
  resetScopedEditor();
  const context = scopedContext(), scope = scopedLevel.value;
  if (!context) { scopedStatus.textContent = translate('セッションを選択してください。'); return; }
  try {
    const result = await window.ataraxia.models.getScopedParameters({ ...context, request: nextRequestParameters.get(scopedKey(context)) ?? {} });
    if (JSON.stringify(context) !== JSON.stringify(scopedContext()) || scope !== scopedLevel.value) return;
    const value = scope === 'request' ? nextRequestParameters.get(scopedKey(context)) ?? {} : result[scope];
    scopedSnapshot = { context, scope, expected: value };
    scopedEditor.load(value, result.sources);
    document.querySelector('#model-scoped-fields').hidden = false;
    scopedEffective.textContent = JSON.stringify({ effective: result.effective, sources: result.sources }, null, 2);
    scopedJson.disabled = false; scopedSave.disabled = false; scopedClear.disabled = false;
  } catch { setPersistentOperationFeedback(scopedStatus, translate('設定を読み込めませんでした。')); }
}
async function saveScopedEditor(clear) {
  const snapshot = scopedSnapshot;
  if (!snapshot || JSON.stringify(snapshot.context) !== JSON.stringify(scopedContext()) || snapshot.scope !== scopedLevel.value) {
    resetScopedEditor(); return;
  }
  scopedSave.disabled = true; scopedClear.disabled = true;
  try {
    const value = clear ? null : scopedEditor.read();
    if (snapshot.scope === 'request') {
      if (value !== null) {
        if (!value || typeof value !== 'object' || Array.isArray(value)
            || Object.keys(value).some(key => !Object.hasOwn(MODEL_REQUEST_PARAMETER_RULES, key))) throw new TypeError();
        validateModelRequestParameters(value);
        await window.ataraxia.models.getScopedParameters({ ...snapshot.context, request: value });
        if (JSON.stringify(snapshot.context) !== JSON.stringify(scopedContext()) || snapshot.scope !== scopedLevel.value) return;
        nextRequestParameters.set(scopedKey(snapshot.context), value);
      } else nextRequestParameters.delete(scopedKey(snapshot.context));
    } else await window.ataraxia.models.setScopedParameters({ ...snapshot.context, scope: snapshot.scope, expected: snapshot.expected, value });
    await loadScopedEditor();
    scopedStatus.textContent = translate('設定を保存しました。');
  } catch {
    setPersistentOperationFeedback(scopedStatus, translate('設定が変更されたか、保存できませんでした。'));
    scopedSave.disabled = false; scopedClear.disabled = false;
  }
}
scopedLevel.addEventListener('change', resetScopedEditor);
document.querySelector('#model-scoped-load').addEventListener('click', () => void loadScopedEditor());
scopedSave.addEventListener('click', () => void saveScopedEditor(false));
scopedClear.addEventListener('click', () => void saveScopedEditor(true));
const koboldCppModelFileCurrent = document.querySelector('#koboldcpp-model-file-current');
const koboldCppModelFileList = document.querySelector('#koboldcpp-model-file-list');
const koboldCppTranscriptionModelCurrent = document.querySelector('#koboldcpp-transcription-model-current');
const koboldCppTranscriptionModelList = document.querySelector('#koboldcpp-transcription-model-list');
const koboldCppEmbeddingModelCurrent = document.querySelector('#koboldcpp-embedding-model-current');
const koboldCppEmbeddingModelList = document.querySelector('#koboldcpp-embedding-model-list');
const modelControls = [
  { kind: 'main', id: 'model-file', field: 'model_file', directories: 'model_directories', selector: koboldCppModelFileList },
  { kind: 'transcription', id: 'transcription-model', field: 'transcription_model_file', directories: 'transcription_model_directories', selector: koboldCppTranscriptionModelList },
  { kind: 'embedding', id: 'embedding-model', field: 'embedding_model_file', directories: 'embedding_model_directories', selector: koboldCppEmbeddingModelList },
].map((control) => ({ ...control, add: document.querySelector('#koboldcpp-' + control.id + '-directory-add'),
  refresh: document.querySelector('#koboldcpp-' + control.id + '-refresh'),
  list: document.querySelector('[data-model-directory-list="' + control.kind + '"]') }));
const modelInventoryRefreshSequence = new Map();
const koboldcppBuildRequest = document.querySelector('#koboldcpp-build-request');
const koboldcppBuildDetect = document.querySelector('#koboldcpp-build-detect');
const koboldcppInstall = document.querySelector('#koboldcpp-install');
const koboldcppBuildStatus = document.querySelector('#koboldcpp-build-status');
const koboldcppToggle = document.querySelector('#koboldcpp-toggle');
let koboldcppAction = 'start';
let koboldcppActionRevision = 0;
const koboldcppProcessStatus = document.querySelector('#koboldcpp-process-status');
const koboldcppConnectionIndicator = document.querySelector('#koboldcpp-connection-indicator');
const koboldcppProcessStatusText = document.querySelector('#koboldcpp-process-status-text');
const koboldcppOpenLogs = document.querySelector('#koboldcpp-open-logs');
const koboldcppLogsStatus = document.querySelector('#koboldcpp-logs-status');
const modelParameterPresetSelect = document.querySelector('#model-parameter-preset-select');
const modelParameterPresetApply = document.querySelector('#model-parameter-preset-apply');
const modelParameterPresetName = document.querySelector('#model-parameter-preset-name');
const modelParameterPresetCreate = document.querySelector('#model-parameter-preset-create');
const modelParameterPresetSave = document.querySelector('#model-parameter-preset-save');
const modelParameterPresetRename = document.querySelector('#model-parameter-preset-rename');
const modelParameterPresetDelete = document.querySelector('#model-parameter-preset-delete');
const modelParameterPresetDeleteDialog = document.querySelector('#model-parameter-preset-delete-dialog');
let restoreModelParameterPresetSelectionFocus = false;
const modelParameterPresetDeleteMessage = document.querySelector('#model-parameter-preset-delete-message');
const modelParameterPresetDeleteCancel = document.querySelector('#model-parameter-preset-delete-cancel');
const modelParameterPresetDeleteConfirm = document.querySelector('#model-parameter-preset-delete-confirm');
const modelParameterPresetDeleteStatus = document.querySelector('#model-parameter-preset-delete-status');
const modelParameterPresetImport = document.querySelector('#model-parameter-preset-import');
const modelParameterPresetImportDialog = document.querySelector('#model-parameter-preset-import-dialog');
const modelParameterPresetImportMessage = document.querySelector('#model-parameter-preset-import-message');
const modelParameterPresetImportReview = document.querySelector('#model-parameter-preset-import-review');
const modelParameterPresetImportCancel = document.querySelector('#model-parameter-preset-import-cancel');
const modelParameterPresetImportConfirm = document.querySelector('#model-parameter-preset-import-confirm');
let modelParameterPresetImportReviewId = '';
let modelParameterPresetCatalog = { presets: [], active_preset_id: '' };
let renderedModelParameterPresetActiveId = '';
const modelProfileEditorForm = document.querySelector('#model-profile-editor-form');
const modelProfileManageSelect = modelProfileSelect;
const modelProfileName = document.querySelector('#model-profile-name');
const modelProfileHost = document.querySelector('#model-profile-host');
const modelProfilePort = document.querySelector('#model-profile-port');
const modelProfileProtocol = document.querySelector('#model-profile-protocol');
const modelProfileLocalBackend = document.querySelector('#model-profile-local-backend');
modelProfileLocalBackend.addEventListener('change', () => {
  const previousProtocol = modelProfileProtocol.value;
  if (modelProfileLocalBackend.value === 'koboldcpp') modelProfileProtocol.value = 'koboldcpp';
  if (modelProfileLocalBackend.value === 'llama-cpp') modelProfileProtocol.value = 'openai-chat-completions';
  if (previousProtocol !== modelProfileProtocol.value) {
    const llama = modelProfileLocalBackend.value === 'llama-cpp';
    modelProfileTokenFormat.value = llama ? 'llama-cpp' : 'messages';
    modelProfileTokenPath.value = llama ? '/tokenize' : '/api/extra/tokencount';
    modelProfileTokenField.value = llama ? 'tokens' : 'value';
  }
});
modelProfileProtocol.addEventListener('change', () => {
  if ((modelProfileLocalBackend.value === 'koboldcpp' && modelProfileProtocol.value !== 'koboldcpp')
      || (modelProfileLocalBackend.value === 'llama-cpp' && modelProfileProtocol.value !== 'openai-chat-completions')) {
    modelProfileLocalBackend.value = 'external';
  }
});
const modelProfileModelId = document.querySelector('#model-profile-model-id');
const modelProfileGeneratePath = document.querySelector('#model-profile-generate-path');
const modelProfileTokenPath = document.querySelector('#model-profile-token-path');
const modelProfileTokenFormat = document.querySelector('#model-profile-token-format');
const modelProfileTokenField = document.querySelector('#model-profile-token-field');
const modelProfileEmbeddingId = document.querySelector('#model-profile-embedding-id');
const modelProfileEmbeddingPath = document.querySelector('#model-profile-embedding-path');
const modelProfileMediaTypes = document.querySelector('#model-profile-media-types');
const modelProfileNew = document.querySelector('#model-profile-new');
const modelProfileSave = document.querySelector('#model-profile-save');
const modelProfileDelete = document.querySelector('#model-profile-delete');
const modelProfileTestConnection = document.querySelector('#model-profile-test-connection');
const modelProfileStatus = document.querySelector('#model-profile-status');
const modelProfileDeleteDialog = document.querySelector('#model-profile-delete-dialog');
const modelProfileDeleteMessage = document.querySelector('#model-profile-delete-message');
const modelProfileDeleteStatus = document.querySelector('#model-profile-delete-status');
const modelProfileDeleteCancel = document.querySelector('#model-profile-delete-cancel');
const modelProfileDeleteConfirm = document.querySelector('#model-profile-delete-confirm');
const selectedSessionStatus = document.querySelector('#selected-session');
const selectedSessionView = createReactTextRenderer(selectedSessionStatus, reactRuntime);
selectedSessionView.update(selectedSessionStatus.textContent);
window.addEventListener('pagehide', () => selectedSessionView.dispose(), { once: true });
const conversationSessionControls = document.querySelector('#conversation-session-controls');
const sessionBranchMapOpen = document.querySelector('#session-branch-map-open');
const sessionBranchMapDialog = document.querySelector('#session-branch-map-dialog');
const sessionBranchMapList = document.querySelector('#session-branch-map-list');
const sessionBranchMapCancel = document.querySelector('#session-branch-map-cancel');
const sessionBranchMapSelect = document.querySelector('#session-branch-map-select');
const workflowStatus = document.querySelector('#workflow-status');
const conversationList = document.querySelector('#conversation-entries');
const conversationLoadEarlier = document.querySelector('#conversation-load-earlier');
const conversationLatestAction = connectConversationLatestAction({
  button: document.querySelector('#conversation-scroll-latest'), list: conversationList, panel: conversationPanel,
  windowRef: window, reduceMotion: () => guiDisplaySettings.reduceMotion,
});
const conversationForm = document.querySelector('#conversation-form');
const conversationRequest = document.querySelector('#conversation-request');
const promptInspectionEnabled = document.querySelector('#prompt-inspection-enabled');
const promptInspectionOpen = document.querySelector('#prompt-inspection-open');
const promptInspectionDialog = document.querySelector('#prompt-inspection-dialog');
const promptInspectionOutput = document.querySelector('#prompt-inspection-output');
const promptInspectionClose = document.querySelector('#prompt-inspection-close');
let promptInspectionSessionKey = '';
const requestQueuePanel = document.querySelector('#request-queue-panel');
const requestQueueStatus = document.querySelector('#request-queue-status');
const requestQueueList = document.querySelector('#request-queue-list');
const requestQueueEditDialog = document.querySelector('#request-queue-edit-dialog');
const requestQueueEditForm = document.querySelector('#request-queue-edit-form');
const requestQueueEditText = document.querySelector('#request-queue-edit-text');
const requestQueueEditStatus = document.querySelector('#request-queue-edit-status');
const requestQueueEditCancel = document.querySelector('#request-queue-edit-cancel');
let editingQueuedRequest;
const emojiPickerOpen = document.querySelector('#emoji-picker-open');
const emojiPickerDialog = document.querySelector('#emoji-picker-dialog');
const emojiPickerCategories = document.querySelector('#emoji-picker-categories');
const emojiPickerClose = document.querySelector('#emoji-picker-close');
const emojiCategoryLabels = localeData.targetLocale;
renderReactElements(emojiPickerCategories, [reactRuntime.createElement(reactRuntime.EmojiCategories, {
  categories: getEmojiCategories(), labels: emojiCategoryLabels,
  onSelect(emoji) {
    try {
      const insertion = insertCatalogEmoji(conversationRequest.value, emoji,
        conversationRequest.selectionStart, conversationRequest.selectionEnd - conversationRequest.selectionStart);
      conversationRequest.value = insertion.text;
      conversationRequest.dispatchEvent(new Event('input', { bubbles: true }));
      emojiPickerDialog.close('inserted');
      conversationRequest.focus();
      conversationRequest.setSelectionRange(insertion.selection_start, insertion.selection_start + insertion.selection_length);
    } catch {
      reportProjectOperationFailure(translate('絵文字を依頼欄へ挿入できませんでした。'));
    }
  },
})]);
connectEmojiPickerDialog({ openButton: emojiPickerOpen, dialog: emojiPickerDialog, closeButton: emojiPickerClose,
  composer: conversationRequest, firstOption: () => emojiPickerCategories.querySelector('button[data-emoji]') });
const promptAutocompleteButton = document.querySelector('#prompt-autocomplete');
const promptAutocompleteDialog = document.querySelector('#prompt-autocomplete-dialog');
const promptAutocompleteReview = document.querySelector('#prompt-autocomplete-review');
const promptAutocompleteStatus = document.querySelector('#prompt-autocomplete-status');
const promptAutocompleteCancel = document.querySelector('#prompt-autocomplete-cancel');
const promptAutocompleteAccept = document.querySelector('#prompt-autocomplete-accept');
let promptAutocompleteFocusTarget;
connectDialogFocusReturn(promptAutocompleteDialog, () => promptAutocompleteFocusTarget ?? promptAutocompleteButton);
promptAutocompleteDialog.addEventListener('close', () => { promptAutocompleteFocusTarget = undefined; });
const expandedComposerController = connectExpandedComposer({
  draft: conversationRequest,
  expandButton: document.querySelector('#expand-composer'),
  dialog: document.querySelector('#expanded-composer-dialog'),
  editor: document.querySelector('#expanded-composer-editor'),
  closeButton: document.querySelector('#expanded-composer-close'),
});
const textComparisonButton = document.querySelector('#compare-text-revision');
const textComparisonDialog = document.querySelector('#text-comparison-dialog');
const textComparisonController = connectTextComparisonDialog({ document, draft: conversationRequest, openButton: textComparisonButton,
  dialog: textComparisonDialog, proposalEditor: document.querySelector('#text-comparison-proposal'),
  compareButton: document.querySelector('#text-comparison-run'), applyButton: document.querySelector('#text-comparison-apply'),
  closeButton: document.querySelector('#text-comparison-close'), status: document.querySelector('#text-comparison-status'),
  originalResult: document.querySelector('#text-comparison-original-result'),
  proposedResult: document.querySelector('#text-comparison-proposed-result'), translate, reactRuntime });
window.addEventListener('pagehide', () => textComparisonController.dispose(), { once: true });
const conversationSubmit = document.querySelector('#conversation-submit');
let modelAvailabilityChecked = false;
const updateModelUnavailableNotice = createModelUnavailableNotice(() =>
  operationToast.notify(formatUiTranslation(localeData.targetLocale, 'gui_model_unavailable')));
let modelAvailable = false;
let refreshModelAvailability = () => {};
const sessionHistoryLoader = createSessionHistoryLoader({
  render: (conversation) => renderConversation(conversation),
  setLoading: (loading) => {
    conversationList.setAttribute('aria-busy', String(loading));
    if (loading) conversationSubmit.disabled = true;
    else updateRequestQueuePresentation();
  },
});
const conversationStop = document.querySelector('#conversation-stop');
const continueReporterButton = document.querySelector('#continue-reporter');
let reporterContinuationAvailabilityRevision = 0;
const mediaToolsFieldset = document.querySelector('#media-tools');
const mediaToolsDialog = document.querySelector('#media-tools-dialog');
const mediaToolsOpen = document.querySelector('#media-tools-open');
let workspaceMediaOperationRevision = 0;
function invalidateWorkspaceMediaOperation() {
  workspaceMediaOperationRevision += 1;
  mediaCaptionRun.disabled = false;
  mediaTranscriptionRun.disabled = false;
}
function setMediaToolsDisabled(disabled) {
  mediaToolsFieldset.disabled = disabled;
  mediaToolsOpen.disabled = disabled;
  if (disabled && mediaToolsDialog.open) { invalidateWorkspaceMediaOperation(); mediaToolsDialog.close(); }
}
mediaToolsOpen.addEventListener('click', () => {
  if (!mediaToolsFieldset.disabled) mediaToolsDialog.showModal();
});
document.querySelector('#media-session-gallery-open').addEventListener('click', async () => {
  const context = scopedContext();
  if (!context || mediaToolsFieldset.disabled) return;
  mediaToolsDialog.close();
  setPrimaryView('settings'); selectSettingsPage('media-generation', false, 'library');
  try {
    await mediaGalleryUi.showSession(context);
    document.querySelector('#media-gallery-list').focus();
  } catch {
    document.querySelector('#media-gallery-status').textContent = formatUiTranslation(localeData.targetLocale, 'gui_audio_gallery_failed');
  }
});
document.querySelector('#media-tools-close').addEventListener('click', () => {
  invalidateWorkspaceMediaOperation(); mediaToolsDialog.close();
});
mediaToolsDialog.addEventListener('cancel', invalidateWorkspaceMediaOperation);
mediaToolsDialog.addEventListener('close', () => {
  if (!mediaToolsDialog.open) invalidateWorkspaceMediaOperation();
  if (!mediaToolsOpen.disabled && mediaToolsOpen.isConnected) mediaToolsOpen.focus();
});
const draftInputSourceFieldset = document.querySelector('#draft-input-sources');
const draftInputSourceList = document.querySelector('#draft-input-source-list');
const workspaceReferenceFieldset = document.querySelector('#workspace-reference-tools');
const conversationAttachmentPick = document.querySelector('#conversation-attachment-pick');
const conversationAttachmentStatus = document.querySelector('#conversation-attachment-status');
const workspaceReferenceList = document.querySelector('#workspace-reference-list');
const workspaceReferenceStatus = document.querySelector('#workspace-reference-status');
const workspaceMediaAttachmentsFieldset = document.querySelector('#workspace-media-attachments');
const workspaceMediaAttachmentList = document.querySelector('#workspace-media-attachment-list');
const workspaceMediaAttachmentStatus = document.querySelector('#workspace-media-attachment-status');
const mediaCaptionPrompt = document.querySelector('#media-caption-prompt');
const mediaTranscriptionLanguage = document.querySelector('#media-transcription-language');
const languageSelectControllers = new Map(
  [mediaTranscriptionLanguage, document.querySelector('#config-interface-language'),
    document.querySelector('#config-user-output-language')].map((select) => [select,
    connectSearchableLanguageSelect(select, translate('一覧から言語を選択してください。'), reactRuntime)]),
);
const mediaCaptionRun = document.querySelector('#media-caption-run');
const mediaTranscriptionRun = document.querySelector('#media-transcription-run');
const mediaMicrophoneStart = document.querySelector('#media-microphone-start');
const mediaMicrophoneStop = document.querySelector('#media-microphone-stop');
const mediaMicrophoneTranscribe = document.querySelector('#media-microphone-transcribe');
const mediaToolResult = document.querySelector('#media-tool-result');
const mediaToolInsert = document.querySelector('#media-tool-insert');
const mediaToolDiscard = document.querySelector('#media-tool-discard');
const mediaToolStatus = document.querySelector('#media-tool-status');
const webSearchOpen = document.querySelector('#web-search-open');
const temporaryChatOpen = document.querySelector('#temporary-chat-open');
const workspaceArtifactPreviewDialog = document.querySelector('#workspace-artifact-preview-dialog');
const workspaceArtifactPreviewList = document.querySelector('#workspace-artifact-preview-list');
const workspaceArtifactPreviewStatus = document.querySelector('#workspace-artifact-preview-status');
const workspaceArtifactPreviewContent = document.querySelector('#workspace-artifact-preview-content');
const workspaceArtifactPreviewPath = document.querySelector('#workspace-artifact-preview-path');
const workspaceArtifactPreviewText = document.querySelector('#workspace-artifact-preview-text');
const workspaceArtifactPreviewClose = document.querySelector('#workspace-artifact-preview-close');
let pendingWorkspaceArtifactPreview;
let workspaceArtifactPreviewFocusTarget;
connectDialogFocusReturn(workspaceArtifactPreviewDialog, () => workspaceArtifactPreviewFocusTarget);
const relatedConversationSearchDialog = document.querySelector('#related-conversation-search-dialog');
const relatedConversationSearchForm = document.querySelector('#related-conversation-search-form');
const relatedConversationSearchQuery = document.querySelector('#related-conversation-search-query');
const relatedConversationSearchSubmit = document.querySelector('#related-conversation-search-submit');
const relatedConversationSearchClose = document.querySelector('#related-conversation-search-close');
const relatedConversationSearchStatus = document.querySelector('#related-conversation-search-status');
const relatedConversationSearchResults = document.querySelector('#related-conversation-search-results');
let relatedConversationSearchTarget;
let relatedConversationSearchRevision = 0;
let relatedConversationSearchReturnFocus;
connectDialogFocusReturn(relatedConversationSearchDialog, () => relatedConversationSearchDialog.open ? undefined : relatedConversationSearchReturnFocus);
function openRelatedConversationSearch(projectName, session, focusTarget) {
  if (relatedConversationSearchDialog.open) return;
  relatedConversationSearchRevision += 1;
  relatedConversationSearchReturnFocus = focusTarget;
  relatedConversationSearchTarget = { projectName, sessionId: session.id, focusTarget };
  relatedConversationSearchQuery.value = '';
  relatedConversationSearchStatus.textContent = '';
  renderReactElements(relatedConversationSearchResults, []);
  relatedConversationSearchDialog.showModal();
  relatedConversationSearchQuery.focus();
}
const sessionSummaryDialog = document.querySelector('#session-summary-dialog');
const sessionSummaryEditor = document.querySelector('#session-summary-editor');
const sessionSummaryStatus = document.querySelector('#session-summary-status');
const sessionSummaryGenerate = document.querySelector('#session-summary-generate');
const sessionSummarySave = document.querySelector('#session-summary-save');
let sessionSummaryTarget;
let sessionSummaryReturnFocus;
let sessionSummaryOperationId;
let closingSessionSummaryTarget;
let closingSessionSummaryOperationId;
let sessionSummaryRevision = 0;
connectDialogFocusReturn(sessionSummaryDialog, () => sessionSummaryReturnFocus?.focusTarget);
async function openSessionSummary(projectName, session, focusTarget) {
  if (sessionSummaryDialog.open) return;
  sessionSummaryReturnFocus = { focusTarget };
  const target = { projectName, sessionId: session.id, focusTarget };
  sessionSummaryTarget = target;
  sessionSummaryStatus.textContent = '';
  try {
    const state = await window.ataraxia.sessions.getSummary(projectName, session.id);
    if (sessionSummaryTarget !== target) return;
    sessionSummaryEditor.value = state.summary;
    sessionSummaryDialog.showModal();
    sessionSummaryEditor.focus();
  } catch {
    if (sessionSummaryTarget !== target) return;
    sessionSummaryTarget = undefined;
    reportProjectOperationFailure(translate('セッション要約を読み込めませんでした。'));
  }
}
function closeSessionSummary(returnValue) {
  closingSessionSummaryTarget = sessionSummaryTarget;
  closingSessionSummaryOperationId = sessionSummaryOperationId;
  sessionSummaryDialog.close(returnValue);
}
document.querySelector('#session-summary-close').addEventListener('click', () => closeSessionSummary('cancelled'));
sessionSummaryDialog.addEventListener('cancel', () => {
  closingSessionSummaryTarget = sessionSummaryTarget;
  closingSessionSummaryOperationId = sessionSummaryOperationId;
});
sessionSummaryDialog.addEventListener('close', () => {
  const closedTarget = closingSessionSummaryTarget;
  const closedOperationId = closingSessionSummaryOperationId;
  closingSessionSummaryTarget = undefined;
  closingSessionSummaryOperationId = undefined;
  if (sessionSummaryTarget === closedTarget) {
    sessionSummaryRevision += 1;
    if (closedOperationId) void window.ataraxia.sessions.cancelSummary(closedOperationId).catch(() => {});
    sessionSummaryOperationId = undefined;
    sessionSummaryTarget = undefined;
    const returnTarget = sessionSummaryReturnFocus;
    setTimeout(() => { if (sessionSummaryReturnFocus === returnTarget) sessionSummaryReturnFocus = undefined; }, DIALOG_FOCUS_RELEASE_DELAY_MS);
    sessionSummaryGenerate.disabled = false;
    sessionSummarySave.disabled = false;
  }
});
sessionSummaryGenerate.addEventListener('click', async () => {
  if (!sessionSummaryTarget || sessionSummaryOperationId) return;
  const target = sessionSummaryTarget;
  const revision = ++sessionSummaryRevision;
  const operationId = crypto.randomUUID();
  sessionSummaryOperationId = operationId;
  sessionSummaryGenerate.disabled = true;
  sessionSummarySave.disabled = true;
  sessionSummaryStatus.textContent = translate('セッション要約を生成中…');
  try {
    const result = await window.ataraxia.sessions.generateSummary(operationId, target.projectName, target.sessionId);
    if (!sessionSummaryDialog.open || revision !== sessionSummaryRevision) return;
    sessionSummaryEditor.value = result.summary;
    sessionSummaryStatus.textContent = translate('生成結果を確認し、必要に応じて編集してから保存してください。');
  } catch (error) {
    if (window.ataraxiaGuiSmoke) console.info('GUI smoke Session summary generation error:', error?.message ?? String(error));
    if (sessionSummaryDialog.open && revision === sessionSummaryRevision) setPersistentOperationFeedback(sessionSummaryStatus, translate('セッション要約を生成できませんでした。'));
  } finally {
    if (sessionSummaryOperationId === operationId) sessionSummaryOperationId = undefined;
    if (sessionSummaryDialog.open && revision === sessionSummaryRevision) {
      sessionSummaryGenerate.disabled = false;
      sessionSummarySave.disabled = false;
    }
  }
});
sessionSummarySave.addEventListener('click', async () => {
  if (!sessionSummaryTarget || sessionSummaryOperationId) return;
  const target = sessionSummaryTarget;
  sessionSummarySave.disabled = true;
  try {
    const state = await window.ataraxia.sessions.saveSummary(target.projectName, target.sessionId, sessionSummaryEditor.value);
    closeSessionSummary('saved');
    projectStatus.textContent = formatUi`セッション要約を保存しました。以前の版 ${state.history.length} 件を保持しています。`;
  } catch { setPersistentOperationFeedback(sessionSummaryStatus, translate('セッション要約を保存できませんでした。')); }
  finally { sessionSummarySave.disabled = false; }
});
async function restorePreviousSessionSummary(projectName, session, trigger) {
  trigger.disabled = true;
  try {
    const current = await window.ataraxia.sessions.getSummary(projectName, session.id);
    if (current.history.length === 0) {
      projectStatus.textContent = translate('戻せる以前の要約はありません。');
      return;
    }
    const state = await window.ataraxia.sessions.restorePreviousSummary(projectName, session.id);
    projectStatus.textContent = formatUi`直前の要約へ戻しました。以前の版 ${state.history.length} 件が残っています。`;
  } catch {
    reportProjectOperationFailure(translate('セッション要約を復元できませんでした。'));
  } finally { trigger.disabled = false; trigger.focus(); }
}
let relatedConversationSearchOperationId;
function invalidateRelatedConversationSearch() {
  relatedConversationSearchRevision += 1;
  const operationId = relatedConversationSearchOperationId;
  relatedConversationSearchOperationId = undefined;
  if (operationId) window.ataraxia.conversation.cancelRelatedSearch(operationId).catch(() => {});
  relatedConversationSearchTarget = undefined;
  relatedConversationSearchSubmit.disabled = false;
}
function closeRelatedConversationSearch() {
  invalidateRelatedConversationSearch();
  if (relatedConversationSearchDialog.open) relatedConversationSearchDialog.close('cancelled');
}
relatedConversationSearchClose.addEventListener('click', closeRelatedConversationSearch);
relatedConversationSearchDialog.addEventListener('cancel', (event) => {
  event.preventDefault();
  closeRelatedConversationSearch();
});
relatedConversationSearchDialog.addEventListener('close', () => {
  if (relatedConversationSearchDialog.open) return;
  if (relatedConversationSearchTarget || relatedConversationSearchOperationId) invalidateRelatedConversationSearch();
});
relatedConversationSearchForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!relatedConversationSearchTarget || !relatedConversationSearchForm.reportValidity()) return;
  const query = relatedConversationSearchQuery.value.trim();
  if (!query) return;
  const target = relatedConversationSearchTarget;
  const revision = ++relatedConversationSearchRevision;
  const operationId = crypto.randomUUID();
  relatedConversationSearchOperationId = operationId;
  relatedConversationSearchSubmit.disabled = true;
  relatedConversationSearchStatus.textContent = translate('意味検索中…');
  renderReactElements(relatedConversationSearchResults, []);
  try {
    const result = await window.ataraxia.conversation.searchRelated(operationId, target.projectName, target.sessionId, query);
    if (!relatedConversationSearchDialog.open || revision !== relatedConversationSearchRevision) return;
    if (result.status === 'embedding-unavailable') {
      relatedConversationSearchStatus.textContent = translate('Embedding modelが未設定です。モデル設定でローカルEmbeddingを選択してください。');
      return;
    }
    if (!result.results.length) {
      relatedConversationSearchStatus.textContent = translate('関連する会話は見つかりませんでした。');
      return;
    }
    renderReactElements(relatedConversationSearchResults, reactRuntime.createRelatedResultRows(result.results, (entry) => {
      const parsed = Date.parse(entry.timestamp);
      return formatUi`${Number.isFinite(parsed) ? new Date(parsed).toLocaleString() : translate('日時不明')}（${translate('類似度')}：${(entry.similarity * 100).toFixed(0)}%）`;
    }));
    relatedConversationSearchStatus.textContent = formatUiTranslation(localeData.targetLocale, 'gui_related_conversation_results', result.results.length);
  } catch {
    if (relatedConversationSearchDialog.open && revision === relatedConversationSearchRevision) {
      setPersistentOperationFeedback(relatedConversationSearchStatus, translate('関連する会話を検索できませんでした。ローカルEmbedding接続を確認してください。'));
    }
  } finally {
    if (relatedConversationSearchOperationId === operationId) relatedConversationSearchOperationId = undefined;
    if (relatedConversationSearchDialog.open && revision === relatedConversationSearchRevision) relatedConversationSearchSubmit.disabled = false;
  }
});
const responseRefinementDialog = document.querySelector('#response-refinement-dialog');
const modelComparisonDialog = document.querySelector('#model-comparison-dialog');
const modelComparisonProfiles = document.querySelector('#model-comparison-profiles');
const modelComparisonStatus = document.querySelector('#model-comparison-status');
const modelComparisonCancel = document.querySelector('#model-comparison-cancel');
const modelComparisonRun = document.querySelector('#model-comparison-run');
let pendingModelComparison;
let modelComparisonOpenRevision = 0;
let modelComparisonFocusRequestId;
const resolveModelComparisonFocus = () => modelComparisonFocusRequestId
  ? conversationList.querySelector(`[data-compare-models-request-id="${CSS.escape(modelComparisonFocusRequestId)}"]`) : null;
connectDialogFocusReturn(modelComparisonDialog, resolveModelComparisonFocus);
const responseRefinementForm = document.querySelector('#response-refinement-form');
const responseRefinementInstruction = document.querySelector('#response-refinement-instruction');
const responseRefinementTemplate = document.querySelector('#response-refinement-template');
const refinementManager = document.querySelector('#response-refinement-manager');
const refinementCatalog = document.querySelector('#response-refinement-catalog');
const refinementManagerForm = document.querySelector('#response-refinement-manager-form');
const refinementManagerSave = document.querySelector('#response-refinement-manager-save');
const refinementManagerStatus = document.querySelector('#response-refinement-manager-status');
let refinementTemplates = [];
let refinementManagerTarget;
const responseRefinementGenerate = document.querySelector('#response-refinement-generate');
const responseRefinementPreview = document.querySelector('#response-refinement-preview');
const responseRefinementText = document.querySelector('#response-refinement-text');
const responseRefinementAccept = document.querySelector('#response-refinement-accept');
const responseRefinementCancel = document.querySelector('#response-refinement-cancel');
const responseRefinementStatus = document.querySelector('#response-refinement-status');
const messageTranslationDialog = document.querySelector('#message-translation-dialog');
const messageTranslationLanguage = document.querySelector('#message-translation-language');
messageTranslationLanguage.dataset.selectionError = translate('一覧から言語を選択してください。');
const messageTranslationLanguages = initializeLanguageSelection(messageTranslationLanguage,
  document.querySelector('#message-translation-languages'), localeData.language, reactRuntime);
window.addEventListener('pagehide', () => {
  for (const controller of languageSelectControllers.values()) controller.dispose();
  messageTranslationLanguages.dispose();
}, { once: true });
const messageTranslationSource = document.querySelector('#message-translation-source');
const messageTranslationResult = document.querySelector('#message-translation-result');
const messageTranslationText = document.querySelector('#message-translation-text');
const messageTranslationStatus = document.querySelector('#message-translation-status');
const messageTranslationSubmit = document.querySelector('#message-translation-submit');
const messageTranslationCancel = document.querySelector('#message-translation-cancel');
messageTranslationLanguage.addEventListener('input', () => {
  messageTranslationSubmit.disabled = !messageTranslationLanguages.validate();
});
const commandApprovalSection = document.querySelector('#command-approval-section');
const commandApprovalDialog = document.querySelector('#command-approval-dialog');
const commandApprovalForm = document.querySelector('#command-approval-form');
const commandApprovalList = document.querySelector('#command-approval-list');
const commandApprovalOptions = document.querySelector('#command-approval-options');
const commandApprovalSave = document.querySelector('#command-approval-save');
const commandApprovalStatus = document.querySelector('#command-approval-status');
let commandApprovalFocusTarget;
let commandApprovalRecovery;
connectDialogFocusReturn(commandApprovalDialog, () => commandApprovalFocusTarget);
const commandPolicyForm = document.querySelector('#command-policy-form');
const commandPolicyJson = document.querySelector('#command-policy-json');
const commandPolicySave = document.querySelector('#command-policy-save');
const commandPolicyStatus = document.querySelector('#command-policy-status');
const commandPolicyEditor = connectCommandPolicyEditor({
  container: document.querySelector('#command-policy-rules'), json: commandPolicyJson,
  add: document.querySelector('#command-policy-add'), translate,
});
document.querySelector('#command-policy-add').addEventListener('click', commandPolicyEditor.addRule);
let selectedSession;
let temporarySessionView;
let sessionSelectionRevision = 0;
let commandApprovalRefreshRevision = 0;
let commandApprovalTarget;
const activeWorkflowSessionKeys = new Set();
const activeWorkflowOperations = new Map();
const lastInputUsageBySession = new Map();
const activeWorkflowSubmittedBodies = new Map();
const conversationMediaJobs = new Map();
function renderConversationMedia(key) {
  const existing = conversationList.querySelector('.conversation-media-progress-row');
  const jobs = conversationMediaJobs.get(key);
  if (!jobs?.size) {
    if (existing) { disposeReactLists(root => root === existing); existing.remove(); }
    return;
  }
  const row = existing ?? document.createElement('li');
  row.className = 'conversation-media-progress-row';
  const context = selectedSession && { project: selectedSession.projectName, session: selectedSession.id };
  const operation = activeWorkflowOperations.get(key);
  renderReactElements(row, [reactRuntime.createElement(reactRuntime.ConversationMediaProgress, {
    jobs: [...jobs.values()].sort((a, b) => a.index - b.index), translate,
    onCancel: operation ? async index => {
      if (await window.ataraxia.conversation.cancelMediaJob(operation.id, index)) {
        const job = jobs.get(index);
        if (job && ['queued', 'running'].includes(job.status)) jobs.set(index, { ...job, status: 'cancelling' });
        if (selectedSession && sessionKey(selectedSession) === key) renderConversationMedia(key);
      }
    } : undefined, onOpen: async reference => {
      if (!context) return;
      setPrimaryView('settings'); selectSettingsPage('media-generation', false, 'library');
      await mediaGalleryUi.showSession(context);
      const list = document.querySelector('#media-gallery-list');
      const option = [...list.options].find(item => item.value.endsWith(':' + reference.id));
      if (option) { list.value = option.value; list.dispatchEvent(new Event('change', { bubbles: true })); }
      list.focus();
    }
  })]);
  if (!existing) conversationList.append(row);
}
function renderReactWorkflowProgress(item, progress) {
  const roles = item.querySelector('.conversation-pending-workflow-roles');
  const currentExpanded = roles ? [...roles.children].map((child) => child.open) : [];
  const previousIndex = item.dataset.activeWorkflowRoleIndex === undefined ? undefined : Number(item.dataset.activeWorkflowRoleIndex);
  const { index, expanded } = workflowRoleExpansion(progress, currentExpanded, previousIndex);
  if (index !== undefined) item.dataset.activeWorkflowRoleIndex = String(index);
  const settings = applicationConfig.gui ?? {};
  const fadeMs = settings.stream_fade_enabled !== false && !guiDisplaySettings.reduceMotion
    && !window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ? (Number.isSafeInteger(settings.stream_fade_ms) && settings.stream_fade_ms >= 50 && settings.stream_fade_ms <= 500
      ? settings.stream_fade_ms : 120) : 0;
  renderReactElements(item, [reactRuntime.createElement(reactRuntime.PendingWorkflowFields, { progress, expanded, translate, fadeMs })]);
}
function appendReactPendingWorkflow(progress = []) {
  const item = document.createElement('li');
  item.className = 'conversation-pending-workflow';
  renderReactWorkflowProgress(item, progress);
  conversationList.append(item);
}
function removePendingWorkflow() {
  const item = conversationList.querySelector('.conversation-pending-workflow');
  if (!item) return;
  disposeReactLists((root) => item.contains(root));
  item.remove();
}
window.ataraxia.conversation.onWorkflowProgress((progress) => {
  const match = [...activeWorkflowOperations.entries()].find(([, operation]) => operation.id === progress.operationId);
  if (!match || !['running', 'complete', 'failed', 'cancelled'].includes(progress.status)) return;
  const [key, operation] = match;
  if (progress.media && Number.isSafeInteger(progress.media.index) && progress.media.index >= 0) {
    const jobs = conversationMediaJobs.get(key) ?? new Map();
    conversationMediaJobs.set(key, jobs);
    if (conversationMediaJobs.size > 64) {
      const oldest = [...conversationMediaJobs.keys()].find(item => item !== key && !activeWorkflowOperations.has(item));
      if (oldest) conversationMediaJobs.delete(oldest);
    }
    const previous = jobs.get(progress.media.index);
    if (previous?.status === 'cancelling' && progress.media.status === 'running') return;
    const stage = progress.media.stage ?? previous?.stage;
    jobs.set(progress.media.index, { ...previous, ...progress.media, progress: progress.media.progress
      ?? (stage === previous?.stage && progress.media.status === 'running' ? previous?.progress : undefined),
      stage,
      startedAt: previous?.status === 'running' ? previous.startedAt : Date.now() });
    if (selectedSession && key === sessionKey(selectedSession)) renderConversationMedia(key);
    return;
  }
  if (progress.context_usage) {
    lastInputUsageBySession.delete(key);
    lastInputUsageBySession.set(key, { ...progress.context_usage, role: progress.role });
    if (lastInputUsageBySession.size > 64) lastInputUsageBySession.delete(lastInputUsageBySession.keys().next().value);
    if (selectedSession && key === sessionKey(selectedSession)) renderInputUsage();
    return;
  }
  if (progress.phase === 'DirectReport') operation.direct = true;
  const previous = operation.progress.at(-1);
  if (progress.status === 'running') {
    const sameRole = previous?.status === 'running' && previous.phase === progress.phase;
    progress = { ...progress, displayStartedAt: workflowDisplayStart(progress, previous, performance.now()),
      retry_count: progress.retry_count ?? (sameRole ? previous.retry_count : undefined),
      retry_limit: progress.retry_limit ?? (sameRole ? previous.retry_limit : undefined) };
  }
  if (previous?.status === 'running' && previous.phase === progress.phase) {
    operation.progress[operation.progress.length - 1] = progress;
  } else {
    operation.progress.push(progress);
  }
  if (selectedSession && key === sessionKey(selectedSession)) {
    renderStreamPreview(progress, operation);
    if (operation.direct) removePendingWorkflow();
    const item = conversationList.querySelector('.conversation-pending-workflow');
    if (item) renderReactWorkflowProgress(item, operation.progress);
  }
});
let streamPreviewView;
function disposeStreamPreview() {
  streamPreviewView?.dispose();
  streamPreviewView = undefined;
}
window.addEventListener('pagehide', disposeStreamPreview, { once: true });
function isConversationNearBottom() {
  const page = document.scrollingElement;
  return Boolean(page && page.scrollHeight - page.scrollTop - page.clientHeight <= 24);
}
function renderStreamPreview(progress, operation) {
  let preview = conversationList.querySelector('[data-stream-preview]');
  const replacing = operation?.presentationPending && operation.replaceAfter !== undefined;
  const answer = ['answer', 'reporter', 'charactor'].includes(progress?.role);
  const text = answer && progress.status === 'running' ? progress.preview : '';
  if (operation?.continuation && !text) return;
  if (text && !operation.answerStarted) {
    operation.answerStarted = true;
    removePendingWorkflow();
  }
  if (answer && progress.status === 'complete' && preview) { streamPreviewView?.finish(); return; }
  if (replacing && (!operation.continuation || text)) {
    const old = [...conversationList.querySelectorAll(':scope > [data-entry-kind="assistant_report"]')].at(-1);
    if (old && Number(old.dataset.entryIndex) > operation.replaceAfter) {
      old.hidden = true;
      old.dataset.replacedAnswer = 'true';
    }
  } else if (!text && !operation?.presentationPending) {
    disposeStreamPreview();
    preview?.remove();
    return;
  }
  if (!preview) {
    preview = document.createElement('li');
    preview.dataset.streamPreview = 'true';
    preview.className = 'conversation-stream-preview';
    preview.setAttribute('aria-label', translate('回答'));
    const layout = document.createElement('div');
    layout.className = 'conversation-answer-layout';
    const avatar = document.createElement('div');
    avatar.className = 'conversation-answer-avatar';
    if (conversationRoleplayIcons.character) {
      const image = document.createElement('img');
      image.className = 'conversation-roleplay-avatar';
      image.alt = '';
      image.src = conversationRoleplayIcons.character;
      avatar.append(image);
    }
    const content = document.createElement('div');
    content.className = 'conversation-answer-content';
    const status = document.createElement('div');
    status.className = 'conversation-answer-generating';
    status.setAttribute('role', 'status');
    const spinner = document.createElement('span');
    spinner.className = 'conversation-answer-spinner';
    spinner.setAttribute('aria-hidden', 'true');
    const statusText = document.createElement('span');
    statusText.textContent = translate(replacing ? '回答を再生成中…' : '回答を生成中…');
    status.append(spinner, statusText);
    const body = document.createElement('div');
    body.className = 'conversation-markdown-body';
    body.dataset.streamAnswer = 'true';
    content.append(status, body);
    layout.append(avatar, content);
    preview.append(layout);
    const pending = conversationList.querySelector('.conversation-pending-workflow');
    if (pending) conversationList.insertBefore(preview, pending);
    else conversationList.append(preview);
    // 途中出力も確定回答と同じMarkdown描画を使う。
    const settings = applicationConfig.gui ?? {};
    const interval = Number.isSafeInteger(settings.stream_interval_ms) && settings.stream_interval_ms >= 10
      && settings.stream_interval_ms <= 100 ? settings.stream_interval_ms : 20;
    const fade = Number.isSafeInteger(settings.stream_fade_ms) && settings.stream_fade_ms >= 50
      && settings.stream_fade_ms <= 500 ? settings.stream_fade_ms : 120;
    const queue = createStreamingTextQueue({ intervalMs: interval,
      enabled: () => settings.stream_fade_enabled !== false && !guiDisplaySettings.reduceMotion
        && !window.matchMedia('(prefers-reduced-motion: reduce)').matches,
      render: (value, animate) => {
        const follow = guiDisplaySettings.autoScroll && isConversationNearBottom();
        renderStreamingMarkdown(document, body, value, animate ? fade : 0);
        if (follow) preview.scrollIntoView({ block: 'end', behavior: 'instant' });
        conversationLatestAction.refresh();
      } });
    streamPreviewView = { update: queue.update, finish: queue.finish, dispose: queue.dispose };
  }
  if (text) {
    preview.querySelector('.conversation-answer-generating')?.remove();
    streamPreviewView.update(text);
  }
}
function sessionKey(sessionOrProject, sessionId) {
  const projectName = typeof sessionOrProject === 'string' ? sessionOrProject : sessionOrProject?.projectName;
  const id = typeof sessionOrProject === 'string' ? sessionId : sessionOrProject?.id;
  return JSON.stringify([projectName, id]);
}
function isSessionWorkflowActive(projectName, sessionId) {
  return activeWorkflowSessionKeys.has(sessionKey(projectName, sessionId));
}
function updateSessionWorkflowIndicator(projectName, sessionId) {
  const button = [...projectList.querySelectorAll('[data-session-select]')]
    .find((candidate) => candidate.dataset.sessionId === sessionId
      && candidate.closest('[data-project-name]')?.dataset.projectName === projectName);
  const status = button?.querySelector('[data-session-workflow-status]');
  if (button && status) setSessionWorkflowIndicator(button, status, {
    running: isSessionWorkflowActive(projectName, sessionId), statusText: translate('実行中'),
  });
}
function isSelectedSession(session) {
  return selectedSession?.projectName === session.projectName && selectedSession?.id === session.id;
}
function updateRequestQueuePresentation({ status } = {}) {
  updateModelUnavailableNotice({ available: modelAvailable, checked: modelAvailabilityChecked,
    relevant: Boolean(selectedSession || temporarySessionView?.active) });
  if (temporarySessionView?.active) return;
  const session = selectedSession;
  const operation = session ? activeWorkflowOperations.get(sessionKey(session)) : undefined;
  conversationStop.hidden = !operation;
  conversationStop.disabled = !operation || operation.stopping;
  if (!session) {
    conversationSubmit.disabled = true;
    requestQueuePanel.hidden = true;
    renderReactElements(requestQueueList, []);
    return;
  }
  const workflowRunning = isSessionWorkflowActive(session.projectName, session.id);
  const items = requestQueueApplication.list({ projectName: session.projectName, sessionId: session.id });
  const action = requestQueueApplication.actionState({ projectName: session.projectName, sessionId: session.id,
    workflowRunning, draft: conversationRequest.value });
  requestQueuePanel.hidden = !workflowRunning && items.length === 0;
  renderReactElements(requestQueueList, [reactRuntime.createElement(reactRuntime.RequestQueueRows, {
    rows: items.map((queued, index) => ({
      id: queued.id,
      summary: formatUi`${index + 1}. ${queued.request || translate('空の依頼')}`,
      editLabel: formatUi`順番待ちの依頼を編集: ${queued.request.slice(0, 80)}`,
      removeLabel: formatUi`順番待ちの依頼を削除: ${queued.request.slice(0, 80)}`,
    })),
    editText: translate('順番待ちを編集'), removeText: translate('順番待ちから削除'),
  })]);
  conversationSubmit.disabled = !modelAvailable || sessionHistoryLoader.isLoading() || (workflowRunning && !action.enabled);
  const submitAction = workflowRunning ? '順番待ちに追加'
    : !conversationRequest.value.trim() && action.enabled ? '次の順番待ちを実行' : '依頼を送信';
  conversationSubmit.textContent = '';
  conversationSubmit.setAttribute('aria-label', translate(submitAction));
  conversationSubmit.dataset.tooltip = translate(submitAction);
  if (status !== undefined) requestQueueStatus.textContent = status;
  else if (items.length) requestQueueStatus.textContent = formatUi`${items.length}件の依頼が順番を待っています。`;
  else requestQueueStatus.textContent = workflowRunning ? translate('実行中の依頼が完了すると、次の依頼を実行できます。') : '';
}

conversationStop.addEventListener('click', async () => {
  const session = selectedSession;
  const operation = session ? activeWorkflowOperations.get(sessionKey(session)) : undefined;
  if (!operation || operation.stopping) return;
  operation.stopping = true;
  updateRequestQueuePresentation();
  if (!operation.started) return;
  try {
    const stopped = await window.ataraxia.conversation.stopWorkflow(operation.id);
    if (!stopped) operation.stopping = false;
  } catch {
    operation.stopping = false;
    if (isSelectedSession(session)) setPersistentOperationFeedback(workflowStatus, translate('実行を停止できませんでした。'));
  } finally {
    updateRequestQueuePresentation();
  }
});

function clearPromptInspection() {
  promptInspectionSessionKey = '';
  promptInspectionOutput.value = '';
  promptInspectionOpen.hidden = true;
  promptInspectionOpen.disabled = true;
  if (promptInspectionDialog.open) promptInspectionDialog.close();
}

async function openCommonPromptEditor(target, trigger, draft) {
  const dialog = document.querySelector('#common-prompt-dialog');
  const form = document.querySelector('#common-prompt-form');
  const text = document.querySelector('#common-prompt-text');
  const status = document.querySelector('#common-prompt-status');
  const save = document.querySelector('#common-prompt-save');
  const cancel = document.querySelector('#common-prompt-cancel');
  const close = document.querySelector('#common-prompt-close');
  if (dialog.open) return;
  trigger.disabled = true;
  try {
    const current = await window.ataraxia.promptVersions.getCommon(target);
    text.value = typeof draft === 'string' ? draft : current;
    status.textContent = '';
    dialog.returnValue = '';
    document.querySelector('#common-prompt-title').textContent = translate('共通プロンプトを編集');
    dialog.showModal();
    text.focus();
    await new Promise((resolve) => {
      let saving = false;
      const cleanup = () => {
        form.removeEventListener('submit', submit);
        cancel.removeEventListener('click', dismiss);
        close.removeEventListener('click', dismiss);
        dialog.removeEventListener('cancel', cancelEvent);
        dialog.removeEventListener('close', onClose);
      };
      const onClose = () => { cleanup(); resolve(); };
      const dismiss = () => { if (!saving) { cleanup(); dialog.close(); resolve(); } };
      const cancelEvent = (event) => { if (saving) event.preventDefault(); };
      const submit = async (event) => {
        event.preventDefault();
        if (saving) return;
        saving = true;
        save.disabled = cancel.disabled = close.disabled = true;
        try {
          await window.ataraxia.promptVersions.setCommon({ ...target, text: text.value });
          projectStatus.textContent = translate('共通プロンプトを保存しました。');
          cleanup();
          dialog.close('saved');
          resolve();
        } catch { status.textContent = translate('共通プロンプトを保存できませんでした。'); }
        finally { saving = false; save.disabled = cancel.disabled = close.disabled = false; }
      };
      dialog.addEventListener('close', onClose, { once: true });
      form.addEventListener('submit', submit);
      cancel.addEventListener('click', dismiss);
      close.addEventListener('click', dismiss);
      dialog.addEventListener('cancel', cancelEvent);
    });
  } catch { reportProjectOperationFailure(translate('共通プロンプトを読み込めませんでした。')); }
  finally { trigger.disabled = false; if (trigger.isConnected) trigger.focus(); }
}

promptInspectionOpen.addEventListener('click', () => {
  if (!selectedSession || promptInspectionSessionKey !== sessionKey(selectedSession) || !promptInspectionOutput.value) {
    clearPromptInspection();
    return;
  }
  promptInspectionDialog.showModal();
  promptInspectionClose.focus();
});
promptInspectionClose.addEventListener('click', () => promptInspectionDialog.close());
promptInspectionDialog.addEventListener('close', () => {
  promptInspectionOutput.value = '';
  promptInspectionSessionKey = '';
  promptInspectionOpen.hidden = true;
  promptInspectionOpen.disabled = true;
});

function openRequestQueueEdit(queued) {
  if (!selectedSession || !queued || requestQueueEditDialog.open) return;
  editingQueuedRequest = { projectName: selectedSession.projectName, sessionId: selectedSession.id, id: queued.id };
  requestQueueEditText.value = queued.request;
  requestQueueEditStatus.textContent = '';
  requestQueueEditDialog.showModal();
  requestQueueEditCancel.focus();
}

requestQueueList.addEventListener('click', (event) => {
  const button = event.target.closest('button[data-request-queue-action]');
  if (!button || !selectedSession) return;
  const identity = { projectName: selectedSession.projectName, sessionId: selectedSession.id, id: button.dataset.queuedRequestId };
  try {
    if (button.dataset.requestQueueAction === 'edit') {
      const item = requestQueueApplication.list(identity).find((entry) => entry.id === identity.id);
      openRequestQueueEdit(item);
    } else if (button.dataset.requestQueueAction === 'remove') {
      requestQueueApplication.remove(identity);
      updateRequestQueuePresentation({ status: translate('順番待ちから依頼を削除しました。') });
    }
  } catch {
    updateRequestQueuePresentation({ status: translate('順番待ちを更新できませんでした。') });
  }
});

requestQueueEditCancel.addEventListener('click', () => requestQueueEditDialog.close('cancelled'));
requestQueueEditDialog.addEventListener('close', () => { editingQueuedRequest = undefined; });
connectDialogFocusReturn(requestQueueEditDialog, () => conversationRequest);
requestQueueEditForm.addEventListener('submit', (event) => {
  event.preventDefault();
  if (!editingQueuedRequest || !requestQueueEditForm.reportValidity()) return;
  try {
    requestQueueApplication.update({ ...editingQueuedRequest, request: requestQueueEditText.value });
    requestQueueEditDialog.close('saved');
    updateRequestQueuePresentation({ status: translate('順番待ちの依頼を更新しました。') });
  } catch {
    setPersistentOperationFeedback(requestQueueEditStatus, translate('依頼を更新できませんでした。本文とセッションを確認してください。'));
  }
});
let projectListRefreshRevision = 0;
let recentSessionRefreshRevision = 0;
const sessionListRefreshRevisions = new WeakMap();
let selectedReferenceAttachments = [];
let selectedWorkspaceMediaAttachments = [];
let activeModelInputMediaTypes = [];
let promptAutocompleteOperationId;
let promptAutocompleteReviewDraft;
let followUpOperationId;
let pendingFollowUp;
let selectedFollowUpText;
const followUpDialog = document.querySelector('#follow-up-dialog');
const followUpOptions = document.querySelector('#follow-up-options');
const followUpStatus = document.querySelector('#follow-up-status');
const followUpCancel = document.querySelector('#follow-up-cancel');
const followUpInsert = document.querySelector('#follow-up-insert');
let followUpFocusTarget;
connectDialogFocusReturn(followUpDialog, () => followUpFocusTarget);
const sessionTagsDialog = document.querySelector('#session-tags-dialog');
const sessionTagsInput = document.querySelector('#session-tags-input');
const sessionTagsStatus = document.querySelector('#session-tags-status');
const sessionTagsSave = document.querySelector('#session-tags-save');
const sessionTagsCancel = document.querySelector('#session-tags-cancel');
let pendingSessionTagEdit;
const sessionSnapshotDialog = document.querySelector('#session-snapshot-dialog');
const sessionSnapshotCreateForm = document.querySelector('#session-snapshot-create-form');
const sessionSnapshotName = document.querySelector('#session-snapshot-name');
const sessionSnapshotCreate = document.querySelector('#session-snapshot-create');
const sessionSnapshotList = document.querySelector('#session-snapshot-list');
const sessionSnapshotStorage = document.querySelector('#session-snapshot-storage');
const sessionSnapshotStatus = document.querySelector('#session-snapshot-status');
const sessionSnapshotClose = document.querySelector('#session-snapshot-close');
const sessionSnapshotCleanup = document.querySelector('#session-snapshot-cleanup');
const sessionSnapshotConfirmDialog = document.querySelector('#session-snapshot-confirm-dialog');
const sessionSnapshotConfirmMessage = document.querySelector('#session-snapshot-confirm-message');
const sessionSnapshotConfirmStatus = document.querySelector('#session-snapshot-confirm-status');
const sessionSnapshotConfirmCancel = document.querySelector('#session-snapshot-confirm-cancel');
const sessionSnapshotConfirmAction = document.querySelector('#session-snapshot-confirm-action');
let pendingSessionSnapshotManagement;
let pendingSessionSnapshotConfirmation;
let pendingSessionBranchMap;
let discardDraftDecision;
let discardDraftReturnFocus;
let pendingProjectDeletion;
let projectDeleteFocusReturnTarget;
connectDialogFocusReturn(projectDeleteDialog, () => {
  const target = projectDeleteFocusReturnTarget;
  const projectAccordion = target?.closest('.project-row')?.querySelector('[data-project-accordion]');
  if (projectAccordion?.isConnected) {
    if (!projectAccordion.getClientRects().length) workspacePanels.revealSidebar();
    return projectAccordion;
  }
  return document.querySelector('#project-list [data-project-accordion]');
});
let pendingSessionManagement;

let settingsDraftGroups;
let modelSettingsDraftBaseline = '';
let commandPolicyDraftBaseline = '';
let settingsNavigationPending = false;
function setPrimaryView(view, confirmed = false) {
  if (view !== 'settings' && !confirmed && guardSettingsNavigation(() => setPrimaryView(view, true))) return;
  const settingsVisible = view === 'settings';
  if (!settingsVisible && !settingsPanel.hidden) {
    lastInputUsageBySession.clear();
    renderInputUsage();
  }
  document.querySelector('#app-workspace').classList.toggle('settings-open', settingsVisible);
  settingsPanel.hidden = !settingsVisible;
  secondaryView.hidden = settingsVisible;
  conversationPanel.hidden = settingsVisible;
  conversationLatestAction.refresh();
  projectPanel.hidden = settingsVisible;
  settingsViewToggle.hidden = settingsVisible;
  settingsClose.hidden = !settingsVisible;
  settingsViewToggle.setAttribute('aria-expanded', String(settingsVisible));
  if (settingsVisible) settingsSearch.focus();
  else if (!conversationRequest.disabled) conversationRequest.focus();
  else { workspacePanels.revealSidebar(); projectSessionSearch.focus(); }
}

const settingsControls = reactRuntime.mountSettingsControls(document, {
  translate, onSubpageSelected: (page, subpage) => selectSettingsPage(page, false, subpage),
});
window.addEventListener('pagehide', () => settingsControls.dispose(), { once: true });
const settingsTabs = [...document.querySelectorAll('#settings-navigation [role="tab"]')];
const settingsPages = [...document.querySelectorAll('[data-settings-content]')];
function selectSettingsPage(pageId, focus = false, requestedSubpage, confirmed = false) {
  const currentPage = settingsTabs.find(tab => tab.getAttribute('aria-selected') === 'true')?.dataset.settingsPage;
  const currentSubpage = document.querySelector('[data-settings-subpage-button][aria-current="page"]')?.dataset.settingsSubpageButton;
  const leaving = currentPage !== pageId || (requestedSubpage && currentSubpage !== requestedSubpage);
  if (!confirmed && leaving && !settingsPanel.hidden && guardSettingsNavigation(() => selectSettingsPage(pageId, focus, requestedSubpage, true))) return;
  localRuntimeSettings.resetPreview();
  const subpage = settingsControls.selectPage(pageId, requestedSubpage);
  const title = subpage
    ? document.querySelector('[data-settings-subpage-button][aria-current="page"]')
    : settingsTabs.find(tab => tab.dataset.settingsPage === pageId);
  document.querySelector('#settings-content-title').textContent = title?.textContent.trim() ?? '';
  for (const page of settingsPages) {
    page.hidden = page.dataset.settingsContent !== pageId;
    if (!page.hidden && subpage) for (const group of page.querySelectorAll('[data-settings-subpage]')) {
      group.hidden = group.dataset.settingsShared
        ? !group.dataset.settingsShared.split(' ').includes(subpage) : group.dataset.settingsSubpage !== subpage;
    }
  }
  if (pageId === 'model-management') document.dispatchEvent(new CustomEvent('media-model-category', { detail: subpage }));
  if (focus) settingsTabs.find((tab) => tab.dataset.settingsPage === pageId)?.focus();
}
selectSettingsPage('display');
for (const [index, tab] of settingsTabs.entries()) {
  tab.addEventListener('click', () => selectSettingsPage(tab.dataset.settingsPage));
  tab.addEventListener('keydown', (event) => {
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    if (event.key === 'ArrowDown' && tab.getAttribute('aria-selected') === 'true') {
      const child = document.querySelector('#settings-navigation [data-settings-subpage-button]');
      if (child) { child.focus(); return; }
    }
    const target = event.key === 'Home' ? 0 : event.key === 'End' ? settingsTabs.length - 1
      : (index + (event.key === 'ArrowDown' ? 1 : -1) + settingsTabs.length) % settingsTabs.length;
    selectSettingsPage(settingsTabs[target].dataset.settingsPage, true);
  });
}
document.querySelector('#settings-navigation').addEventListener('keydown', (event) => {
  const child = event.target.closest('[data-settings-subpage-button]');
  if (!child || !['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
  event.preventDefault();
  const children = [...document.querySelectorAll('#settings-navigation [data-settings-subpage-button]')];
  const index = children.indexOf(child);
  if (event.key === 'Home' || (event.key === 'ArrowUp' && index === 0)) {
    settingsTabs.find(tab => tab.getAttribute('aria-selected') === 'true')?.focus();
    return;
  }
  if (event.key === 'ArrowDown' && index === children.length - 1) {
    const selected = settingsTabs.findIndex(tab => tab.getAttribute('aria-selected') === 'true');
    selectSettingsPage(settingsTabs[(selected + 1) % settingsTabs.length].dataset.settingsPage, true);
    return;
  }
  const target = children[event.key === 'End' ? children.length - 1 : index + (event.key === 'ArrowDown' ? 1 : -1)];
  target?.click();
  target?.focus();
});
projectCreateOpen.addEventListener('click', () => {
  projectForm.reset();
  document.querySelector('#project-create-status').textContent = '';
  projectCreateDialog.showModal();
  projectNameInput.focus();
});
projectCreateCancel.addEventListener('click', () => projectCreateDialog.close('cancel'));
keyboardShortcutsClose.addEventListener('click', () => keyboardShortcutsDialog.close());
window.ataraxia.ui.onMenuKeyboardShortcuts(() => keyboardShortcutsDialog.showModal());
const coreWorkflowEnabled = document.querySelector('#core-workflow-enabled');
const coreWorkflowStatus = document.querySelector('#core-workflow-status');
try {
  const enabled = await window.ataraxia.ui.getCoreWorkflowEnabled();
  coreWorkflowEnabled.checked = enabled;
} catch {
  coreWorkflowEnabled.disabled = true;
  coreWorkflowStatus.textContent = translate('設定を読み込めませんでした。');
}
async function updateCoreWorkflow(event) {
  const requested = event.currentTarget.checked;
  coreWorkflowEnabled.disabled = true;
  try {
    const enabled = await window.ataraxia.ui.setCoreWorkflowEnabled(requested);
    coreWorkflowEnabled.checked = enabled;
    coreWorkflowStatus.textContent = '';
  } catch {
    coreWorkflowEnabled.checked = !requested;
    coreWorkflowStatus.textContent = translate('設定を保存できませんでした。');
  } finally { coreWorkflowEnabled.disabled = false; }
}
coreWorkflowEnabled.addEventListener('change', updateCoreWorkflow);

const applicationConfigControls = [...document.querySelectorAll('[data-config-path]')];
for (const [id, schema] of Object.entries(mediaInputSchemas)) {
  connectStructuredJsonForm({ input: document.getElementById(id), schema, translate });
}
const mediaDirectoryEditor = connectMediaDirectoryEditor({
  input: document.querySelector('#media-model-directories'), translate,
  choose: () => window.ataraxia.configuration.chooseMediaModelDirectory()
});
const mediaSearchDirectories = connectMediaSearchDirectories({
  input: document.querySelector('#media-model-search-directories'), translate,
  choose: () => window.ataraxia.configuration.chooseMediaModelDirectory(),
  open: (index, directory) => window.ataraxia.configuration.openRelatedDirectory({ kind: 'media-model', index, directory })
});
void window.ataraxia.initialSetup.standardMediaDirectories().then(paths => mediaSearchDirectories.setStandardDirectories(paths)).catch(() => {});
const applicationConfigStatus = document.querySelector('#application-config-status');
window.ataraxia.configuration.getLocation().then(location => {
  document.querySelector('#config-file-location').textContent = location;
}).catch(() => {
  document.querySelector('#config-file-location').textContent = translate('設定を読み込めませんでした。');
});
document.querySelector('#model-storage-choose').addEventListener('click', async () => {
  const control = document.querySelector('#config-model-storage-directory');
  try {
    const directory = await window.ataraxia.configuration.chooseMediaModelDirectory();
    if (directory) {
      control.value = directory;
      control.dispatchEvent(new Event('change', { bubbles: true }));
    }
  } catch { setPersistentOperationFeedback(applicationConfigStatus, translate('設定を保存できませんでした。')); }
});
document.querySelector('#model-storage-open').addEventListener('click', () => { void openRelatedDirectory({ kind: 'model-storage' }); });
const startupParametersEditor = connectStartupParametersEditor({
  container: document.querySelector('#startup-parameter-rows'),
  json: document.querySelector('#koboldcpp-startup-parameters'),
  add: document.querySelector('#startup-parameter-add'),
  save: document.querySelector('#startup-parameter-save'), translate,
});
document.querySelector('#startup-parameter-add').addEventListener('click', startupParametersEditor.addParameter);
const llamaStartupParametersEditor = connectStartupParametersEditor({
  container: document.querySelector('#llama-startup-parameter-rows'),
  json: document.querySelector('#llama-startup-parameters'),
  add: document.querySelector('#llama-startup-parameter-add'),
  save: document.querySelector('#llama-startup-parameter-save'), translate,
});
document.querySelector('#llama-startup-parameter-add').addEventListener('click', llamaStartupParametersEditor.addParameter);
async function resetBackendExecution(backend, button) {
    button.disabled = true;
    try {
      const configuration = await window.ataraxia.configuration.resetBackendExecution(backend);
      applicationConfig = configuration;
      const paths = backend === 'llama-cpp'
        ? ['llama_cpp.build', 'llama_cpp.executable', 'llama_cpp.startup_parameters']
        : ['koboldcpp.paths.install_directory', 'koboldcpp.paths.executable', 'koboldcpp.startup_parameters'];
      for (const control of applicationConfigControls.filter(item => paths.includes(item.dataset.configPath))) {
        const value = control.dataset.configPath.split('.').reduce((current, key) => current?.[key], configuration);
        setApplicationConfigControlValue(control, value);
      }
      settingsDraftGroups?.refresh();
      operationToast.notify(translate('バックエンドの実行設定を初期化しました。'));
    } catch {
      operationToast.notify(translate('バックエンドの実行設定を初期化できませんでした。'));
    } finally { button.disabled = false; }
}
document.querySelector('#koboldcpp-execution-reset').addEventListener('click', event => resetBackendExecution('koboldcpp', event.currentTarget));
document.querySelector('#llama-execution-reset').addEventListener('click', event => resetBackendExecution('llama-cpp', event.currentTarget));
const reviewApplicationConfigChange = connectSettingsChangeReview({
  dialog: document.querySelector('#settings-change-review'),
  getDefault: (path) => window.ataraxia.configuration.getDefault(path),
  translateKey: (key) => formatUiTranslation(localeData.targetLocale, key),
});
async function refreshConfigurationAfterConversationChange() {
  applicationConfig = await window.ataraxia.configuration.get();
  workspacePanels.synchronize(applicationConfig.gui);
  workspacePalette.synchronize(applicationConfig.gui.palette_shortcut);
  for (const control of applicationConfigControls) {
    const value = control.dataset.configPath.split('.').reduce((current, key) => current?.[key], applicationConfig);
    setApplicationConfigControlValue(control, value);
  }
  settingsDraftGroups?.refresh();
    await loadGuiTheme();
    await refreshRecentSessions();
}
async function reviewConversationSettingsProposal(proposal, answerId) {
  if (!Array.isArray(proposal?.changes) || !proposal.changes.length || proposal.changes.length > 8) throw new TypeError();
  if (!selectedSession) return false;
  const context = { project: selectedSession.projectName, session: selectedSession.id, ...(answerId ? { answerId } : {}) };
  const changes = [];
  if (proposal.changes.length > 1) {
    const review = await reviewApplicationConfigChange.batch(proposal.changes);
    if (!review.accepted) return false;
    for (const change of review.changes) if (JSON.stringify(change.value) !== JSON.stringify(change.current)) changes.push({
      path: change.path, current: change.current, value: change.value, reason: change.reason,
    });
  } else for (const [index, change] of proposal.changes.entries()) {
      const label = String(index + 1) + '/' + proposal.changes.length + ' ' + change.label + ' (' + change.path + ') — ' + change.reason;
      const review = await reviewApplicationConfigChange(change.path, change.current, change.value, label,
        { editable: true, appliesAt: change.appliesAt });
    if (!review.accepted) return false;
    if (JSON.stringify(review.value) !== JSON.stringify(change.current)) changes.push({
      path: change.path, current: change.current, value: review.value, reason: change.reason,
    });
  }
    if (!changes.length || !isSelectedSession({ projectName: context.project, id: context.session })) return false;
  const entry = await window.ataraxia.configuration.applyChanges(changes, context);
  await refreshConfigurationAfterConversationChange();
  notifyConversationSettingsApplied(entry);
  return true;
}
function notifyConversationSettingsApplied(entry) {
  const session = selectedSession && { ...selectedSession };
  operationToast.offerUndo(translate('設定を保存しました。'), () => {
    if (!session || !isSelectedSession(session)) throw new Error('The selected session changed.');
    return restoreConversationSettingsEntry(entry);
  });
}
let explicitDisplaySettingPending = false;
async function applyExplicitDisplaySetting(session, draft) {
  if (explicitDisplaySettingPending) return;
  explicitDisplaySettingPending = true;
  const context = { project: session.projectName, session: session.id };
  try {
    const result = await window.ataraxia.configuration.applyExplicit(draft, context);
    if (result.status === 'review') {
      if (!isSelectedSession(session) || !await reviewConversationSettingsProposal(result.proposal)) return;
    } else if (result.status === 'applied') {
      await refreshConfigurationAfterConversationChange();
      notifyConversationSettingsApplied(result.entry);
    } else if (result.status !== 'unchanged') return;
    if (isSelectedSession(session) && conversationRequest.value === draft) {
      conversationRequest.value = '';
      conversationRequest.dispatchEvent(new Event('input', { bubbles: true }));
      conversationRequest.focus();
    }
  } catch { reportProjectOperationFailure(translate('設定を保存できませんでした。')); }
  finally { explicitDisplaySettingPending = false; }
}
async function restoreConversationSettingsEntry(entry) {
  if (!entry?.source || !selectedSession) return;
  const { project, session, answerId } = entry.source;
  if (selectedSession.projectName !== project || selectedSession.id !== session) return;
  const context = { project, session, ...(answerId ? { answerId } : {}) };
  try {
    for (const change of entry.changes) {
      const review = await reviewApplicationConfigChange(change.path, change.after, change.before, change.path, { allowReset: false });
      if (!review.accepted) return;
    }
    if (!isSelectedSession({ projectName: project, id: session })) return;
    await window.ataraxia.configuration.restoreChanges(entry.id, context);
    await refreshConfigurationAfterConversationChange();
    projectStatus.textContent = translate('設定を復元しました。');
  } catch { reportProjectOperationFailure(translate('設定が変更されたか、保存できませんでした。')); }
}
function setApplicationConfigControlValue(control, value) {
  if (control.type === 'checkbox') control.checked = value === true;
  else if (control.dataset.configFormat === 'json') control.value = JSON.stringify(value ?? [], null, 2);
  else control.value = value == null ? '' : String(value);
  if (control.id === 'koboldcpp-startup-parameters') startupParametersEditor.load();
  if (control.id === 'llama-startup-parameters') llamaStartupParametersEditor.load();
  if (control.id === 'media-model-directories') mediaDirectoryEditor.sync();
  if (control.id === 'media-model-search-directories') mediaSearchDirectories.sync();
  languageSelectControllers.get(control)?.sync();
}
function getApplicationConfigControlValue(control) {
  if (control.id === 'koboldcpp-startup-parameters') startupParametersEditor.assertSupported();
  if (control.id === 'llama-startup-parameters') llamaStartupParametersEditor.assertSupported();
  if (control.type === 'checkbox') return control.checked;
  if (control.type === 'number') return control.value === '' ? null : Number(control.value);
  if (control.dataset.configFormat === 'json') return JSON.parse(control.value);
  return control.value;
}
let applicationConfig = {};
try {
  applicationConfig = await window.ataraxia.configuration.get();
  for (const control of applicationConfigControls) {
    const value = control.dataset.configPath.split('.').reduce((current, key) => current?.[key], applicationConfig);
    setApplicationConfigControlValue(control, value);
  }
} catch {
  for (const control of applicationConfigControls) control.disabled = true;
  setPersistentOperationFeedback(applicationConfigStatus, translate('設定を読み込めませんでした。'));
}
settingsDraftGroups = createSettingsDraftGroups({ document, controls: applicationConfigControls,
  read: getApplicationConfigControlValue, current: () => applicationConfig, translate,
  async save(changes) {
    applicationConfig = await window.ataraxia.configuration.setMany(changes);
    for (const control of applicationConfigControls.filter(item => changes.some(change => change.path === item.dataset.configPath))) {
      const value = control.dataset.configPath.split('.').reduce((current, key) => current?.[key], applicationConfig);
      setApplicationConfigControlValue(control, value);
    }
    if (changes.some(change => change.path === 'gui.recent_sessions_max')) await refreshRecentSessions();
    if (changes.some(change => change.path === 'media_model_search_directories')) document.dispatchEvent(new Event('media-model-search-changed'));
  },
});
document.addEventListener('settings-draft-restore', event => {
  const control = event.target;
  const value = control.dataset.configPath.split('.').reduce((current, key) => current?.[key], applicationConfig);
  setApplicationConfigControlValue(control, value);
});
for (const control of applicationConfigControls) control.addEventListener('change', async () => {
  const path = control.dataset.configPath;
  if (settingsDraftGroups.has(path)) return;
  control.disabled = true;
  if (control.id === 'koboldcpp-startup-parameters') startupParametersEditor.setDisabled(true);
  if (control.id === 'llama-startup-parameters') llamaStartupParametersEditor.setDisabled(true);
  try {
    const current = path.split('.').reduce((value, key) => value?.[key], applicationConfig);
    const value = getApplicationConfigControlValue(control);
    if (JSON.stringify(current) === JSON.stringify(value)) return;
    applicationConfig = await window.ataraxia.configuration.set(path, value);
    if (path === 'media_model_search_directories') document.dispatchEvent(new Event('media-model-search-changed'));
    setApplicationConfigControlValue(control, path.split('.').reduce((value, key) => value?.[key], applicationConfig));
    applicationConfigStatus.textContent = path === 'interface_language' || path.startsWith('koboldcpp.')
      ? translate('保存しました。設定は再起動後に反映されます。') : '';
    operationToast.notify(translate('保存しました。'));
    for (const peer of applicationConfigControls.filter((item) => item !== control && item.dataset.configPath === path)) {
      setApplicationConfigControlValue(peer, path.split('.').reduce((current, key) => current?.[key], applicationConfig));
    }
    if (path === 'gui.recent_sessions_max') await refreshRecentSessions();
    if (['gui.show_request_time', 'gui.show_answer_time', 'gui.show_generation_duration', 'gui.time_on_hover',
      'gui.show_workflow_details'].includes(path)) renderConversation(currentConversation, false);
  } catch {
    setApplicationConfigControlValue(control, path.split('.').reduce((current, key) => current?.[key], applicationConfig));
    setPersistentOperationFeedback(applicationConfigStatus, translate('設定を保存できませんでした。'));
  } finally {
    control.disabled = false;
    if (control.id === 'koboldcpp-startup-parameters') startupParametersEditor.setDisabled(false);
    if (control.id === 'llama-startup-parameters') llamaStartupParametersEditor.setDisabled(false);
  }
});
const configResetDialog = document.querySelector('#config-reset-dialog');
document.querySelector('#data-directory-open').addEventListener('click', async () => {
  const status = document.querySelector('#data-directory-status');
  status.textContent = '';
  try {
    if (await window.ataraxia.configuration.openDataDirectory()) throw new Error('Unable to open data directory.');
  } catch { status.textContent = translate('ユーザーデータディレクトリを開けませんでした。'); }
});
const configResetError = document.querySelector('#config-reset-error');
const configResetCancel = document.querySelector('#config-reset-cancel');
document.querySelector('#config-reset-open').addEventListener('click', () => {
  configResetError.textContent = '';
  configResetDialog.showModal();
});
document.querySelector('#config-reset-cancel').addEventListener('click', () => configResetDialog.close('cancel'));
configResetDialog.addEventListener('cancel', (event) => {
  if (configResetCancel.disabled) event.preventDefault();
});
document.querySelector('#config-reset-confirm').addEventListener('click', async (event) => {
  const button = event.currentTarget;
  button.disabled = true;
  configResetCancel.disabled = true;
  try {
    await window.ataraxia.configuration.reset();
    configResetDialog.close('reset');
  } catch {
    configResetError.textContent = translate('設定を保存できませんでした。');
  } finally { button.disabled = false; configResetCancel.disabled = false; }
});

settingsViewToggle.addEventListener('click', () => setPrimaryView('settings'));
settingsClose.addEventListener('click', () => setPrimaryView('conversation'));
discardDraftCancel.addEventListener('click', () => discardDraftDialog.close('cancelled'));
discardDraftConfirm.addEventListener('click', () => discardDraftDialog.close('discard'));
discardDraftDialog.addEventListener('close', () => {
  const discarded = discardDraftDialog.returnValue === 'discard';
  discardDraftDecision?.(discarded);
  discardDraftDecision = undefined;
  if (!discarded && discardDraftReturnFocus?.isConnected) discardDraftReturnFocus.focus();
  discardDraftReturnFocus = undefined;
});

function confirmDraftDiscard(projectName) {
  discardDraftMessage.textContent = formatUi`「${projectName}」に新しいSessionを作成します。現在の未送信依頼は破棄され、元に戻せません。`;
  return new Promise((resolve) => {
    discardDraftReturnFocus = document.activeElement;
    discardDraftDecision = resolve;
    discardDraftDialog.showModal();
    discardDraftCancel.focus();
  });
}

function openProjectDeleteConfirmation(projectName, trigger) {
  pendingProjectDeletion = { projectName, trigger };
  projectDeleteFocusReturnTarget = trigger;
  const alsoDiscardsDraft = selectedSession?.projectName === projectName && conversationRequest.value.trim().length > 0;
  projectDeleteMessage.textContent = alsoDiscardsDraft
    ? formatUi`対象: 「${projectName}」。未送信の依頼も破棄されます。`
    : formatUi`対象: 「${projectName}」`;
  projectDeleteStatus.textContent = '';
  projectDeleteConfirm.disabled = false;
  projectDeleteCancel.disabled = false;
  const projectActionsMenuId = trigger?.getAttribute('popovertarget');
  const projectActionsMenu = projectActionsMenuId ? document.getElementById(projectActionsMenuId) : null;
  if (projectActionsMenu?.matches(':popover-open')) projectActionsMenu.hidePopover();
  projectDeleteDialog.showModal();
  projectDeleteCancel.focus();
}

projectDeleteCancel.addEventListener('click', () => projectDeleteDialog.close('cancelled'));
projectDeleteDialog.addEventListener('cancel', (event) => {
  if (projectDeleteConfirm.disabled) event.preventDefault();
});
projectDeleteDialog.addEventListener('close', () => {
  const trigger = pendingProjectDeletion?.trigger;
  pendingProjectDeletion = undefined;
  setTimeout(() => {
    if (projectDeleteFocusReturnTarget === trigger) projectDeleteFocusReturnTarget = undefined;
  }, 900);
});
projectDeleteConfirm.addEventListener('click', async () => {
  if (!pendingProjectDeletion || projectDeleteConfirm.disabled) return;
  const { projectName } = pendingProjectDeletion;
  projectDeleteConfirm.disabled = true;
  projectDeleteCancel.disabled = true;
  try {
    await window.ataraxia.projects.delete(projectName);
    sessionDraftStore.deleteProject(projectName);
    if (selectedSession?.projectName === projectName) {
      sessionSelectionRevision += 1;
      clearPromptInspection();
      selectedSession = undefined;
      document.dispatchEvent(new Event('gui-background-context-changed'));
      document.querySelector('#conversation-agent-permissions').disabled = true;
      sessionHistoryLoader.cancel();
      conversationSessionControls.hidden = true;
      if (sessionBranchMapOpen) sessionBranchMapOpen.hidden = true;
      selectedReferenceAttachments = [];
      selectedWorkspaceMediaAttachments = [];
      renderWorkspaceMediaAttachments();
      updateWorkspaceMediaAttachmentControls();
      cancelPromptAutocomplete();
      conversationRequest.value = '';
      conversationRequest.disabled = true;
      const deletedSessionTextComparisonButton = document.querySelector('#compare-text-revision');
      if (deletedSessionTextComparisonButton) deletedSessionTextComparisonButton.disabled = true;
      emojiPickerOpen.disabled = true;
      conversationSubmit.disabled = true;
      webSearchOpen.disabled = true;
      personalMemoryInsertButton.disabled = true;
      setMediaToolsDisabled(true);
      workspaceReferenceFieldset.disabled = true;
      commandApprovalSave.disabled = true;
      selectedSessionView.update(translate('セッションが選択されていません。'));
      renderConversation({ entries: [] });
      renderWorkspaceReferenceAttachments();
      workspaceReferenceStatus.textContent = '';
      mediaToolResult.value = '';
      mediaToolInsert.disabled = true;
      mediaToolDiscard.disabled = true;
      mediaToolStatus.textContent = '';
      updatePromptAutocompleteAvailability();
      expandedComposerController.updateVisibility();
      await refreshCommandApprovals();
    }
    projectDeleteDialog.close('deleted');
    await refreshProjects();
    projectStatus.textContent = translate('プロジェクトを削除しました。');
    projectNameInput.focus();
  } catch (error) {
    projectDeleteStatus.textContent = error?.code === 'PROJECT_BUSY'
      ? translate('Workflow実行中、または復旧が必要なSessionがあるため削除できません。')
      : error?.code === 'UNSAFE_DIRECTORY' || error?.code === 'UNSAFE_FILE'
        ? translate('リンクまたは特殊ファイルを含むプロジェクトは削除できません。')
        : translate('プロジェクトを削除できませんでした。プロジェクトの状態を確認してください。');
  } finally {
    projectDeleteConfirm.disabled = false;
    projectDeleteCancel.disabled = false;
  }
});

function openSessionRename(projectName, session, trigger, list) {
  pendingSessionManagement = { projectName, session, trigger, list };
  sessionRenameDialog.returnValue = '';
  sessionRenameMessage.textContent = formatUi`対象: ${projectName} / ${session.title}`;
  sessionRenameInput.value = session.title;
  document.querySelector('#session-rename-error').textContent = '';
  sessionRenameDialog.showModal();
  sessionRenameInput.focus();
  sessionRenameInput.select();
}

function openSessionDelete(projectName, session, trigger, list) {
  pendingSessionManagement = { projectName, session, trigger, list };
  sessionDeleteDialog.returnValue = '';
  sessionDeleteMessage.textContent = formatUi`対象: ${projectName} / ${session.title}`;
  sessionDeleteStatus.textContent = '';
  sessionDeleteConfirm.disabled = false;
  sessionDeleteCancel.disabled = false;
  sessionDeleteDialog.showModal();
  sessionDeleteCancel.focus();
}

sessionRenameCancel.addEventListener('click', () => sessionRenameDialog.close('cancelled'));
sessionRenameDialog.addEventListener('close', () => {
  const renamed = sessionRenameDialog.returnValue === 'renamed';
  const target = pendingSessionManagement;
  if (!renamed && target?.trigger?.isConnected) target.trigger.focus();
  if (!sessionDeleteDialog.open) pendingSessionManagement = undefined;
});
sessionRenameForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!pendingSessionManagement) return;
  if (!sessionRenameInput.value.trim()) {
    document.querySelector('#session-rename-error').textContent = translate('セッション名は1～64文字で入力してください。');
    sessionRenameInput.focus();
    return;
  }
  const { projectName, session, list, trigger } = pendingSessionManagement;
  const save = sessionRenameForm.querySelector('[type="submit"]');
  save.disabled = true;
  try {
    const renamed = await window.ataraxia.sessions.rename(projectName, session.id, sessionRenameInput.value);
    if (selectedSession?.projectName === projectName && selectedSession.id === session.id) {
      selectedSession.title = renamed.title;
      selectedSessionView.update(formatUi`${projectName} / ${renamed.title}`);
    }
    sessionRenameDialog.close('renamed');
    await Promise.all([refreshSessions(projectName, list), refreshRecentSessions()]);
    projectStatus.textContent = translate('セッション名を変更しました。');
    if (trigger?.isConnected) trigger.focus();
  } catch (error) {
    const message = error?.code === 'SESSION_TITLE_INVALID'
      ? translate('セッション名は1～64文字で入力してください。')
      : translate('セッション名を変更できませんでした。');
    if (sessionRenameDialog.open) document.querySelector('#session-rename-error').textContent = message;
    else reportProjectOperationFailure(message);
  } finally { save.disabled = false; }
});

sessionDeleteCancel.addEventListener('click', () => sessionDeleteDialog.close('cancelled'));
sessionDeleteDialog.addEventListener('cancel', (event) => {
  if (sessionDeleteConfirm.disabled) event.preventDefault();
});
sessionDeleteDialog.addEventListener('close', () => {
  const deleted = sessionDeleteDialog.returnValue === 'deleted';
  const target = pendingSessionManagement;
  if (!deleted && target?.trigger?.isConnected) target.trigger.focus();
  pendingSessionManagement = undefined;
});
sessionDeleteConfirm.addEventListener('click', async () => {
  if (!pendingSessionManagement || sessionDeleteConfirm.disabled) return;
  const { projectName, session, list } = pendingSessionManagement;
  sessionDeleteConfirm.disabled = true;
  sessionDeleteCancel.disabled = true;
  try {
    await window.ataraxia.sessions.delete(projectName, session.id);
    sessionDraftStore.deleteSession(projectName, session.id);
    if (selectedSession?.projectName === projectName && selectedSession.id === session.id) {
      sessionSelectionRevision += 1;
      clearPromptInspection();
      selectedSession = undefined;
      document.dispatchEvent(new Event('gui-background-context-changed'));
      document.querySelector('#conversation-agent-permissions').disabled = true;
      sessionHistoryLoader.cancel();
      conversationSessionControls.hidden = true;
      conversationRequest.value = '';
      conversationRequest.disabled = true;
      conversationSubmit.disabled = true;
      selectedSessionView.update(translate('セッションが選択されていません。'));
      renderConversation({ entries: [] });
      updatePromptAutocompleteAvailability();
      expandedComposerController.updateVisibility();
    }
    sessionDeleteDialog.close('deleted');
    await Promise.all([refreshSessions(projectName, list), refreshRecentSessions()]);
    projectStatus.textContent = translate('セッションを削除しました。');
  } catch (error) {
    sessionDeleteStatus.textContent = error?.code === 'SESSION_ACTIVITY_ACTIVE'
      ? translate('Workflow実行中のセッションは削除できません。')
      : error?.code === 'SESSION_BUSY'
        ? translate('復旧が必要な処理データがあるため削除できません。')
        : translate('セッションを削除できませんでした。セッションの状態を確認してください。');
  } finally {
    sessionDeleteConfirm.disabled = false;
    sessionDeleteCancel.disabled = false;
  }
});

function updatePromptAutocompleteAvailability() {
  promptAutocompleteButton.disabled = !selectedSession || conversationRequest.disabled
    || promptAutocompleteOperationId !== undefined || !conversationRequest.value.trim();
}

function cancelPromptAutocomplete() {
  const operationId = promptAutocompleteOperationId;
  promptAutocompleteOperationId = undefined;
  if (operationId) window.ataraxia.promptAutocomplete.cancel(operationId).catch(() => {});
  updatePromptAutocompleteAvailability();
}

async function requestPromptAutocomplete() {
  if (promptAutocompleteButton.disabled || promptAutocompleteOperationId) return;
  const draft = conversationRequest.value;
  const session = { projectName: selectedSession.projectName, id: selectedSession.id };
  const operationId = crypto.randomUUID();
  promptAutocompleteOperationId = operationId;
  updatePromptAutocompleteAvailability();
  projectStatus.textContent = translate('ローカルモデルで補完候補を作成しています。');
  try {
    const suggestion = await window.ataraxia.promptAutocomplete.suggest(operationId, draft);
    if (promptAutocompleteOperationId !== operationId) return;
    promptAutocompleteOperationId = undefined;
    updatePromptAutocompleteAvailability();
    if (conversationRequest.value !== draft || selectedSession?.projectName !== session.projectName
        || selectedSession?.id !== session.id || suggestion.draft !== draft) {
      projectStatus.textContent = translate('下書きまたはセッションが変わったため、補完候補を破棄しました。');
      return;
    }
    promptAutocompleteReviewDraft = draft;
    promptAutocompleteFocusTarget = promptAutocompleteButton;
    promptAutocompleteReview.value = suggestion.completion;
    promptAutocompleteStatus.textContent = '';
    promptAutocompleteDialog.showModal();
    promptAutocompleteReview.focus();
  } catch {
    if (promptAutocompleteOperationId !== operationId) return;
    promptAutocompleteOperationId = undefined;
    updatePromptAutocompleteAvailability();
    reportProjectOperationFailure(translate('文章を補完できませんでした。ローカルモデルの接続を確認してください。'));
  }
}

conversationRequest.addEventListener('input', () => {
  if (temporarySessionView?.active) return;
  if (selectedSession) sessionDraftStore.set(selectedSession.projectName, selectedSession.id, conversationRequest.value);
  renderDraftInputSources();
  if (promptAutocompleteOperationId) cancelPromptAutocomplete();
  if (promptAutocompleteReviewDraft !== undefined && conversationRequest.value !== promptAutocompleteReviewDraft) {
    promptAutocompleteReviewDraft = undefined;
    promptAutocompleteFocusTarget = conversationRequest;
    if (promptAutocompleteDialog.open) promptAutocompleteDialog.close();
    projectStatus.textContent = translate('下書きが変更されたため、補完候補を破棄しました。');
  }
  updatePromptAutocompleteAvailability();
  updateRequestQueuePresentation();
  void refreshReporterContinuationAvailability();
});
promptAutocompleteButton.addEventListener('click', requestPromptAutocomplete);
promptAutocompleteCancel.addEventListener('click', () => promptAutocompleteDialog.close());
promptAutocompleteAccept.addEventListener('click', () => {
  const result = completePromptAutocompleteReview(promptAutocompleteReviewDraft ?? '', conversationRequest.value,
    promptAutocompleteReview.value, true);
  if (result.status === 'stale') {
    promptAutocompleteReviewDraft = undefined;
    promptAutocompleteFocusTarget = conversationRequest;
    promptAutocompleteDialog.close();
    projectStatus.textContent = translate('下書きが変更されたため、補完候補を破棄しました。');
    return;
  }
  promptAutocompleteReviewDraft = undefined;
  promptAutocompleteFocusTarget = conversationRequest;
  promptAutocompleteDialog.close();
  conversationRequest.value = result.text;
  conversationRequest.setSelectionRange(result.text.length, result.text.length);
  conversationRequest.dispatchEvent(new Event('input', { bubbles: true }));
  conversationRequest.focus();
  projectStatus.textContent = translate('補完候補を下書きへ追加しました。送信前に編集できます。');
});
promptAutocompleteDialog.addEventListener('close', () => {
  if (promptAutocompleteReviewDraft !== undefined) {
    promptAutocompleteReviewDraft = undefined;
    promptAutocompleteStatus.textContent = translate('補完候補を破棄しました。');
    projectStatus.textContent = translate('補完候補を破棄しました。');
  }
  updatePromptAutocompleteAvailability();
});
window.addEventListener('beforeunload', () => {
  cancelPromptAutocomplete();
  if (promptAutocompleteDialog.open) promptAutocompleteDialog.close();
});
let modelSettingsSnapshot;
let modelProfileCreating = false;
let modelProfileEditorId = '';
let modelProfileEditorBaseline = '';
const jsonRepairDialog = document.querySelector('#json-repair-dialog');
const jsonRepairQueue = [];
let activeJsonRepairRequest;

function showNextJsonRepairRequest() {
  if (activeJsonRepairRequest || jsonRepairQueue.length === 0) return;
  activeJsonRepairRequest = jsonRepairQueue.shift();
  const request = activeJsonRepairRequest;
  document.querySelector('#json-repair-problem').textContent = request.problem === 'invalid_utf8'
    ? translate('検出した問題: UTF-8文字コードを読み取れません。')
    : translate('検出した問題: JSON構文が不完全または不正です。');
  document.querySelector('#json-repair-path').textContent = request.path;
  document.querySelector('#json-repair-recovered').textContent = request.recovered.join(', ') || translate('なし');
  document.querySelector('#json-repair-defaulted').textContent = request.defaulted.join(', ') || translate('なし');
  document.querySelector('#json-repair-backup').textContent = request.backup_path;
  jsonRepairDialog.showModal();
  document.querySelector('#json-repair-cancel').focus();
}

function finishJsonRepairRequest(approved) {
  if (!activeJsonRepairRequest) return;
  const requestId = activeJsonRepairRequest.requestId;
  activeJsonRepairRequest = undefined;
  if (jsonRepairDialog.open) jsonRepairDialog.close();
  window.ataraxia.jsonRepair.respond(requestId, approved);
  showNextJsonRepairRequest();
}

window.ataraxia.jsonRepair.onRequest((request) => {
  jsonRepairQueue.push(request);
  showNextJsonRepairRequest();
});
document.querySelector('#json-repair-cancel').addEventListener('click', () => finishJsonRepairRequest(false));
document.querySelector('#json-repair-confirm').addEventListener('click', () => finishJsonRepairRequest(true));
jsonRepairDialog.addEventListener('cancel', (event) => {
  event.preventDefault();
  finishJsonRepairRequest(false);
});
window.ataraxia.jsonRepair.onCompleted((result) => {
  document.querySelector('#json-repair-status').textContent =
    formatUiTranslation(localeData.targetLocale, 'gui_json_repair_success');
});

function chooseConversationImport(choices) {
  conversationImportChoiceStatus.textContent = '';
  renderReactElements(conversationImportChoiceOptions, [reactRuntime.createElement(reactRuntime.ConversationImportChoices, {
    key: ++conversationImportChoiceRevision, choices, translate,
  })]);
  conversationImportChoiceDialog.showModal();
  return new Promise((resolve) => {
    const finish = (value) => {
      conversationImportChoiceForm.removeEventListener('submit', submit);
      conversationImportChoiceCancel.removeEventListener('click', cancel);
      conversationImportChoiceDialog.removeEventListener('cancel', cancelEvent);
      if (conversationImportChoiceDialog.open) conversationImportChoiceDialog.close();
      resolve(value);
    };
    const submit = (event) => {
      event.preventDefault();
      const selected = conversationImportChoiceOptions.querySelector('input[name="conversation-import-choice"]:checked');
      if (!selected) {
        conversationImportChoiceStatus.textContent = translate('取り込む会話を選択してください。');
        return;
      }
      finish(selected.value);
    };
    const cancel = () => finish(null);
    const cancelEvent = (event) => { event.preventDefault(); finish(null); };
    conversationImportChoiceForm.addEventListener('submit', submit);
    conversationImportChoiceCancel.addEventListener('click', cancel);
    conversationImportChoiceDialog.addEventListener('cancel', cancelEvent);
  });
}
let currentConversation = { entries: [] };
let conversationPageSession = '';
let conversationRenderRevision = 0;
let conversationVisibleCount = 40;
let pendingConversationRegeneration;
let conversationRoleplayIcons = {};
let roleplayIconRevision = 0;
async function refreshConversationRoleplayIcons(project, session) {
  const revision = ++roleplayIconRevision;
  conversationRoleplayIcons = {};
  try {
    const icons = await roleplayUi.conversationIcons(project, session);
    if (revision !== roleplayIconRevision || selectedSession?.projectName !== project || selectedSession?.id !== session) return;
    conversationRoleplayIcons = icons;
    renderConversation(currentConversation, false);
  } catch { /* 画像を取得できない場合は画像なしで表示する。 */ }
}
let pendingConversationRetry;
let narrationAdapter;
let activeNarration;
function updateNarrationButtons(active) {
  for (const button of conversationList.querySelectorAll('button[data-narrate-entry-index]')) {
    const current = active && activeNarration?.session === (selectedSession && sessionKey(selectedSession))
      && activeNarration.index === Number(button.dataset.narrateEntryIndex);
    setConversationNarrationState(button, Boolean(current), translate);
  }
}
function getNarrationAdapter() {
  narrationAdapter ??= createChromiumNarrationAdapter({ onStateChange(state) {
    updateNarrationButtons(state !== 'idle');
    if (state === 'idle') activeNarration = undefined;
  } });
  return narrationAdapter;
}
let pendingMessageTranslation;
let pendingConversationQuoteSelection;
let savedComposerQuoteSelection;

for (const eventName of ['input', 'select', 'keyup', 'pointerup']) {
  conversationRequest.addEventListener(eventName, () => {
    if (eventName !== 'input' && document.activeElement !== conversationRequest) return;
    savedComposerQuoteSelection = { draftText: conversationRequest.value,
      selectionStart: conversationRequest.selectionStart,
      selectionLength: conversationRequest.selectionEnd - conversationRequest.selectionStart };
  });
}
let quickRequestCatalogs = new Map();
const quickRequestDraftStagers = new WeakMap();
let pendingQuickRequest;
let quickRequestVariableRevision = 0;
let pendingResponseRefinement;
let personalMemorySearchRevision = 0;
let personalMemoryInsertTarget;

async function openPromptVersionManager(scope, target, trigger, importDraft) {
  const request = { scope, ...(scope === 'project' ? { projectName: target } : target) };
  const candidates = importDraft === undefined ? [] : validatePromptVersions(importDraft, scope);
  if (importDraft !== undefined && (scope !== 'project' || !candidates.length)) throw new TypeError('Invalid history import.');
  trigger.disabled = true;
  try {
    const versions = await window.ataraxia.promptVersions.list(request);
    promptVersionTarget.textContent = scope === 'project'
      ? formatUi`保存先: プロジェクト「${target}」`
      : formatUi`保存先: セッション「${target.sessionTitle}」`;
    promptVersionStatus.textContent = versions.length === 0 ? translate('履歴はありません。現在の内容に版名を付けて保存できます。') : '';
    const renderVersions = () => reactOptions.update(promptVersionSelect, versions.map((version) => ({
      value: version.name, label: formatUi`${version.name}  [${version.created_at}]`,
    })));
    renderVersions();
    promptVersionName.value = '';
    promptVersionImport.hidden = !candidates.length;
    promptVersionImportSelect.replaceChildren(...candidates.map((version, index) => {
      const option = document.createElement('option');
      option.value = String(index); option.textContent = version.name; return option;
    }));
    const showImport = () => {
      const version = candidates[Number(promptVersionImportSelect.value)];
      promptVersionImportPreview.textContent = version ? JSON.stringify(version, null, 2) : '';
      promptVersionName.value = version?.name ?? '';
    };
    if (candidates.length) showImport();
    promptVersionConfirmOverwrite.checked = false;
    promptVersionRestore.disabled = true;
    promptVersionDialog.showModal();
    promptVersionName.focus();
    await new Promise((resolve) => {
      let operationPending = false;
      const finish = () => {
        promptVersionSave.removeEventListener('click', save);
        promptVersionRestore.removeEventListener('click', restore);
        promptVersionClose.removeEventListener('click', close);
        promptVersionSelect.removeEventListener('change', updateRestoreState);
        promptVersionConfirmOverwrite.removeEventListener('change', updateRestoreState);
        promptVersionImportSelect.removeEventListener('change', showImport);
        promptVersionImportSave.removeEventListener('click', importVersion);
        promptVersionImport.hidden = true;
        promptVersionImportSelect.replaceChildren();
        promptVersionImportPreview.textContent = '';
        promptVersionForm.removeEventListener('submit', preventSubmit);
        promptVersionDialog.removeEventListener('cancel', cancelEvent);
        promptVersionDialog.removeEventListener('close', restoreFocus);
        trigger.focus();
        resolve();
      };
      const restoreFocus = () => trigger.focus();
      const updateRestoreState = () => {
        promptVersionRestore.disabled = operationPending || promptVersionSelect.options.length === 0
          || !promptVersionSelect.value || !promptVersionConfirmOverwrite.checked;
      };
      const setOperationPending = (pending) => {
        operationPending = pending;
        promptVersionSave.disabled = pending;
        promptVersionClose.disabled = pending;
        promptVersionImportSave.disabled = pending;
        promptVersionImportSelect.disabled = pending;
        updateRestoreState();
      };
      const preventSubmit = (event) => event.preventDefault();
      const close = () => { if (!operationPending) { promptVersionDialog.close('closed'); finish(); } };
      const cancelEvent = (event) => { event.preventDefault(); close(); };
      const save = async () => {
        if (operationPending) return;
        const name = promptVersionName.value.trim();
        if (!name) { promptVersionStatus.textContent = translate('保存する版名を入力してください。'); promptVersionName.focus(); return; }
        setOperationPending(true);
        try {
          const saved = await window.ataraxia.promptVersions.save({ ...request, name });
          const existing = versions.findIndex((version) => version.name === saved.name);
          if (existing < 0) versions.push(saved);
          else versions[existing] = saved;
          renderVersions(); promptVersionSelect.value = saved.name;
          promptVersionName.value = ''; promptVersionConfirmOverwrite.checked = false; updateRestoreState();
          promptVersionStatus.textContent = formatUi`「${saved.name}」を履歴に保存しました。`;
        } catch (error) {
          promptVersionStatus.textContent = error?.code === 'PROMPT_VERSIONS_INVALID'
            ? translate('版名が重複しているか、入力または履歴が上限を超えています。保存内容は変更されていません。')
            : translate('プロンプト履歴を保存できませんでした。保存先を確認してください。');
        } finally { setOperationPending(false); }
      };
      const restore = async () => {
        const name = promptVersionSelect.value;
        if (operationPending || !name || !promptVersionConfirmOverwrite.checked) return;
        setOperationPending(true);
        try {
          await window.ataraxia.promptVersions.restore({ ...request, name });
          promptVersionStatus.textContent = formatUi`「${name}」を復元しました。共通プロンプトと部品を上書きしました。`;
          promptVersionConfirmOverwrite.checked = false; updateRestoreState();
        } catch {
          setPersistentOperationFeedback(promptVersionStatus, translate('プロンプト履歴を復元できませんでした。保存先と履歴を確認してください。'));
        } finally { setOperationPending(false); }
      };
      const importVersion = async () => {
        const index = Number(promptVersionImportSelect.value), version = candidates[index];
        const name = promptVersionName.value.trim();
        if (operationPending || !version || !name) return;
        setOperationPending(true);
        try {
          const saved = await window.ataraxia.promptVersions.importVersion({ ...request, name, version });
          versions.push(saved); renderVersions(); promptVersionSelect.value = saved.name;
          candidates[index] = null;
          promptVersionImportSelect.querySelector('option[value="' + index + '"]')?.remove();
          promptVersionImport.hidden = !promptVersionImportSelect.options.length;
          showImport(); promptVersionConfirmOverwrite.checked = false; updateRestoreState();
          promptVersionStatus.textContent = formatUi`「${saved.name}」を履歴に保存しました。`;
        } catch {
          promptVersionStatus.textContent = translate('版名が重複しているか、入力または履歴が上限を超えています。保存内容は変更されていません。');
        } finally { setOperationPending(false); }
      };
      promptVersionSave.addEventListener('click', save);
      promptVersionRestore.addEventListener('click', restore);
      promptVersionImportSelect.addEventListener('change', showImport);
      promptVersionImportSave.addEventListener('click', importVersion);
      promptVersionClose.addEventListener('click', close);
      promptVersionSelect.addEventListener('change', updateRestoreState);
      promptVersionConfirmOverwrite.addEventListener('change', updateRestoreState);
      promptVersionForm.addEventListener('submit', preventSubmit);
      promptVersionDialog.addEventListener('cancel', cancelEvent);
      promptVersionDialog.addEventListener('close', restoreFocus, { once: true });
      updateRestoreState();
    });
  } catch {
    reportProjectOperationFailure(translate('プロンプト履歴を読み込めませんでした。保存先を確認してください。'));
  } finally { trigger.disabled = false; }
}

async function loadGuiTheme() {
  const theme = await window.ataraxia.guiTheme.get();
  applyGuiTheme(document, theme);
  guiThemeSelection.setCommittedSelection(theme.selection);
  guiThemeStatus.textContent = '';
  guiDisplaySettings = await window.ataraxia.guiTheme.getDisplaySettings();
  guiDensity.value = guiDisplaySettings.density;
  guiFontFamily.value = guiDisplaySettings.fontFamily;
  guiFontScale.value = String(guiDisplaySettings.fontScalePercent);
  guiConversationWidth.value = String(guiDisplaySettings.conversationWidthPercent);
  guiRoleplayIconSize.value = String(guiDisplaySettings.roleplayIconSize);
  guiReduceMotion.checked = guiDisplaySettings.reduceMotion;
  guiAutoScroll.checked = guiDisplaySettings.autoScroll;
  const surface = guiDisplaySettings.panelSurface;
  guiPanelOpacity.value = String(surface.opacityPercent);
  guiPanelBlur.value = String(surface.blurPixels);
  guiPanelBlurDisabled.checked = surface.blurDisabled;
  applyGuiDisplaySettings();
}

function syncGuiPanelControls() {
  const enabled = document.documentElement.dataset.guiBackground === 'true';
  guiPanelOpacity.disabled = guiPanelBlurDisabled.disabled = guiPanelReset.disabled = !enabled;
  guiPanelBlur.disabled = !enabled || guiPanelBlurDisabled.checked;
}

function readGuiPanelSurface() {
  return { opacityPercent: Number(guiPanelOpacity.value), blurPixels: Number(guiPanelBlur.value),
    blurDisabled: guiPanelBlurDisabled.checked };
}

const displaySettingsPreview = connectDisplaySettingsPreview({ document, translate, runtime: reactRuntime });
function applyGuiDisplaySettings() {
  document.documentElement.dataset.density = guiDisplaySettings.density;
  document.documentElement.dataset.fontFamily = guiDisplaySettings.fontFamily;
  const layout = getConversationReadingLayout(guiDisplaySettings);
  conversationList.style.fontSize = `${layout.fontSizePx}px`;
  conversationList.style.setProperty('--roleplay-icon-size', `${guiDisplaySettings.roleplayIconSize}px`);
  document.querySelector('#gui-roleplay-icon-size-value').value = `${guiDisplaySettings.roleplayIconSize} px`;
  conversationList.style.setProperty('--conversation-panel-width', `${layout.widthPercent}%`);
  conversationList.style.setProperty('--conversation-panel-max-width', `${layout.maxWidthCh}ch`);
  document.documentElement.dataset.reduceMotion = String(guiDisplaySettings.reduceMotion);
  applyGuiPanelSurface(document, guiDisplaySettings.panelSurface);
  syncGuiPanelControls();
  document.querySelector('#gui-panel-opacity-value').value = `${guiDisplaySettings.panelSurface.opacityPercent}%`;
  document.querySelector('#gui-panel-blur-value').value = `${guiDisplaySettings.panelSurface.blurPixels} px`;
  document.querySelector('#gui-font-scale-value').value = `${guiDisplaySettings.fontScalePercent}%`;
  document.querySelector('#gui-conversation-width-value').value = `${guiDisplaySettings.conversationWidthPercent}%`;
  displaySettingsPreview.update();
}

async function saveGuiDisplaySettings() {
  const candidate = { density: guiDensity.value, fontFamily: guiFontFamily.value, fontScalePercent: Number(guiFontScale.value), conversationWidthPercent: Number(guiConversationWidth.value),
    roleplayIconSize: Number(guiRoleplayIconSize.value),
    reduceMotion: guiReduceMotion.checked, autoScroll: guiAutoScroll.checked, panelSurface: readGuiPanelSurface() };
  try {
    guiDisplaySettings = await window.ataraxia.guiTheme.setDisplaySettings(candidate);
    applyGuiDisplaySettings();
    guiDisplayStatus.textContent = translate('表示設定を保存しました。');
  } catch {
    setPersistentOperationFeedback(guiDisplayStatus, translate('表示設定を保存できませんでした。'));
    await loadGuiTheme().catch(() => {});
  }
}

for (const control of [guiFontScale, guiConversationWidth, guiRoleplayIconSize]) control.addEventListener('input', () => {
  guiDisplaySettings.fontScalePercent = Number(guiFontScale.value);
  guiDisplaySettings.conversationWidthPercent = Number(guiConversationWidth.value);
  guiDisplaySettings.roleplayIconSize = Number(guiRoleplayIconSize.value);
  applyGuiDisplaySettings();
});
for (const control of [guiFontScale, guiConversationWidth, guiRoleplayIconSize]) control.addEventListener('change', saveGuiDisplaySettings);
guiDensity.addEventListener('change', saveGuiDisplaySettings);
guiFontFamily.addEventListener('change', saveGuiDisplaySettings);
for (const control of [guiReduceMotion, guiAutoScroll]) control.addEventListener('change', saveGuiDisplaySettings);
for (const control of [guiPanelOpacity, guiPanelBlur, guiPanelBlurDisabled]) {
  control.addEventListener('input', () => {
    guiDisplaySettings.panelSurface = readGuiPanelSurface();
    applyGuiDisplaySettings();
  });
  control.addEventListener('change', saveGuiDisplaySettings);
}
guiPanelReset.addEventListener('click', () => {
  guiPanelOpacity.value = '80';
  guiPanelBlur.value = '0';
  guiPanelBlurDisabled.checked = false;
  guiDisplaySettings.panelSurface = readGuiPanelSurface();
  applyGuiDisplaySettings();
  void saveGuiDisplaySettings();
});
document.addEventListener('gui-background-changed', syncGuiPanelControls);

const guiThemeSelection = connectGuiThemeSelection({ select: guiThemeSelect,
  save: (selection) => window.ataraxia.guiTheme.set(selection),
  apply: (theme) => applyGuiTheme(document, theme),
  notify: (status) => {
    const [message] = resolveUiTranslationKeys(localeData.targetLocale,
      [status === 'saved' ? 'gui_theme_saved' : 'gui_theme_save_failed']);
    if (status === 'saved') guiThemeStatus.textContent = message;
    else reportProjectOperationFailure(message);
  },
});

window.ataraxia.guiTheme.onSystemChanged((theme) => {
  applyGuiTheme(document, theme);
});
let searchRevision = 0;
let cancelSessionSearchInput = () => {};
cancelSessionSearchInput = connectSessionSearchInput({
  input: projectSessionSearch,
  beforeSearch(query) {
    setSessionSearchResultsBusy({ projectList, recentSessionList }, true);
    projectSessionSearchStatus.textContent = query.trim() ? translate('検索中…') : '';
    return ++searchRevision;
  },
  search: (query, revision) => { void applyProjectSessionFilter(query, revision); },
});

async function applyProjectSessionFilter(query = projectSessionSearch.value, revision = ++searchRevision) {
  cancelSessionSearchInput();
  if (revision !== searchRevision) return;
  setSessionSearchResultsBusy({ projectList, recentSessionList }, true);
  try {
    if (!query.trim()) {
      for (const projectRow of getProjectRows()) {
        projectRow.hidden = false;
        for (const button of projectRow.querySelectorAll('[data-session-select]')) button.closest('li').hidden = false;
      }
      for (const [index, button] of [...recentSessionList.querySelectorAll('[data-recent-session-select]')].entries()) {
        button.closest('li').hidden = index >= 10;
      }
      projectSessionSearchStatus.textContent = '';
      return;
    }
    const matches = await window.ataraxia.sessions.search(query);
    if (revision !== searchRevision) return;
    const keys = new Set(matches.map(({ projectName, session }) => `${projectName}::${session.id}`));
    let visibleProjects = 0;
    let visibleSessions = 0;
    for (const projectRow of getProjectRows()) {
      const projectName = projectRow.dataset.projectName;
      const sessionButtons = [...projectRow.querySelectorAll('[data-session-select]')];
      const loadedSessionIds = new Set(sessionButtons.map((button) => button.dataset.sessionId));
      const archivedMatches = matches.filter(({ projectName: matchProject, session }) =>
        matchProject === projectName && session.archived === true && !loadedSessionIds.has(session.id));
      const projectNameMatch = query.trim() && !query.includes(':')
        && projectName.toLowerCase().includes(query.trim().toLowerCase());
      let projectVisible = Boolean(projectNameMatch || archivedMatches.length);
      visibleSessions += archivedMatches.length;
      for (const button of sessionButtons) {
        const visible = projectNameMatch || keys.has(`${projectName}::${button.dataset.sessionId}`);
        button.closest('li').hidden = !visible;
        projectVisible ||= visible;
        if (visible) visibleSessions += 1;
      }
      projectRow.hidden = !projectVisible;
      if (projectVisible) visibleProjects += 1;
    }
    for (const button of recentSessionList.querySelectorAll('[data-recent-session-select]')) {
      const projectName = button.dataset.projectName;
      const visible = keys.has(`${projectName}::${button.dataset.recentSessionSelect}`)
        || (query.trim() && !query.includes(':') && projectName.toLowerCase().includes(query.trim().toLowerCase()));
      button.closest('li').hidden = !visible;
    }
    if (!query.trim()) projectSessionSearchStatus.textContent = '';
    else if (visibleProjects) {
      projectSessionSearchStatus.textContent = formatSessionSearchStatus({ language: localeData.language,
        projectCount: visibleProjects, sessionCount: visibleSessions,
        formatJapanese: (projectCount, sessionCount) => formatUi`${projectCount}件のプロジェクト、${sessionCount}件のセッションが一致しました。` });
    } else projectSessionSearchStatus.textContent = translate('一致するセッションはありません。');
  } catch {
    if (revision === searchRevision) setPersistentOperationFeedback(projectSessionSearchStatus, translate('検索できませんでした。'));
  } finally {
    if (revision === searchRevision) setSessionSearchResultsBusy({ projectList, recentSessionList }, false);
  }
}

function connectConversationQuoteSource(wrapper, text, sourceId) {
  const body = wrapper.querySelector('[data-quote-source-id]');
  renderMarkdown(document, body, text);
  return () => {};
}

function appendReactPendingConversationRequest(request) {
  const model = projectPendingConversationRequest(request, translate);
  if (!model) return null;
  const item = document.createElement('li');
  item.dataset.entryKind = 'user_query';
  item.dataset.pendingRequest = 'true';
  item.setAttribute('aria-label', model.label);
  renderReactElements(item, [reactRuntime.createElement(reactRuntime.PendingConversationRequestContents, {
    model, translate, mountQuote: connectConversationQuoteSource,
  })]);
  conversationList.append(item);
  return item;
}

const countDisplayedMessageTokens = (text, sourceKind) => window.ataraxia.conversation.countBodyTokens({ text, sourceKind });

function renderConversation(conversation, scrollToLatest = guiDisplaySettings.autoScroll) {
  if (temporarySessionView?.active) { currentConversation = conversation; return; }
  const focusedComparisonRequest = conversationList.contains(document.activeElement)
    ? document.activeElement?.dataset?.compareModelsRequestId : undefined;
  if (conversationList.querySelector('[data-stream-preview]') && !isConversationNearBottom()) scrollToLatest = false;
  closeConversationMenus();
  disposeReactLists((root) => conversationList.contains(root) && root.matches('.conversation-pending-workflow, [data-pending-request]'));
  if (activeNarration && activeNarration.session !== (selectedSession && sessionKey(selectedSession))) {
    narrationAdapter?.stop();
  }
  currentConversation = conversation;
  const backgroundAnswer = lastConfirmedBackgroundAnswer(conversation.entries);
  if (selectedSession && backgroundAnswer) document.dispatchEvent(new CustomEvent('gui-background-final-answer', {
    detail: { ...backgroundAnswer, context: { project: selectedSession.projectName, session: selectedSession.id } },
  }));
  const pageSession = selectedSession ? sessionKey(selectedSession) : '';
  if (pageSession !== conversationPageSession) {
    conversationPageSession = pageSession;
    conversationVisibleCount = 40;
  }
  const page = getConversationDisplayPage(conversation.entries.length, conversationVisibleCount);
  conversationLoadEarlier.hidden = page.hiddenCount === 0;
  conversationList.dataset.timeOnHover = String(applicationConfig.gui?.time_on_hover !== false);
  void refreshReporterContinuationAvailability();
  renderConversationEntries({
    documentRef: document, listElement: conversationList, conversation, translate, formatUi,
    renderRows(rows) {
      disposeStreamPreview();
      for (const child of [...conversationList.children]) if (!child.hasAttribute('data-list-key')) child.remove();
      const revision = ++conversationRenderRevision;
      const previewSession = selectedSession && { ...selectedSession };
      renderReactElements(conversationList, rows.map((model) => reactRuntime.createElement(reactRuntime.ConversationRow, {
        key: conversationRowIdentity(previewSession, model, revision), model, translate, countTokens: countDisplayedMessageTokens,
        useImageReference: previewSession ? async (entryId, index) => {
          if (selectedSession?.projectName !== previewSession.projectName || selectedSession?.id !== previewSession.id) throw new Error('Session changed.');
          return window.ataraxia.media.useAttachmentAsReference(previewSession.projectName, previewSession.id, entryId, index);
        } : undefined,
        previewMedia: previewSession ? async (entryId, index) => {
          const isCurrent = () => selectedSession?.projectName === previewSession.projectName
            && selectedSession?.id === previewSession.id;
          if (!isCurrent()) throw new Error('Session changed.');
          const result = await window.ataraxia.media.previewAttachment(previewSession.projectName, previewSession.id, entryId, index);
          if (!isCurrent()) throw new Error('Session changed.');
          return result;
        } : undefined,
        mountQuote: connectConversationQuoteSource,
        openMenu: (trigger) => {
          const item = trigger.closest('li[data-entry-kind]');
          const rect = trigger.getBoundingClientRect();
          if (item) openConversationEntryContextMenu({ target: item, clientX: rect.left, clientY: rect.bottom,
            preventDefault() {} }, item, trigger);
        },
        reviewSettingsProposal: reviewConversationSettingsProposal,
        reviewPermissionProposal: (proposal, trigger) => {
          if (selectedSession) void agentPermissionUi.open({ level: 'session', project: selectedSession.projectName,
            session: selectedSession.id }, trigger, proposal);
        },
      })));
    },
    visibleCount: page.visibleCount, autoScroll: false,
    narratingEntryIndex: activeNarration && activeNarration.session === (selectedSession && sessionKey(selectedSession)) ? activeNarration.index : undefined,
    reduceMotion: guiDisplaySettings.reduceMotion,
    roleplayIcons: conversationRoleplayIcons,
    workflowActive: Boolean(selectedSession && isSessionWorkflowActive(selectedSession.projectName, selectedSession.id)
      && activeWorkflowOperations.get(sessionKey(selectedSession))?.presentationPending !== false),
    displayOptions: {
      showRequestTime: applicationConfig.gui?.show_request_time,
      showAnswerTime: applicationConfig.gui?.show_answer_time,
      showDuration: applicationConfig.gui?.show_generation_duration,
      showWorkflow: applicationConfig.gui?.show_workflow_details,
      timeOnHover: applicationConfig.gui?.time_on_hover,
    },
  });
  void renderChangedFileLinks(conversation);
  if (scrollToLatest) conversationList.lastElementChild?.scrollIntoView({
    block: 'end', behavior: guiDisplaySettings.reduceMotion ? 'instant' : 'smooth',
  });
  const pendingOperation = selectedSession && activeWorkflowOperations.get(sessionKey(selectedSession));
  if (pendingOperation?.presentationPending && pendingOperation.request
      && !conversation.entries.slice(pendingOperation.request.baseEntryCount)
        .some((entry) => entry.kind === 'user_query' && entry.body === pendingOperation.request.body)) {
    appendReactPendingConversationRequest(pendingOperation.request);
  }
  if (applicationConfig.gui?.show_workflow_details !== false && pendingOperation?.presentationPending && !pendingOperation.direct && !pendingOperation.answerStarted) {
    appendReactPendingWorkflow(pendingOperation.progress);
  }
  if (pendingOperation?.presentationPending) renderStreamPreview(pendingOperation.progress.at(-1), pendingOperation);
  if (selectedSession) renderConversationMedia(sessionKey(selectedSession));
  conversationLatestAction.refresh();
  if (focusedComparisonRequest && document.activeElement === document.body) {
    conversationList.querySelector(`[data-compare-models-request-id="${CSS.escape(focusedComparisonRequest)}"]`)?.focus({ preventScroll: true });
  }
}

async function renderChangedFileLinks(conversation) {
  const session = selectedSession && { ...selectedSession };
  const index = conversation.entries.findLastIndex(entry => entry.kind === 'user_query');
  const request = conversation.entries[index];
  const candidate = request?.response_candidates?.find(item => item.id === request.active_candidate_id);
  const report = [...conversationList.querySelectorAll(':scope > [data-entry-kind="assistant_report"]')].at(-1);
  const content = report?.querySelector('.conversation-answer-content');
  if (!session || !content || request?.turn_status !== 'completed' || !candidate?.manifest) return;
  try {
    const files = await window.ataraxia.conversation.listWorkspaceArtifacts(session.projectName, session.id, index, candidate.id);
    if (!content.isConnected || !isSelectedSession(session) || !files.length) return;
    const list = document.createElement('ul');
    list.className = 'conversation-changed-files';
    list.setAttribute('aria-label', translate('変更ファイルを表示'));
    for (const file of files) {
      const row = document.createElement('li');
      const link = document.createElement('a');
      link.href = '#';
      link.textContent = file.relative_path;
      const preview = async () => {
        if (!file.previewable) return;
        pendingWorkspaceArtifactPreview = { session, entryIndex: index, candidateId: candidate.id };
        workspaceArtifactPreviewFocusTarget = link;
        renderReactElements(workspaceArtifactPreviewList, []);
        workspaceArtifactPreviewContent.hidden = true;
        workspaceArtifactPreviewStatus.textContent = '';
        workspaceArtifactPreviewDialog.showModal();
        try {
          const result = await window.ataraxia.conversation.readWorkspaceArtifact(session.projectName, session.id, index, candidate.id, file.relative_path);
          workspaceArtifactPreviewPath.textContent = result.relative_path + ' — SHA-256 ' + result.sha256;
          workspaceArtifactPreviewText.textContent = result.content;
          workspaceArtifactPreviewContent.hidden = false;
        } catch { setPersistentOperationFeedback(workspaceArtifactPreviewStatus, translate('成果物を読み込めませんでした。snapshotと対象ファイルを確認してください。')); }
      };
      const showMenu = event => {
        event.preventDefault();
        event.stopPropagation();
        closeConversationMenus();
        const menu = document.createElement('div');
        menu.dataset.conversationEntryContextMenu = 'true';
        menu.className = 'conversation-entry-context-menu';
        menu.setAttribute('role', 'menu');
        const add = (label, action, disabled = false) => {
          const button = createUiMenuItem(document, translate(label));
          button.disabled = disabled;
          button.addEventListener('click', () => { removeConversationMenu(menu); void action(); });
          menu.append(button);
        };
        const access = async action => {
          try { await window.ataraxia.conversation.accessWorkspaceArtifact(session.projectName, session.id, index, candidate.id, file.relative_path, action); }
          catch { setPersistentOperationFeedback(workflowStatus, translate('開けませんでした。ファイルの変更・削除やアプリの関連付けを確認してください。')); }
        };
        add('変更ファイルを表示', () => {
          pendingWorkspaceArtifactPreview = { session, entryIndex: index, candidateId: candidate.id };
          workspaceArtifactPreviewFocusTarget = link;
          renderReactElements(workspaceArtifactPreviewList, reactRuntime.createArtifactRows(files, {
            openLabel: translate('成果物を読み取り専用で開く'),
            revealLabel: translate('エクスプローラーで表示'), launchLabel: translate('既定のアプリで開く'),
            unavailableLabel: () => translate('対応していないファイル形式です。'),
          }));
          workspaceArtifactPreviewContent.hidden = true;
          workspaceArtifactPreviewStatus.textContent = '';
          workspaceArtifactPreviewDialog.showModal();
        });
        add('成果物を読み取り専用で開く', preview, !file.previewable);
        add('エクスプローラーで表示', () => access('reveal'));
        add('既定のアプリで開く', () => access('open'), !file.canOpen);
        menu.addEventListener('keydown', e => { if (e.key === 'Escape') { removeConversationMenu(menu); link.focus(); e.stopPropagation(); } });
        row.append(menu);
        menu.style.position = 'static';
        menu.querySelector('button:not(:disabled)')?.focus();
      };
      link.addEventListener('click', event => { event.preventDefault(); void preview(); });
      link.addEventListener('contextmenu', showMenu);
      link.addEventListener('keydown', event => { if (event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10')) showMenu(event); });
      row.append(link); list.append(row);
    }
    content.append(list);
  } catch { /* 保存済み成果物がない回答にはリンクを表示しない。 */ }
}

conversationLoadEarlier.addEventListener('click', () => {
  const page = getConversationDisplayPage(currentConversation.entries.length, conversationVisibleCount);
  if (!page.hiddenCount) return;
  const anchor = conversationList.firstElementChild;
  const anchorIndex = anchor?.dataset.entryIndex;
  const top = anchor?.getBoundingClientRect().top;
  conversationVisibleCount = page.nextVisibleCount;
  renderConversation(currentConversation, false);
  const restored = anchorIndex === undefined ? null : conversationList.querySelector(`[data-entry-index="${anchorIndex}"]`);
  if (restored && Number.isFinite(top)) window.scrollBy(0, restored.getBoundingClientRect().top - top);
  if (conversationLoadEarlier.hidden) conversationList.firstElementChild?.focus({ preventScroll: true });
});

async function refreshReporterContinuationAvailability() {
  const revision = ++reporterContinuationAvailabilityRevision;
  const session = selectedSession ? { ...selectedSession } : undefined;
  continueReporterButton.disabled = true;
  continueReporterButton.hidden = true;
  if (!modelAvailable || !session || conversationRequest.value.trim() || selectedReferenceAttachments.length > 0
      || selectedWorkspaceMediaAttachments.length > 0
      || currentConversation?.entries?.at(-1)?.kind !== 'assistant_report'
      || isSessionWorkflowActive(session.projectName, session.id)) return;
  try {
    const available = await window.ataraxia.conversation.canContinueReporter(session.projectName, session.id);
    if (revision !== reporterContinuationAvailabilityRevision || !isSelectedSession(session)) return;
    continueReporterButton.disabled = !available || conversationRequest.value.trim().length > 0
      || selectedReferenceAttachments.length > 0 || selectedWorkspaceMediaAttachments.length > 0 || isSessionWorkflowActive(session.projectName, session.id);
    continueReporterButton.hidden = continueReporterButton.disabled;
  } catch {
    if (revision === reporterContinuationAvailabilityRevision) continueReporterButton.disabled = true;
  }
}

async function requestFollowUpSuggestions(button) {
  if (!selectedSession || followUpOperationId) return;
  const operationId = crypto.randomUUID();
  followUpOperationId = operationId;
  followUpFocusTarget = button;
  const session = { projectName: selectedSession.projectName, id: selectedSession.id };
  const entryIndex = Number(button.dataset.followUpEntryIndex);
  const requestId = button.dataset.followUpRequestId;
  const candidateId = button.dataset.followUpCandidateId;
  button.disabled = true;
  projectStatus.textContent = translate('選択中のローカルモデルで追加候補を作成しています。');
  try {
    const result = await window.ataraxia.followUpSuggestions.suggest(operationId,
      session.projectName, session.id, entryIndex, requestId, candidateId);
    if (followUpOperationId !== operationId) return;
    followUpOperationId = undefined;
    if (selectedSession?.projectName !== session.projectName || selectedSession?.id !== session.id
        || currentConversation?.entries?.[entryIndex]?.entry_id !== requestId
        || currentConversation.entries[entryIndex]?.active_candidate_id !== candidateId) {
      projectStatus.textContent = translate('会話または選択中の回答が変わったため、追加候補を破棄しました。');
      return;
    }
    pendingFollowUp = { session, entryIndex, requestId, candidateId, origin: button };
    selectedFollowUpText = undefined;
    renderReactElements(followUpOptions, []);
    followUpStatus.textContent = '';
    followUpInsert.disabled = true;
    const renderChoices = (selectedIndex = -1) => {
      renderReactElements(followUpOptions, [reactRuntime.createElement(reactRuntime.FollowUpChoices, {
        suggestions: result.suggestions, selectedIndex, onSelect(index, text) {
          selectedFollowUpText = text;
          renderChoices(index);
          followUpInsert.disabled = false;
          followUpInsert.focus();
        },
      })]);
    };
    renderChoices();
    followUpDialog.showModal();
    followUpOptions.querySelector('button')?.focus();
  } catch {
    if (followUpOperationId !== operationId) return;
    followUpOperationId = undefined;
    reportProjectOperationFailure(translate('追加候補を作成できませんでした。ローカルモデルの接続を確認してください。'));
  } finally { button.disabled = false; }
}

async function cancelFollowUpSuggestionsForSessionChange() {
  const operationId = followUpOperationId;
  followUpOperationId = undefined;
  pendingFollowUp = undefined;
  selectedFollowUpText = undefined;
  if (followUpDialog.open) followUpDialog.close('session-changed');
  else {
    renderReactElements(followUpOptions, []);
    followUpInsert.disabled = true;
  }
  if (projectStatus.textContent === translate('選択中のローカルモデルで追加候補を作成しています。')) {
    projectStatus.textContent = '';
  }
  if (operationId) {
    try { await window.ataraxia.followUpSuggestions.cancel(operationId); } catch { /* Session navigation already invalidated the request. */ }
  }
}

followUpCancel.addEventListener('click', () => { void cancelFollowUpSuggestionsForSessionChange(); });
followUpDialog.addEventListener('cancel', (event) => {
  event.preventDefault();
  void cancelFollowUpSuggestionsForSessionChange();
});
followUpInsert.addEventListener('click', () => {
  if (!pendingFollowUp || !selectedFollowUpText || selectedSession?.projectName !== pendingFollowUp.session.projectName
      || selectedSession?.id !== pendingFollowUp.session.id) return;
  const result = `${conversationRequest.value}${conversationRequest.value ? '\n' : ''}${selectedFollowUpText}`;
  pendingFollowUp = undefined;
  selectedFollowUpText = undefined;
  followUpDialog.close('insert');
  conversationRequest.value = result;
  conversationRequest.dispatchEvent(new Event('input', { bubbles: true }));
  conversationRequest.setSelectionRange(result.length, result.length);
  conversationRequest.focus();
  projectStatus.textContent = translate('選択した候補を依頼欄へ挿入しました。送信前に編集できます。');
});
followUpDialog.addEventListener('close', () => {
  if (followUpOperationId) {
    const operationId = followUpOperationId;
    followUpOperationId = undefined;
    window.ataraxia.followUpSuggestions.cancel(operationId).catch(() => {});
  }
  const origin = pendingFollowUp?.origin;
  pendingFollowUp = undefined;
  selectedFollowUpText = undefined;
  renderReactElements(followUpOptions, []);
  followUpInsert.disabled = true;
  if (origin?.isConnected) origin.focus();
});
window.addEventListener('beforeunload', () => {
  if (followUpOperationId) window.ataraxia.followUpSuggestions.cancel(followUpOperationId).catch(() => {});
  if (followUpDialog.open) followUpDialog.close('cancel');
});

function createQuickRequestManager(projectName, openButton, returnFocus) {
  const dialog = createUiDialog(document);
  dialogLayer.append(dialog);
  dialog.classList.add('quick-request-manager');
  dialog.id = `quick-request-manager-${projectName}`;
  const titleId = `quick-request-manager-title-${projectName}`;
  dialog.setAttribute('aria-labelledby', titleId);
  renderReactElements(dialog, [reactRuntime.createElement(reactRuntime.QuickRequestFields, {
    titleId, title: translate('クイックリクエストを管理'), catalogLabel: translate('保存するテンプレートのJSON配列'),
    save: translate('クイックリクエストを保存'), importLabel: translate('Open WebUI Prompt JSONを取り込む'),
    preview: translate('取込内容を統合して確認'), cancelPreview: translate('取込プレビューを取消'), close: translate('閉じる'),
  })]);
  const form = dialog.querySelector('form');
  const catalogInput = dialog.querySelector('[data-quick-request-catalog]');
  const importInput = dialog.querySelector('[data-quick-request-import]');
  const save = form.querySelector('[type=submit]');
  const status = dialog.querySelector('[role=status]');
  const preview = dialog.querySelector('[data-quick-request-action=preview]');
  const cancelPreview = dialog.querySelector('[data-quick-request-action=cancel-preview]');
  const closeButton = dialog.querySelector('[data-quick-request-action=close]');
  let openingRevision = 0;
  let loaded;
  const restoreSavedCatalog = () => {
    catalogInput.value = JSON.stringify(quickRequestCatalogs.get(projectName) ?? [], null, 2);
    importInput.value = '';
  };
  openButton?.addEventListener('click', () => {
    openingRevision++;
    restoreSavedCatalog();
    dialog.showModal();
    loaded = loadCatalog(openingRevision);
    catalogInput.focus();
  });
  closeButton.addEventListener('click', () => dialog.close('cancel'));
  dialog.addEventListener('close', () => {
    if (dialog.open) return;
    openingRevision++;
    restoreSavedCatalog();
    if (returnFocus?.isConnected) returnFocus.focus();
  });
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!form.reportValidity()) return;
    save.disabled = true;
    try {
      const candidate = JSON.parse(catalogInput.value);
      const templates = await window.ataraxia.quickRequests.set(projectName, candidate);
      quickRequestCatalogs.set(projectName, templates);
      catalogInput.value = JSON.stringify(templates, null, 2);
      status.textContent = translate('クイックリクエストを保存しました。値の入力と送信は別操作です。');
    } catch {
      status.textContent = translate('保存できませんでした。ID、名前、依頼本文、JSON形式とサイズを確認してください。');
    } finally {
      save.disabled = false;
    }
  });
  preview.addEventListener('click', async () => {
    preview.disabled = true;
    try {
      const result = await window.ataraxia.quickRequests.previewImport(projectName, importInput.value);
      catalogInput.value = JSON.stringify(result.templates, null, 2);
      status.textContent = formatUi`${result.imported_count}件を確認しました。新規${result.added_count}件、既存IDとの重複${result.duplicate_count}件です。保存するまでは反映されません。`;
    } catch {
      status.textContent = translate('取込内容を確認できませんでした。Open WebUI JSONの形式、内容、4 MiB上限を確認してください。');
    } finally {
      preview.disabled = false;
    }
  });
  cancelPreview.addEventListener('click', () => {
    restoreSavedCatalog();
    status.textContent = translate('取込プレビューを取り消しました。保存済みの設定は変更していません。');
  });
  function loadCatalog(revision) {
    const previousCatalog = quickRequestCatalogs.get(projectName);
    catalogInput.disabled = true; importInput.disabled = true; save.disabled = true;
    preview.disabled = true; cancelPreview.disabled = true;
    return window.ataraxia.quickRequests.get(projectName).then((templates) => {
      if (revision !== openingRevision) return;
      // 別の保存操作が先に完了していた場合は、その新しい値を保持する。
      if (quickRequestCatalogs.get(projectName) === previousCatalog) quickRequestCatalogs.set(projectName, templates);
      catalogInput.value = JSON.stringify(quickRequestCatalogs.get(projectName) ?? templates, null, 2);
      catalogInput.disabled = false; importInput.disabled = false; save.disabled = false;
      preview.disabled = false; cancelPreview.disabled = false;
    }).catch(() => {
      if (revision !== openingRevision) return;
      catalogInput.value = JSON.stringify(quickRequestCatalogs.get(projectName) ?? [], null, 2);
      status.textContent = translate('保存済みQuick Requestが不正なため、この一覧を読み込めません。既存データを保持しています。');
    });
  }
  loaded = loadCatalog(openingRevision);
  quickRequestDraftStagers.set(dialog, (entries, duplicateId) => {
    const revision = openingRevision;
    const ready = duplicateId ? loaded.then(() => {
      if (!dialog.open || revision !== openingRevision || catalogInput.disabled) throw new Error('Quick request editor closed.');
      entries = duplicateLibraryEntry(JSON.parse(catalogInput.value), duplicateId);
    }) : loaded;
    return stageLibraryCatalogDraft({ loaded: ready,
      isCurrent: () => dialog.isConnected && dialog.open && revision === openingRevision && !catalogInput.disabled,
      write: value => { catalogInput.value = value; },
    }, () => entries);
  });
  return { element: dialog, loaded };
}

function localQuickRequestContext() {
  const current = new Date();
  const pad = (value) => String(value).padStart(2, '0');
  const latestRequest = [...currentConversation.entries].reverse().find((entry) => entry.kind === 'user_query');
  return {
    project: selectedSession.projectName,
    session: selectedSession.title,
    request: latestRequest?.body ?? '',
    date: `${current.getFullYear()}-${pad(current.getMonth() + 1)}-${pad(current.getDate())}`,
    time: `${pad(current.getHours())}:${pad(current.getMinutes())}`,
  };
}

function clearQuickRequestVariableForm() {
  renderReactElements(quickRequestVariableFields, [reactRuntime.createElement(reactRuntime.QuickRequestVariableFields, {
    key: ++quickRequestVariableRevision, fields: pendingQuickRequest?.fields ?? [], translate,
  })]);
}

async function insertQuickRequest(template, values, expectedSelectionRevision = sessionSelectionRevision, expectedSelection = selectedSession) {
  const context = localQuickRequestContext();
  const expanded = await window.ataraxia.quickRequests.expand(template.request, context, values);
  if (expectedSelectionRevision !== sessionSelectionRevision
      || expectedSelection?.projectName !== selectedSession?.projectName
      || expectedSelection?.id !== selectedSession?.id) return false;
  conversationRequest.value = expanded;
  conversationRequest.dispatchEvent(new Event('input', { bubbles: true }));
  conversationRequest.setSelectionRange(expanded.length, expanded.length);
  conversationRequest.focus();
  return true;
}

conversationRequest.addEventListener('keydown', (event) => {
  if (event.key !== '/' || event.shiftKey || event.altKey || event.ctrlKey || event.metaKey
      || event.isComposing || conversationRequest.value.length !== 0 || !selectedSession) return;
  const templates = quickRequestCatalogs.get(selectedSession.projectName) ?? [];
  if (templates.length === 0) return;
  event.preventDefault();
  reactOptions.update(quickRequestPicker, [{ value: '', label: translate('クイックリクエストを選択') },
    ...templates.map((template) => ({ value: template.id, label: template.name }))]);
  quickRequestPicker.hidden = false;
  quickRequestPicker.value = '';
  quickRequestPicker.focus();
});

quickRequestPicker.addEventListener('change', async () => {
  const selectionRevision = sessionSelectionRevision;
  const selection = selectedSession;
  const template = (quickRequestCatalogs.get(selection?.projectName) ?? [])
    .find((item) => item.id === quickRequestPicker.value);
  quickRequestPicker.hidden = true;
  conversationRequest.focus();
  if (!template) return;
  try {
    const fields = await window.ataraxia.quickRequests.getVariables(template.request);
    if (selectionRevision !== sessionSelectionRevision
        || selection?.projectName !== selectedSession?.projectName || selection?.id !== selectedSession?.id) return;
    if (fields.length === 0) {
      await insertQuickRequest(template, {}, selectionRevision, selection);
      return;
    }
    pendingQuickRequest = { template, fields, selectionRevision, selection };
    clearQuickRequestVariableForm();
    quickRequestVariablesDialog.showModal();
    quickRequestVariableFields.querySelector('[data-variable-name]')?.focus();
  } catch {
    if (selectionRevision === sessionSelectionRevision
        && selection?.projectName === selectedSession?.projectName && selection?.id === selectedSession?.id) {
      reportProjectOperationFailure(translate('Quick Requestの変数定義を確認できませんでした。下書きは変更していません。'));
    }
  }
});

quickRequestVariablesCancel.addEventListener('click', () => {
  quickRequestVariablesDialog.close('cancel');
  pendingQuickRequest = undefined;
  conversationRequest.focus();
});
quickRequestVariablesDialog.addEventListener('cancel', () => {
  pendingQuickRequest = undefined;
  conversationRequest.focus();
});
quickRequestVariablesForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!pendingQuickRequest || !quickRequestVariablesForm.reportValidity()) return;
  const values = Object.fromEntries([...quickRequestVariableFields.querySelectorAll('[data-variable-name]')]
    .map((control) => [control.dataset.variableName, control.type === 'checkbox' ? control.checked : control.value]));
  const pending = pendingQuickRequest;
  try {
    const inserted = await insertQuickRequest(pending.template, values, pending.selectionRevision, pending.selection);
      if (!inserted) {
        pendingQuickRequest = undefined;
        if (quickRequestVariablesDialog.open) quickRequestVariablesDialog.close('selection-changed');
        return;
      }
    quickRequestVariablesDialog.close('inserted');
    pendingQuickRequest = undefined;
  } catch {
      if (pending.selectionRevision === sessionSelectionRevision
          && pending.selection?.projectName === selectedSession?.projectName
          && pending.selection?.id === selectedSession?.id) {
        reportProjectOperationFailure(translate('変数の値を確認できませんでした。依頼の下書きは変更していません。'));
      }
  }
});

function renderRefinementTemplateOptions() {
  reactOptions.update(responseRefinementTemplate, [{ value: '', label: translate('独自の指示') },
    ...refinementTemplates.map((template) => ({ value: template.id, label: template.name }))]);
}

function resetResponseRefinementDialog() {
  refinementTemplates = [];
  renderRefinementTemplateOptions();
  responseRefinementInstruction.value = '';
  responseRefinementText.value = '';
  responseRefinementPreview.hidden = true;
  responseRefinementText.required = false;
  responseRefinementStatus.textContent = '';
  responseRefinementGenerate.disabled = false;
  responseRefinementAccept.disabled = false;
  responseRefinementCancel.disabled = false;
}

responseRefinementTemplate.addEventListener('change', () => {
  const selected = refinementTemplates.find((item) => item.id === responseRefinementTemplate.value);
  if (selected) responseRefinementInstruction.value = selected.prompt;
});

async function loadResponseRefinementTemplates(pending) {
  try {
    const templates = await window.ataraxia.responseRefinements.get(pending.source.projectName);
    if (pendingResponseRefinement !== pending) return;
    refinementTemplates = templates;
    renderRefinementTemplateOptions();
  } catch {
    if (pendingResponseRefinement === pending) setPersistentOperationFeedback(responseRefinementStatus, translate('改訂テンプレートを読み込めませんでした。'));
  }
}

async function openRefinementManager(projectName, returnFocus, duplicateId) {
  const target = { projectName, returnFocus };
  refinementManagerTarget = target;
  refinementCatalog.value = '';
  refinementCatalog.disabled = true;
  refinementManagerSave.disabled = true;
  refinementManagerStatus.textContent = '';
  refinementManager.showModal();
  try {
    const templates = await window.ataraxia.responseRefinements.get(projectName);
    if (refinementManagerTarget !== target) return;
    refinementCatalog.value = JSON.stringify(duplicateId ? duplicateLibraryEntry(templates, duplicateId) : templates, null, 2);
    refinementCatalog.disabled = false;
    refinementManagerSave.disabled = false;
    refinementCatalog.focus();
  } catch {
    if (refinementManagerTarget === target) setPersistentOperationFeedback(refinementManagerStatus, translate('改訂テンプレートを読み込めませんでした。'));
  }
}

document.querySelector('#response-refinement-manager-close').addEventListener('click', () => refinementManager.close('cancel'));
refinementManager.addEventListener('close', () => {
  const target = refinementManagerTarget;
  refinementManagerTarget = undefined;
  if (target?.returnFocus?.isConnected) target.returnFocus.focus();
});
refinementManagerForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const target = refinementManagerTarget;
  if (!target || !refinementManagerForm.reportValidity()) return;
  refinementManagerSave.disabled = true;
  try {
    const templates = await window.ataraxia.responseRefinements.set(target.projectName, JSON.parse(refinementCatalog.value));
    if (refinementManagerTarget !== target) return;
    refinementCatalog.value = JSON.stringify(templates, null, 2);
    refinementManagerStatus.textContent = translate('改訂テンプレートを保存しました。');
  } catch {
    if (refinementManagerTarget === target) setPersistentOperationFeedback(refinementManagerStatus, translate('保存できませんでした。ID、名前、指示、JSON形式とサイズを確認してください。'));
  } finally {
    if (refinementManagerTarget === target) refinementManagerSave.disabled = false;
  }
});

async function cancelResponseRefinement() {
  const pending = pendingResponseRefinement;
  pendingResponseRefinement = undefined;
  if (responseRefinementDialog.open) responseRefinementDialog.close('cancel');
  resetResponseRefinementDialog();
  if (pending?.origin?.isConnected) pending.origin.focus();
  if (pending?.preview) await window.ataraxia.conversation.cancelRefinement(pending.preview).catch(() => false);
}

function updateModelComparisonSelection() {
  const selected = [...modelComparisonProfiles.querySelectorAll('input[type="checkbox"]:checked')];
  for (const checkbox of modelComparisonProfiles.querySelectorAll('input[type="checkbox"]')) {
    checkbox.disabled = Boolean(pendingModelComparison?.running) || (!checkbox.checked && selected.length >= 4);
  }
  modelComparisonRun.disabled = Boolean(pendingModelComparison?.running) || selected.length < 2 || selected.length > 4;
}

async function openModelComparison(button) {
  const openRevision = ++modelComparisonOpenRevision;
  const selectionRevision = sessionSelectionRevision;
  const selection = selectedSession;
  const isCurrent = () => openRevision === modelComparisonOpenRevision
    && selectionRevision === sessionSelectionRevision
    && selection?.projectName === selectedSession?.projectName && selection?.id === selectedSession?.id;
  const entryIndex = Number(button.dataset.compareModelsEntryIndex);
  const entry = currentConversation.entries[entryIndex];
  const candidate = entry?.response_candidates?.find((item) => item.id === entry.active_candidate_id);
  if (!selectedSession || entry?.turn_status !== 'completed' || !candidate?.response_text?.trim()) return;
  renderReactElements(modelComparisonProfiles, []);
  modelComparisonStatus.textContent = '';
  try {
    const settings = await window.ataraxia.models.getSettings();
    if (!isCurrent()) return;
    const rows = (settings.connection_profiles ?? []).map((profile) => ({
      id: profile.id, attributes: { 'data-model-comparison-profile-id': profile.id },
      description: formatUi`${profile.name}（${profile.protocol}、${profile.host}:${profile.port}${profile.model_id ? `、${profile.model_id}` : ''}）`,
    }));
    renderReactElements(modelComparisonProfiles, [reactRuntime.createElement(reactRuntime.CheckboxRows, { rows })]);
    modelComparisonProfiles.addEventListener('change', updateModelComparisonSelection);
    pendingModelComparison = { projectName: selection.projectName, sessionId: selection.id,
      entryIndex, requestId: entry.entry_id, requestText: entry.body, sourceCandidateId: candidate.id, origin: button };
    modelComparisonFocusRequestId = entry.entry_id;
    updateModelComparisonSelection();
    modelComparisonDialog.showModal();
    modelComparisonCancel.focus();
  } catch {
    if (isCurrent()) setPersistentOperationFeedback(modelComparisonStatus, translate('接続プロファイルを読み込めませんでした。'));
  }
}

async function cancelModelComparison() {
  modelComparisonOpenRevision += 1;
  const pending = pendingModelComparison;
  pendingModelComparison = undefined;
  modelComparisonProfiles.removeEventListener('change', updateModelComparisonSelection);
  if (pending?.operationId) void window.ataraxia.conversation.cancelModelComparison(pending.operationId).catch(() => false);
  if (modelComparisonDialog.open) modelComparisonDialog.close('cancel');
  if (pending) {
    // Dialog の終了処理後に、再描画されていても同じ依頼のボタンへ戻す。
    await new Promise((resolve) => setTimeout(resolve, 0));
    const origin = resolveModelComparisonFocus() ?? pending.origin;
    origin?.focus();
    window.requestAnimationFrame(() => {
      if (document.querySelector('dialog:modal') || (origin?.isConnected && document.activeElement === origin)) return;
      if (document.activeElement !== document.body && document.activeElement?.isConnected) return;
      conversationList.querySelector(`[data-compare-models-request-id="${CSS.escape(pending.requestId)}"]`)?.focus();
    });
  }
}

modelComparisonCancel.addEventListener('click', () => {
  if (pendingModelComparison?.running) modelComparisonStatus.textContent = translate('比較を中止しています…');
  void cancelModelComparison();
});
modelComparisonDialog.addEventListener('cancel', (event) => {
  event.preventDefault();
  void cancelModelComparison();
});
modelComparisonRun.addEventListener('click', async () => {
  const pending = pendingModelComparison;
  if (!pending || pending.running) return;
  const selectedProfileIds = [...modelComparisonProfiles.querySelectorAll('input[type="checkbox"]:checked')]
    .map((checkbox) => checkbox.value);
  if (selectedProfileIds.length < 2 || selectedProfileIds.length > 4) {
    modelComparisonStatus.textContent = translate('比較プロファイルを2〜4件選択してください。');
    return;
  }
  pending.running = true;
  pending.operationId = crypto.randomUUID();
  modelComparisonCancel.textContent = translate('比較を中止');
  modelComparisonRun.textContent = translate('比較中…');
  modelComparisonStatus.textContent = translate('選択したプロファイルへ同じ依頼と検証済み回答を送信しています。');
  updateModelComparisonSelection();
  try {
    const result = await window.ataraxia.conversation.compareModels(pending.operationId, {
      projectName: pending.projectName, sessionId: pending.sessionId, entryIndex: pending.entryIndex,
      requestId: pending.requestId, requestText: pending.requestText,
      sourceCandidateId: pending.sourceCandidateId, selectedProfileIds,
    });
    if (pendingModelComparison !== pending) return;
    pendingModelComparison = undefined;
    modelComparisonProfiles.removeEventListener('change', updateModelComparisonSelection);
    modelComparisonDialog.close('complete');
    await selectSession(pending.projectName, { id: pending.sessionId, title: selectedSession?.title ?? '' });
    projectStatus.textContent = formatUiTranslation(localeData.targetLocale, 'gui_model_comparison_saved', result.candidates.length, result.failures.length);
    conversationList.querySelector(`[data-compare-models-request-id="${CSS.escape(pending.requestId)}"]`)?.focus();
  } catch {
    if (pendingModelComparison === pending) {
      setPersistentOperationFeedback(modelComparisonStatus, translate('モデル比較を完了できませんでした。接続状態と対象セッションを確認してください。'));
      pending.running = false;
      pending.operationId = undefined;
      modelComparisonCancel.textContent = translate('キャンセル');
      modelComparisonRun.textContent = translate('選択したプロファイルで比較を実行');
      updateModelComparisonSelection();
    }
  }
});

responseRefinementGenerate.addEventListener('click', async () => {
  if (!pendingResponseRefinement || !responseRefinementInstruction.reportValidity()) return;
  const pending = pendingResponseRefinement;
  responseRefinementGenerate.disabled = true;
  responseRefinementAccept.disabled = true;
  responseRefinementStatus.textContent = translate('ローカルモデルで改訂候補を生成しています…');
  try {
    const input = { ...pending.source, templateId: responseRefinementTemplate.value,
      refinementPrompt: responseRefinementInstruction.value };
    const preview = await window.ataraxia.conversation.previewRefinement(input);
    if (pendingResponseRefinement !== pending || pending.source.sessionId !== selectedSession?.id
        || pending.source.projectName !== selectedSession?.projectName) {
      await window.ataraxia.conversation.cancelRefinement(preview).catch(() => false);
      return;
    }
    pendingResponseRefinement.preview = preview;
    responseRefinementText.value = preview.revision;
    responseRefinementText.required = true;
    responseRefinementPreview.hidden = false;
    responseRefinementStatus.textContent = formatUi`改訂候補を生成しました（${preview.elapsed_ms} ms）。保存前に編集できます。`;
    responseRefinementText.focus();
  } catch (error) {
    if (pendingResponseRefinement !== pending) return;
    responseRefinementStatus.textContent = error?.code === 'REFINEMENT_SOURCE_STALE'
      ? translate('対象の回答が変更されました。会話を読み直してから再度実行してください。')
      : translate('改訂候補を生成できませんでした。ローカルモデル接続と入力内容を確認してください。');
  } finally {
    if (pendingResponseRefinement === pending) {
      responseRefinementGenerate.disabled = false;
      responseRefinementAccept.disabled = false;
    }
  }
});

responseRefinementAccept.addEventListener('click', async () => {
  if (!pendingResponseRefinement?.preview || !responseRefinementText.reportValidity()) return;
  const pending = pendingResponseRefinement;
  responseRefinementAccept.disabled = true;
  responseRefinementCancel.disabled = true;
  try {
    const conversation = await window.ataraxia.conversation.acceptRefinement(pending.preview, responseRefinementText.value);
    if (pendingResponseRefinement !== pending) return;
    if (selectedSession?.projectName === pending.source.projectName && selectedSession.id === pending.source.sessionId) {
      renderConversation(conversation);
      responseRefinementDialog.close('saved');
      pendingResponseRefinement = undefined;
      resetResponseRefinementDialog();
      conversationList.querySelector(`[data-refine-candidate-id="${CSS.escape(conversation.entries
        .find((entry) => entry.entry_id === pending.source.requestId)?.active_candidate_id ?? '')}"]`)?.focus();
      projectStatus.textContent = formatUiTranslation(localeData.targetLocale, 'gui_refined_answer_saved');
    }
  } catch {
    if (pendingResponseRefinement === pending) {
      setPersistentOperationFeedback(responseRefinementStatus, translate('回答候補を保存できませんでした。対象回答の状態を確認してください。'));
      responseRefinementAccept.disabled = false;
    }
  } finally {
    if (pendingResponseRefinement === pending) responseRefinementCancel.disabled = false;
  }
});

responseRefinementCancel.addEventListener('click', () => { void cancelResponseRefinement(); });
responseRefinementDialog.addEventListener('cancel', (event) => {
  event.preventDefault();
  void cancelResponseRefinement();
});

async function readWorkspaceArtifact(button) {
  if (!pendingWorkspaceArtifactPreview || !button) return;
  const pending = pendingWorkspaceArtifactPreview;
  button.disabled = true;
  try {
    const result = await window.ataraxia.conversation.readWorkspaceArtifact(pending.session.projectName,
      pending.session.id, pending.entryIndex, pending.candidateId, button.dataset.readWorkspaceArtifactPath);
    if (!workspaceArtifactPreviewDialog.open || pendingWorkspaceArtifactPreview !== pending
        || selectedSession?.projectName !== pending.session.projectName || selectedSession.id !== pending.session.id) return;
    workspaceArtifactPreviewPath.textContent = formatUi`${result.relative_path} — SHA-256 ${result.sha256}`;
    workspaceArtifactPreviewText.textContent = result.content;
    workspaceArtifactPreviewContent.hidden = false;
    workspaceArtifactPreviewStatus.textContent = translate('成果物の内容を読み込みました。作業対象は変更されていません。');
  } catch (error) {
    window.ataraxiaGuiSmoke?.recordArtifactPreviewReadFailure?.({ code: error?.code, message: error?.message });
    if (workspaceArtifactPreviewDialog.open && pendingWorkspaceArtifactPreview === pending) {
      setPersistentOperationFeedback(workspaceArtifactPreviewStatus, translate('成果物を読み込めませんでした。snapshotと対象ファイルを確認してください。'));
    }
  } finally { button.disabled = false; }
}

workspaceArtifactPreviewList.addEventListener('click', async (event) => {
  const control = event.target.closest('button[data-workspace-action]');
  const pending = pendingWorkspaceArtifactPreview;
  if (control && pending && isSelectedSession(pending.session)) {
    control.disabled = true;
    const status = message => {
      if (pendingWorkspaceArtifactPreview === pending && workspaceArtifactPreviewDialog.open) {
        workspaceArtifactPreviewStatus.textContent = message;
      }
    };
    status('');
    try {
      const action = await window.ataraxia.conversation.accessWorkspaceArtifact(pending.session.projectName,
        pending.session.id, pending.entryIndex, pending.candidateId, control.dataset.file, control.dataset.workspaceAction);
      status(formatUiTranslation(localeData.targetLocale, action === 'open' ? 'gui_workspace_file_opened' : 'gui_workspace_file_revealed'));
    } catch {
      status(translate('開けませんでした。ファイルの変更・削除やアプリの関連付けを確認してください。'));
    } finally { control.disabled = false; }
    return;
  }
  const button = event.target.closest('button[data-read-workspace-artifact-path]');
  if (button) await readWorkspaceArtifact(button);
});

const savedResponseDialog = document.querySelector('#saved-response-comparison');
const savedResponseChoice = document.querySelector('#saved-response-choice');
const savedResponseConfirm = document.querySelector('#saved-response-confirm');
const savedResponseStatus = document.querySelector('#saved-response-status');
let pendingSavedResponseComparison;

function openSavedResponseComparison(index, returnFocus) {
  const comparison = getSavedResponseComparison(currentConversation, index);
  if (!selectedSession || !comparison) return;
  pendingSavedResponseComparison = { comparison, session: { ...selectedSession }, returnFocus };
  reactOptions.update(savedResponseChoice, comparison.alternatives.map((candidate, index) => ({
    value: candidate.id, label: String(index + 1) + '：' + candidate.text.replace(/\s+/gu, ' ').slice(0, 80),
  })));
  document.querySelector('#saved-response-active').textContent = comparison.active.text;
  savedResponseStatus.textContent = '';
  const update = () => {
    const candidate = comparison.alternatives.find(({ id }) => id === savedResponseChoice.value);
    document.querySelector('#saved-response-alternative').textContent = candidate?.text ?? '';
    savedResponseConfirm.disabled = !candidate;
  };
  savedResponseChoice.onchange = update;
  update();
  closeConversationMenus();
  savedResponseDialog.showModal();
  document.querySelector('#saved-response-cancel').focus();
}

document.querySelector('#saved-response-cancel').addEventListener('click', () => savedResponseDialog.close());
savedResponseDialog.addEventListener('close', () => {
  const origin = pendingSavedResponseComparison?.returnFocus;
  pendingSavedResponseComparison = undefined;
  if (origin?.isConnected) origin.focus();
});
savedResponseConfirm.addEventListener('click', () => {
  const pending = pendingSavedResponseComparison;
  if (!pending) return;
  const current = getSavedResponseComparison(currentConversation, pending.comparison.entryIndex);
  const candidate = pending.comparison.alternatives.find(({ id }) => id === savedResponseChoice.value);
  if (!candidate || selectedSession?.projectName !== pending.session.projectName || selectedSession.id !== pending.session.id
      || JSON.stringify(current) !== JSON.stringify(pending.comparison)) {
    savedResponseStatus.textContent = translate('会話または回答が変わったため、比較を開き直してください。');
    savedResponseConfirm.disabled = true;
    return;
  }
  pendingSavedResponseComparison = undefined;
  savedResponseDialog.close();
  void selectConversationCandidate(pending.session, current.entryIndex, current.requestId, candidate.id);
});

async function selectConversationCandidate(session, entryIndex, requestId, candidateId) {
  try {
    const selection = await window.ataraxia.conversation.selectCandidate(session.projectName, session.id, entryIndex, requestId, candidateId);
    if (selectedSession?.projectName !== session.projectName || selectedSession.id !== session.id) return;
    if (selection.snapshot_stage === 'completed') {
      await selectSession(session.projectName, session);
      projectStatus.textContent = formatUiTranslation(localeData.targetLocale, 'gui_answer_snapshot_restored');
      conversationList.querySelector('.conversation-candidate-navigation button:not(:disabled)')?.focus();
    } else {
      const conversation = await window.ataraxia.conversation.get(session.projectName, session.id);
      if (selectedSession?.projectName !== session.projectName || selectedSession.id !== session.id) return;
      renderConversation(conversation, false);
      const answer = conversationList.querySelector('li:last-child');
      (answer?.querySelector('.conversation-candidate-navigation button:not(:disabled)') ?? answer)?.focus();
    }
  } catch {
    if (selectedSession?.projectName === session.projectName && selectedSession.id === session.id) {
      reportProjectOperationFailure(translate('回答を選択できませんでした。最新の会話状態とsnapshotを確認してください。'));
    }
  }
}

conversationList.addEventListener('click', async (event) => {
  const regenerate = event.target.closest('button[data-regenerate-answer]');
  if (regenerate && selectedSession) {
    const index = Number(regenerate.closest('li[data-entry-index]')?.dataset.entryIndex);
    const answer = currentConversation.entries[index];
    const requestIndex = answer?.parent_entry_id
      ? currentConversation.entries.findIndex(entry => entry.kind === 'user_query' && entry.entry_id === answer.parent_entry_id)
      : currentConversation.entries.findLastIndex((entry, position) => position < index && entry.kind === 'user_query');
    const request = currentConversation.entries[requestIndex];
    if (!request || (request.turn_status && request.turn_status !== 'completed')) {
      projectStatus.textContent = translate('再回答の元となる依頼が見つかりません。');
      return;
    }
    if (isSessionWorkflowActive(selectedSession.projectName, selectedSession.id)) return;
    pendingConversationRegeneration = { entryIndex: requestIndex, requestId: request.entry_id ?? null, expectedBody: request.body,
      draft: conversationRequest.value, session: { projectName: selectedSession.projectName, id: selectedSession.id } };
    conversationRequest.value = request.body;
    conversationRequest.dispatchEvent(new Event('input', { bubbles: true }));
    conversationForm.requestSubmit();
    return;
  }
  const entryAction = event.target.closest('button[data-conversation-entry-action]');
  if (entryAction && selectedSession && currentConversation) {
    const index = Number(entryAction.dataset.conversationEntryIndex);
    const entry = currentConversation.entries[index];
    const item = entryAction.closest('li[data-entry-index]');
    if (!entry || !item || !['user_query', 'assistant_report'].includes(entry.kind)) return;
    if (entryAction.dataset.conversationEntryAction === 'edit') {
      openConversationUserQueryEditor(item, index, entry.body, entryAction, entry.kind);
    } else {
      const later = currentConversation.entries.slice(index + 1);
      const requiresConfirmation = later.some((candidate) => candidate.kind === entry.kind
        || (entry.kind === 'assistant_report' && candidate.kind === 'user_query'));
      const session = { ...selectedSession };
      const revision = sessionSelectionRevision;
      const confirmed = !requiresConfirmation || await confirmConversationDeletion();
      if (!confirmed || revision !== sessionSelectionRevision || !isSelectedSession(session)) return;
      entryAction.disabled = true;
      try {
        const updated = await window.ataraxia.conversation.changeEntry(session.projectName, session.id,
          'delete', index, entry.kind, entry.body);
        if (revision === sessionSelectionRevision && isSelectedSession(session)) {
          currentConversation = updated;
          renderConversation(updated);
          projectStatus.textContent = translate('メッセージを削除しました。');
          conversationList.lastElementChild?.focus();
        }
      } catch {
        if (isSelectedSession(session)) reportProjectOperationFailure(translate('メッセージを削除できませんでした。会話を再読み込みしてください。'));
      } finally { entryAction.disabled = false; }
    }
    return;
  }
  const visibilityButton = event.target.closest('button[data-set-context-visibility-index]');
  if (visibilityButton && selectedSession) {
    const session = { ...selectedSession };
    const entryIndex = Number(visibilityButton.dataset.setContextVisibilityIndex);
    const expectedKind = visibilityButton.dataset.setContextVisibilityKind;
    const expectedBody = visibilityButton.dataset.setContextVisibilityBody;
    const includedInContext = visibilityButton.dataset.setContextVisibilityValue === 'true';
    visibilityButton.disabled = true;
    try {
      const conversation = await window.ataraxia.conversation.setEntryVisibility(session.projectName, session.id,
        entryIndex, expectedKind, expectedBody, includedInContext);
      if (selectedSession?.projectName === session.projectName && selectedSession?.id === session.id) {
        // 再描画で同じボタンが再利用される場合も、フォーカス前に有効化する。
        visibilityButton.disabled = false;
        renderConversation(conversation);
        conversationList.querySelector(`button[data-set-context-visibility-index="${entryIndex}"]:not([role="menuitem"])`)?.focus();
        projectStatus.textContent = translate(includedInContext
          ? '会話項目をエージェント文脈に含めました。' : '会話項目をエージェント文脈から除外しました。');
      }
    } catch (error) {
      if (selectedSession?.projectName === session.projectName && selectedSession?.id === session.id) {
        reportProjectOperationFailure(error?.code === 'WORKFLOW_ALREADY_RUNNING'
          ? translate('ワークフロー実行中はエージェント文脈を変更できません。')
          : translate('エージェント文脈の設定を保存できませんでした。会話を再読み込みしてください。'));
      }
    } finally { visibilityButton.disabled = false; }
    return;
  }
  const quoteButton = event.target.closest('button[data-quote-selection="true"]');
  if (quoteButton) {
    try {
      const source = quoteButton.parentElement?.querySelector('[data-quote-source-id]');
      const selection = window.getSelection();
      const range = selection?.rangeCount ? selection.getRangeAt(0) : undefined;
      const selectedNode = range?.commonAncestorContainer;
      const pending = pendingConversationQuoteSelection;
      pendingConversationQuoteSelection = undefined;
      const excerpt = pending?.action === quoteButton && pending.sourceId === source?.dataset.quoteSourceId
        ? pending.excerpt : range && source?.contains(selectedNode) && !selection.isCollapsed ? selection.toString() : '';
      if (!source || !excerpt) {
        throw new TypeError('A selection inside one conversation message is required.');
      }
      if (pending && pending.action === quoteButton && pending.draftText !== conversationRequest.value) {
        throw new Error('Composer draft changed before the quote action completed.');
      }
      const insertion = createConversationQuoteInsertion({ excerpt,
        draftText: pending?.action === quoteButton ? pending.draftText : conversationRequest.value,
        selectionStart: pending?.action === quoteButton ? pending.selectionStart : conversationRequest.selectionStart,
        selectionLength: pending?.action === quoteButton ? pending.selectionLength
          : conversationRequest.selectionEnd - conversationRequest.selectionStart });
      quoteButton.hidden = true;
      quoteButton.disabled = true;
      selection?.removeAllRanges();
      conversationRequest.value = insertion.text;
      conversationRequest.dispatchEvent(new Event('input', { bubbles: true }));
      conversationRequest.focus();
      conversationRequest.setSelectionRange(insertion.caret_index, insertion.caret_index);
    } catch {
      projectStatus.textContent = translate('選択箇所を引用できません。1500文字以内の会話本文を選択してください。');
    }
    return;
  }
  const previewArtifactsButton = event.target.closest('button[data-preview-artifacts-entry-index][data-preview-artifacts-candidate-id]');
  if (previewArtifactsButton && selectedSession) {
    const session = { ...selectedSession };
    const entryIndex = Number(previewArtifactsButton.dataset.previewArtifactsEntryIndex);
    const candidateId = previewArtifactsButton.dataset.previewArtifactsCandidateId;
    previewArtifactsButton.disabled = true;
    pendingWorkspaceArtifactPreview = { session, entryIndex, candidateId };
    workspaceArtifactPreviewFocusTarget = previewArtifactsButton;
    renderReactElements(workspaceArtifactPreviewList, []);
    workspaceArtifactPreviewContent.hidden = true;
    workspaceArtifactPreviewText.textContent = '';
    workspaceArtifactPreviewStatus.textContent = '';
    try {
      const items = await window.ataraxia.conversation.listWorkspaceArtifacts(
        session.projectName, session.id, entryIndex, candidateId);
      if (selectedSession?.projectName !== session.projectName || selectedSession.id !== session.id
          || currentConversation?.entries?.[entryIndex]?.response_candidates?.every((candidate) => candidate.id !== candidateId)) return;
      renderReactElements(workspaceArtifactPreviewList, reactRuntime.createArtifactRows(items, {
        openLabel: translate('成果物を読み取り専用で開く'),
        revealLabel: translate('エクスプローラーで表示'), launchLabel: translate('既定のアプリで開く'),
        unavailableLabel: (reason) => translate(reason === 'too_large' ? 'サイズ上限を超えています。' : '対応していないファイル形式です。'),
      }));
      if (items.length === 0) workspaceArtifactPreviewStatus.textContent = translate('プレビュー可能なテキスト成果物がありません。');
      workspaceArtifactPreviewDialog.showModal();
    } catch {
      if (selectedSession?.projectName === session.projectName && selectedSession.id === session.id
          && currentConversation?.entries?.[entryIndex]?.response_candidates?.some((candidate) => candidate.id === candidateId)) {
        setPersistentOperationFeedback(workspaceArtifactPreviewStatus, translate('成果物を読み込めませんでした。snapshotと対象ファイルを確認してください。'));
        workspaceArtifactPreviewDialog.showModal();
      }
    } finally {
      previewArtifactsButton.disabled = false;
    }
    return;
  }
  const followUpButton = event.target.closest('button[data-follow-up-entry-index]');
  if (followUpButton) {
    await requestFollowUpSuggestions(followUpButton);
    return;
  }
  const copyCodeButton = event.target.closest('button[data-copy-code-blocks]');
  if (copyCodeButton) {
    const entryIndex = Number(copyCodeButton.dataset.copyCodeEntryIndex);
    const entry = currentConversation?.entries?.[entryIndex];
    const candidate = copyCodeButton.dataset.copyCodeCandidateId
      ? entry?.response_candidates?.find((item) => item.id === copyCodeButton.dataset.copyCodeCandidateId) : null;
    const text = candidate ? (candidate.body ?? candidate.response_text ?? '') : entry?.body;
    if (typeof text !== 'string') return;
    copyCodeButton.disabled = true;
    try {
      const result = await window.ataraxia.conversation.copyCodeBlocks(text);
      projectStatus.textContent = result.status === 'copied'
        ? formatUi`コードブロックを${result.block_count}件コピーしました。`
        : translate('コピー可能なコードブロックがありません。');
    } catch {
      reportProjectOperationFailure(translate('コードブロックをコピーできませんでした。'));
    } finally {
      copyCodeButton.disabled = false;
    }
    return;
  }
  const compareButton = event.target.closest('button[data-compare-models-entry-index]');
  if (compareButton) {
    await openModelComparison(compareButton);
    return;
  }
  const selectionButton = event.target.closest('button[data-select-candidate-request-id][data-select-candidate-id]');
  if (selectionButton && selectedSession) {
    const session = { ...selectedSession };
    const entryIndex = Number(selectionButton.dataset.selectCandidateEntryIndex);
    removeConversationMenu(selectionButton.closest('[data-conversation-entry-context-menu="true"]'));
    selectionButton.disabled = true;
    try {
      await selectConversationCandidate(session, entryIndex, selectionButton.dataset.selectCandidateRequestId,
        selectionButton.dataset.selectCandidateId);
    } finally {
      selectionButton.disabled = false;
    }
    return;
  }
  const translateButton = event.target.closest('button[data-translate-entry-index]');
  if (translateButton) {
    const entry = currentConversation.entries[Number(translateButton.dataset.translateEntryIndex)];
    if (!entry || !['user_query', 'assistant_report'].includes(entry.kind)) return;
    pendingMessageTranslation = { source: entry.body, operationId: null };
    messageTranslationLanguages.select(localeData.language === 'ja' ? 'English' : 'Japanese');
    messageTranslationLanguages.validate();
    messageTranslationSource.textContent = entry.body;
    messageTranslationText.textContent = '';
    messageTranslationResult.hidden = true;
    messageTranslationStatus.textContent = translate('翻訳先を確認して実行してください。本文は会話やエージェント入力に保存されません。');
    messageTranslationLanguage.disabled = false;
    messageTranslationSubmit.disabled = false;
    messageTranslationDialog.showModal();
    messageTranslationCancel.focus();
    return;
  }
  const narrateButton = event.target.closest('button[data-narrate-entry-index]');
  if (narrateButton) {
    const index = Number(narrateButton.dataset.narrateEntryIndex);
    const session = selectedSession && sessionKey(selectedSession);
    if (activeNarration && activeNarration.session === session && activeNarration.index === index) {
      try {
        getNarrationAdapter().stop();
        projectStatus.textContent = translate('読み上げを停止しました。');
      } catch { reportProjectOperationFailure(translate('読み上げを停止できませんでした。')); }
      return;
    }
    const entry = currentConversation.entries[index];
    if (entry?.kind !== 'assistant_report') return;
    try {
      const text = convertNarrationText(entry.body);
      activeNarration = { session, index };
      if (await getNarrationAdapter().speak(text)) projectStatus.textContent = translate('最終回答を読み上げています。');
    } catch (error) {
      activeNarration = undefined;
      updateNarrationButtons(false);
      reportProjectOperationFailure(error instanceof RangeError
        ? translate('読み上げ本文が上限の32,768文字を超えています。')
        : translate('読み上げを利用できません。'));
    }
    return;
  }
  const branchButton = event.target.closest('button[data-branch-entry-index]');
  if (branchButton && selectedSession) {
    const source = { ...selectedSession };
    const entryIndex = Number(branchButton.dataset.branchEntryIndex);
    branchButton.disabled = true;
    try {
      const branch = await window.ataraxia.sessions.branch(source.projectName, source.id, entryIndex);
      await refreshProjects();
      await selectSession(source.projectName, branch);
      projectStatus.textContent = formatUiTranslation(localeData.targetLocale, 'gui_branch_from_request_created');
    } catch {
      if (selectedSession?.projectName === source.projectName && selectedSession.id === source.id) {
        reportProjectOperationFailure(translate('分岐を作成できませんでした。会話の状態と選択したターンのsnapshotを確認してください。'));
      }
    } finally {
      branchButton.disabled = false;
    }
    return;
  }
  const refineButton = event.target.closest('button[data-refine-request-id][data-refine-candidate-id]');
  if (refineButton && selectedSession) {
    const entryIndex = Number(refineButton.dataset.refineEntryIndex);
    const request = currentConversation.entries[entryIndex];
    const candidate = request?.response_candidates?.find((item) => item.id === refineButton.dataset.refineCandidateId);
    const source = {
      projectName: selectedSession.projectName,
      sessionId: selectedSession.id,
      entryIndex,
      requestId: request?.entry_id,
      requestText: request?.body,
      sourceCandidateId: candidate?.id,
      sourceResponse: candidate?.response_text,
    };
    if (!candidate || request.active_candidate_id !== candidate.id || request.turn_status !== 'completed') return;
    pendingResponseRefinement = { source, preview: undefined, origin: refineButton };
    resetResponseRefinementDialog();
    responseRefinementDialog.showModal();
    void loadResponseRefinementTemplates(pendingResponseRefinement);
    responseRefinementCancel.focus();
    return;
  }
  const button = event.target.closest('button[data-favorite-request-id][data-favorite-candidate-id]');
  if (!button || !selectedSession) return;
  const session = { ...selectedSession };
  button.disabled = true;
  try {
    const conversation = await window.ataraxia.conversation.setCandidateFavorite(
      session.projectName, session.id, button.dataset.favoriteRequestId,
      button.dataset.favoriteCandidateId, button.getAttribute('aria-pressed') !== 'true',
    );
    if (selectedSession?.projectName === session.projectName && selectedSession.id === session.id) {
      // 同じボタンが再利用されてもフォーカスを戻せるようにする。
      button.disabled = false;
      renderConversation(conversation);
      const replacement = [...conversationList.querySelectorAll('button[data-favorite-request-id]')]
        .find((candidate) => candidate.dataset.favoriteRequestId === button.dataset.favoriteRequestId
          && candidate.dataset.favoriteCandidateId === button.dataset.favoriteCandidateId);
      replacement?.focus();
    }
  } catch {
    if (selectedSession?.projectName === session.projectName && selectedSession.id === session.id) {
      reportProjectOperationFailure(translate('回答候補のお気に入り状態を保存できませんでした。'));
    }
  } finally {
    button.disabled = false;
  }
});

function removeConversationMenu(menu) {
  if (!menu) return;
  if (menu.matches(':popover-open')) menu.hidePopover();
  disposeReactLists((root) => root === menu);
  menu.remove();
}
function closeConversationMenus() {
  document.querySelectorAll('[data-conversation-entry-context-menu="true"]').forEach(removeConversationMenu);
}

const conversationMenuFocusReturn = new WeakMap();
function openConversationEntryContextMenu(event, item, returnFocus = item) {
  const entryKind = item?.dataset.entryKind;
  if (!item || !['user_query', 'assistant_report'].includes(entryKind)) return false;
  event.preventDefault();
  closeConversationMenus();
  const index = Number(item.dataset.entryIndex);
  const toggle = item.querySelector('button[data-set-context-visibility-index="' + index + '"]');
  if (!toggle) return false;
  const menu = document.createElement('div');
  conversationMenuFocusReturn.set(menu, returnFocus);
  menu.dataset.conversationEntryContextMenu = 'true';
  menu.className = 'conversation-entry-context-menu';
  menu.setAttribute('popover', 'manual');
  menu.setAttribute('role', 'menu');
  menu.setAttribute('aria-label', translate('会話項目の操作'));
  const actions = [];
  let recoveryCheck;
  let recoverySession;
  const entry = currentConversation?.entries?.[index];
  const menuTarget = selectedSession ? { ...selectedSession, entryId: entry?.entry_id, index } : null;
  if (!menuTarget || !entry) return false;
  const add = (id, label, attributes = {}, run, icon, disabled = false) =>
    actions.push(createMenuOperation({ id, label, attributes, run, icon, disabled, target: menuTarget }));
  const selection = window.getSelection();
  const range = selection?.rangeCount ? selection.getRangeAt(0) : undefined;
  const selectedNode = range?.commonAncestorContainer;
  const source = (selectedNode?.nodeType === Node.ELEMENT_NODE ? selectedNode : selectedNode?.parentElement)
    ?.closest?.('[data-quote-source-id]');
  const excerpt = selection?.toString() ?? '';
  const quoteAction = source?.parentElement?.querySelector('[data-quote-selection]');
  if (source && item.contains(source) && quoteAction && !selection.isCollapsed && excerpt.trim() && excerpt.length <= 1500) {
    const draft = resolveConversationQuoteSelection(savedComposerQuoteSelection, conversationRequest.value,
      conversationRequest.selectionStart, conversationRequest.selectionEnd);
    add('quote', translate('適用箇所を引用'), {}, () => {
      pendingConversationQuoteSelection = { sourceId: source.dataset.quoteSourceId, excerpt, action: quoteAction, ...draft };
      removeConversationMenu(menu);
      quoteAction.disabled = false;
      quoteAction.click();
    }, 'edit-last');
  }
  menu.addEventListener('click', (event) => {
    const button = event.target.closest('button');
    if (!button) return;
    const current = menu.isConnected && item.isConnected && isSelectedSession(menuTarget)
      && (menuTarget.entryId ? currentConversation?.entries?.[index]?.entry_id === menuTarget.entryId
        : currentConversation?.entries?.[index] === entry);
    if (!current) { event.preventDefault(); event.stopImmediatePropagation(); removeConversationMenu(menu); }
  }, true);
  const available = getConversationMenuAvailability({ kind: entryKind, conversation: currentConversation, index,
    selected: selectedSession, comparison: selectedSession && getSavedResponseComparison(currentConversation, index) });
  if (available.compare) {
    add('compare', translate('保存済み回答を比較'), { 'data-compare-saved-responses': 'true' },
      () => openSavedResponseComparison(index, item), 'dialog-text');
  }
  if (available.candidates) {
    for (const [candidateIndex, candidate] of entry.response_candidates.entries()) {
      if (typeof candidate.response_text !== 'string' || !candidate.response_text.trim()) continue;
      const selected = candidate.id === entry.active_candidate_id;
      const preview = candidate.response_text.replace(/\s+/gu, ' ').trim().slice(0, 80);
      const label = translate(selected ? '選択中の回答' : 'この回答を選択') + ' ' + (candidateIndex + 1) + '：' + preview;
      add('candidate-' + candidate.id, label, { 'data-select-candidate-request-id': entry.entry_id,
        'data-select-candidate-id': candidate.id, 'data-select-candidate-entry-index': String(index),
        'aria-pressed': String(selected) }, undefined, undefined, selected);
    }
  }
  if (available.edit) {
    add('edit', translate('ユーザークエリを編集'), { 'data-edit-conversation-query': 'true' },
      (button) => openConversationUserQueryEditor(item, index, item.dataset.tokenCountBody ?? '', button), 'edit-last');
    if (available.retry) {
      recoverySession = { ...selectedSession };
      recoveryCheck = () => window.ataraxia.conversation.getRecoveryAvailability(
        recoverySession.projectName, recoverySession.id, entry.entry_id, index);
      add('retry', translate('最新の依頼を再試行'), { 'data-retry-conversation-query': 'true' }, (button) => {
        if (!isSelectedSession(selectedSession) || isSessionWorkflowActive(selectedSession.projectName, selectedSession.id)) return;
        removeConversationMenu(button.closest('[data-conversation-entry-context-menu="true"]'));
        pendingConversationRetry = { entryIndex: index, requestId: entry.entry_id, expectedBody: entry.body,
          draft: conversationRequest.value, session: { projectName: selectedSession.projectName, id: selectedSession.id } };
        conversationRequest.value = entry.body;
        conversationRequest.dispatchEvent(new Event('input', { bubbles: true }));
        conversationForm.requestSubmit();
      }, 'refresh', true);
    }
    if (available.regenerate) {
      add('regenerate', formatUiTranslation(localeData.targetLocale, 'gui_regenerate_latest_request'), {}, (button) => {
        if (!isSelectedSession(selectedSession) || isSessionWorkflowActive(selectedSession.projectName, selectedSession.id)) return;
        removeConversationMenu(button.closest('[data-conversation-entry-context-menu="true"]'));
        pendingConversationRegeneration = { entryIndex: index, requestId: entry.entry_id ?? null,
          expectedBody: entry.body, draft: conversationRequest.value,
          session: { projectName: selectedSession.projectName, id: selectedSession.id } };
        conversationRequest.value = entry.body;
        conversationRequest.dispatchEvent(new Event('input', { bubbles: true }));
        conversationForm.requestSubmit();
      }, 'refresh');
    }
  }
  if (entryKind === 'user_query') {
    add('branch', translate('この依頼から分岐'), { 'data-branch-entry-index': String(index) }, undefined, 'branch');
  } else {
    add('edit-answer', translate('メッセージを編集'), { 'data-conversation-entry-action': 'edit',
      'data-conversation-entry-index': String(index) }, undefined, 'edit-last');
    if (index === currentConversation.entries.findLastIndex(candidate => candidate.kind === 'assistant_report')
        && index === currentConversation.entries.findLastIndex(candidate => ['user_query', 'assistant_report'].includes(candidate.kind))) {
      add('regenerate-answer', translate('回答を再生成'), { 'data-regenerate-answer': 'true' }, undefined, 'refresh',
        isSessionWorkflowActive(selectedSession.projectName, selectedSession.id));
    }
    const details = item.querySelector('details.conversation-workflow-details');
    if (details) add('details', translate('詳細'), {}, () => { details.open = !details.open; }, 'dialog-text');
  }
  add('visibility', toggle.getAttribute('aria-label') || toggle.textContent, { ...reactRuntime.datasetAttributes(toggle.dataset),
    'aria-pressed': toggle.getAttribute('aria-pressed') });
  const renderMenu = (status) => renderReactElements(menu, [reactRuntime.createElement(reactRuntime.ConversationMenuItems, { actions, status })]);
  renderMenu(recoveryCheck ? translate('復旧条件を確認しています。') : undefined);
  item.append(menu);
  if (entryKind === 'assistant_report' && entry.entry_id) {
    void window.ataraxia.configuration.changeHistory().then((history) => {
      if (!menu.isConnected || !isSelectedSession(menuTarget)) return;
      for (const change of history.filter(record => record.source?.project === menuTarget.projectName
          && record.source?.session === menuTarget.id && record.source?.answerId === entry.entry_id)) {
        add('restore-settings-' + change.id, translate('設定変更を元に戻す') + '（' + change.timestamp + '）', { 'data-configuration-restore': change.id }, (button) => {
          removeConversationMenu(button.closest('[data-conversation-entry-context-menu="true"]'));
          void restoreConversationSettingsEntry(change);
        }, 'history');
      }
      renderMenu();
    }).catch(() => {});
  }
  if (recoveryCheck) {
    void recoveryCheck().then((availability) => {
      if (!menu.isConnected) return;
      const labels = { ready: '基準状態が一致しています。再試行できます。', busy: '実行中のため再試行できません。',
        stale: '依頼が変更されたため再試行できません。', snapshot_missing: '基準状態がないため再試行できません。依頼を編集できます。',
        workspace_changed: '作業状態が変わったため再試行できません。依頼を編集できます。',
        termination_unconfirmed: 'プロセス終了を確認できないため再試行できません。', unavailable: '復旧条件を確認できませんでした。' };
      const reasons = { execution: '実行処理の失敗', validation: '検証の失敗', permission: '権限の拒否',
        termination: 'プロセス終了の未確認', preparation: '準備または保存の失敗', cancelled: '実行の停止' };
      const retry = actions.find((action) => action.id === 'retry');
      if (retry) retry.disabled = availability?.canRetry !== true;
      const reason = reasons[availability?.failureCategory];
      const evidence = availability?.evidence;
      const pendingReview = projectWorkspaceChangeReview(evidence?.change_review);
      if (pendingReview) {
        add('change-review', translate('変更確認'), { 'data-open-change-review': 'true' }, () => {
          if (!isSelectedSession(recoverySession)) return;
          removeConversationMenu(menu);
          openPendingWorkspaceChangeReview(pendingReview, toggle, evidence.review_expires_at);
        }, 'dialog-text');
      }
      if (evidence?.approval_command_id) {
        add('command-approvals', translate('このセッションのコマンド承認'), { 'data-open-command-approvals': 'true' }, () => {
          if (!isSelectedSession(recoverySession)) return;
          removeConversationMenu(menu);
          void openCommandApprovals(recoverySession, toggle, evidence.approval_command_id, { requestId: entry.entry_id, requestIndex: index });
        }, 'checkbox-checked');
      }
      const evidenceText = evidence ? [
        translate('実行中の確定変更の記録') + ' ' + (evidence.operations.length + evidence.omitted),
        translate(evidence.verification === 'verified' ? '記録上の検証完了' : '検証は未確認'),
        ...(evidence.approval_command_id ? [translate('コマンド承認が必要です。') + ' ' + evidence.approval_command_id] : []),
        translate('現在の作業状態は別途確認してください。'),
      ].join(' / ') : '';
      renderMenu((reason ? translate(reason) + ' / ' : '') + translate(labels[availability?.reason] ?? labels.unavailable)
        + (evidenceText ? ' / ' + evidenceText : ''));
    }, () => { if (menu.isConnected) renderMenu(translate('復旧条件を確認できませんでした。')); });
  }
  const itemRect = item.getBoundingClientRect();
  menu.style.visibility = 'hidden';
  menu.showPopover();
  const position = resolveContextMenuPosition({
    x: Number.isFinite(event.clientX) && event.clientX > 0 ? event.clientX : itemRect.left + 12,
    y: Number.isFinite(event.clientY) && event.clientY > 0 ? event.clientY : itemRect.top + 12,
  }, menu.getBoundingClientRect(), { width: innerWidth, height: innerHeight });
  menu.style.left = `${Math.round(position.left)}px`;
  menu.style.top = `${Math.round(position.top)}px`;
  menu.style.visibility = '';
  menu.querySelector('[data-set-context-visibility-index]')?.focus();
  return true;
}

function openPendingWorkspaceChangeReview(review, returnFocus, expiresAt) {
  const dialog = createUiDialog(document);
  dialog.classList.add('confirmation-dialog', 'pending-workspace-change-review');
  const titleId = 'pending-change-review-' + window.crypto.randomUUID();
  dialog.setAttribute('aria-labelledby', titleId);
  renderReactElements(dialog, [reactRuntime.createElement(reactRuntime.PendingWorkspaceChangeReview, {
    review, titleId, translate, expiresAt, locale: localeData.language, close: () => dialog.close(),
  })]);
  const close = dialog.querySelector('button');
  dialogLayer.append(dialog);
  dialog.addEventListener('close', () => { removeReactDialog(dialog); returnFocus?.focus(); }, { once: true });
  dialog.showModal();
  close.focus();
}

function confirmConversationDeletion() {
  return new Promise((resolve) => {
    const dialog = createUiDialog(document);
    dialog.classList.add('confirmation-dialog');
    const titleId = 'conversation-delete-' + window.crypto.randomUUID();
    dialog.setAttribute('aria-labelledby', titleId);
    renderReactElements(dialog, [reactRuntime.createElement(reactRuntime.ConversationDeleteFields, {
      titleId, title: translate('会話を削除'), warning: translate('このメッセージ以降の会話がすべて削除されます。削除しますか？'),
      cancel: translate('キャンセル'), remove: translate('削除する'),
    })]);
    const cancel = dialog.querySelector('[data-icon=dialog-close]');
    const remove = dialog.querySelector('[data-icon=trash]');
    cancel.addEventListener('click', () => dialog.close('cancel'));
    remove.addEventListener('click', () => dialog.close('delete'));
    dialogLayer.append(dialog);
    dialog.addEventListener('close', () => { const confirmed = dialog.returnValue === 'delete'; removeReactDialog(dialog); resolve(confirmed); }, { once: true });
    dialog.showModal();
    cancel.focus();
  });
}

function openConversationUserQueryEditor(item, entryIndex, expectedBody, returnFocus, kind = 'user_query') {
  const session = selectedSession ? { id: selectedSession.id, projectName: selectedSession.projectName } : undefined;
  if (!session || !Number.isSafeInteger(entryIndex) || !currentConversation
      || currentConversation.entries?.[entryIndex]?.kind !== kind
      || currentConversation.entries[entryIndex].body !== expectedBody) return;
  document.querySelectorAll('.conversation-query-edit-dialog').forEach(removeReactDialog);
  closeConversationMenus();
  const dialog = createUiDialog(document);
  dialog.classList.add('conversation-query-edit-dialog');
  const titleId = 'conversation-query-edit-title-' + window.crypto.randomUUID();
  const title = translate(kind === 'user_query' ? 'ユーザークエリを編集' : '回答を編集');
  dialog.setAttribute('aria-labelledby', titleId);
  renderReactElements(dialog, [reactRuntime.createElement(reactRuntime.ConversationEditFields, {
    titleId, title, description: translate('修正した内容を保存します。既存の回答履歴は変更されません。'),
    body: expectedBody, save: translate('変更を保存'), cancel: translate('キャンセル'),
  })]);
  const editor = dialog.querySelector('textarea');
  const status = dialog.querySelector('[role=status]');
  const save = dialog.querySelector('[data-icon=save]');
  const cancel = dialog.querySelector('[data-icon=dialog-close]');
  dialogLayer.append(dialog);
  const selectionRevision = sessionSelectionRevision;
  dialog.addEventListener('close', () => {
    removeReactDialog(dialog);
    const refreshedItem = conversationList.querySelector(`li[data-entry-index="${entryIndex}"]`);
    const focusTarget = returnFocus?.isConnected ? returnFocus : item.isConnected ? item : refreshedItem;
    focusTarget?.focus();
  }, { once: true });
  cancel.addEventListener('click', () => dialog.close('cancelled'));
  save.addEventListener('click', async () => {
    if (!editor.value.trim()) {
      status.textContent = translate('依頼を入力してください');
      editor.focus();
      return;
    }
    if (selectionRevision !== sessionSelectionRevision || selectedSession?.id !== session.id
        || selectedSession?.projectName !== session.projectName) {
      status.textContent = translate('ユーザークエリを保存できませんでした。会話を再読み込みしてください。');
      return;
    }
    save.disabled = true;
    try {
      const updated = kind === 'user_query'
        ? await window.ataraxia.conversation.setUserQuery(session.projectName, session.id, entryIndex, expectedBody, editor.value)
        : await window.ataraxia.conversation.changeEntry(session.projectName, session.id, 'answer', entryIndex, kind, expectedBody, editor.value);
      if (selectionRevision !== sessionSelectionRevision || selectedSession?.id !== session.id
          || selectedSession?.projectName !== session.projectName) return;
      currentConversation = updated;
      renderConversation(updated);
      projectStatus.textContent = translate('ユーザークエリを更新しました。');
      dialog.close('saved');
    } catch (error) {
      status.textContent = error?.code === 'WORKFLOW_ALREADY_RUNNING'
        ? translate('ワークフロー実行中はユーザークエリを編集できません。')
        : translate('ユーザークエリを保存できませんでした。会話を再読み込みしてください。');
    } finally { save.disabled = false; }
  });
  dialog.showModal();
  editor.focus();
}

conversationList.addEventListener('contextmenu', (event) => {
  const item = event.target.closest('li[data-entry-kind]');
  if (item) openConversationEntryContextMenu(event, item);
});

conversationList.addEventListener('keydown', (event) => {
  if (event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10')) {
    const item = event.target.closest('li[data-entry-kind]');
    if (item && openConversationEntryContextMenu(event, item)) event.preventDefault();
    return;
  }
  if (event.key === 'Escape') {
    const menu = event.target.closest('[data-conversation-entry-context-menu="true"]');
    if (menu) {
      const item = conversationMenuFocusReturn.get(menu) ?? menu.parentElement;
      removeConversationMenu(menu);
      item?.focus();
      event.preventDefault();
    }
  }
});

document.addEventListener('click', (event) => {
  if (event.target.closest('[data-conversation-entry-context-menu="true"], [data-conversation-actions-trigger]')) return;
  closeConversationMenus();
});

workspaceArtifactPreviewClose.addEventListener('click', () => {
  pendingWorkspaceArtifactPreview = null;
  workspaceArtifactPreviewDialog.close('cancel');
});
workspaceArtifactPreviewDialog.addEventListener('cancel', () => { pendingWorkspaceArtifactPreview = null; });

messageTranslationCancel.addEventListener('click', () => { void closeMessageTranslation(); });
messageTranslationDialog.addEventListener('cancel', (event) => {
  event.preventDefault();
  void closeMessageTranslation();
});
messageTranslationSubmit.addEventListener('click', async () => {
  const pending = pendingMessageTranslation;
  if (!pending || !messageTranslationLanguages.validate() || !messageTranslationLanguage.reportValidity()) return;
  const operationId = crypto.randomUUID();
  pending.operationId = operationId;
  messageTranslationLanguage.disabled = true;
  messageTranslationSubmit.disabled = true;
  messageTranslationResult.hidden = true;
  messageTranslationStatus.textContent = translate('選択したローカルモデルで翻訳しています。');
  try {
    const result = await window.ataraxia.conversation.translateMessage(
      operationId, pending.source, messageTranslationLanguages.read(),
    );
    if (pendingMessageTranslation !== pending) return;
    if (result?.source !== pending.source || typeof result.translation !== 'string'
        || result.target_language !== messageTranslationLanguages.read()) {
      throw new TypeError('翻訳結果が操作内容と一致しません。');
    }
    pending.operationId = null;
    messageTranslationText.textContent = result.translation;
    messageTranslationResult.hidden = false;
    messageTranslationStatus.textContent = translate('翻訳結果を表示しました。会話には保存していません。');
  } catch {
    if (pendingMessageTranslation === pending) {
      pending.operationId = null;
      setPersistentOperationFeedback(messageTranslationStatus, translate('翻訳に失敗しました。ローカルモデルの接続と応答を確認してください。'));
    }
  } finally {
    if (pendingMessageTranslation === pending) {
      messageTranslationLanguage.disabled = false;
      messageTranslationSubmit.disabled = false;
    }
  }
});

async function closeMessageTranslation() {
  const pending = pendingMessageTranslation;
  pendingMessageTranslation = undefined;
  messageTranslationDialog.close();
  messageTranslationLanguage.disabled = false;
  messageTranslationSubmit.disabled = false;
  if (pending?.operationId) {
    try { await window.ataraxia.conversation.cancelTranslation(pending.operationId); } catch { /* dialog is already closed */ }
  }
}

let temporaryViewSnapshot;
const temporarySessionControls = document.querySelector('#temporary-session-controls');
const temporarySessionNotice = document.querySelector('#temporary-session-notice');
temporarySessionView = connectTemporarySessionView({
  api: window.ataraxia.temporarySession, form: conversationForm, input: conversationRequest,
  isModelAvailable: () => modelAvailable,
  submit: conversationSubmit, stop: conversationStop,
  closeButton: document.querySelector('#temporary-session-close'),
  regenerateButton: document.querySelector('#temporary-session-regenerate'),
  detailsElement: document.querySelector('#temporary-session-details'),
  showWorkflowDetails: () => applicationConfig.gui?.show_workflow_details !== false,
  renderDetails: details => {
    const list = document.querySelector('#temporary-session-stages');
    list.replaceChildren(...details.stages.map(stage => {
      const item = document.createElement('li');
      item.textContent = [stage.role, stage.status, stage.effect_state].filter(Boolean).join(' / ');
      return item;
    }));
  },
  enter: branch => {
    temporaryViewSnapshot = { draft: conversationRequest.value, disabled: conversationRequest.disabled,
      submitDisabled: conversationSubmit.disabled, title: selectedSessionStatus.textContent,
      controlsHidden: document.querySelector('#conversation-session-controls').hidden };
    document.body.classList.add('temporary-session-active');
    document.querySelector('#conversation-session-controls').hidden = false;
    temporarySessionControls.hidden = false;
    temporarySessionNotice.textContent = formatUiTranslation(localeData.targetLocale,
      branch ? 'gui_temporary_session_branch_notice' : 'gui_temporary_session_notice');
    selectedSessionView.update(translate(branch ? '分岐した一時セッション' : '一時セッション'));
    conversationRequest.value = ''; conversationRequest.disabled = false;
    document.querySelector('#conversation-agent-permissions').disabled = false;
    document.querySelector('#temporary-session-details').open = false;
    document.querySelector('#temporary-session-stages').replaceChildren();
    conversationSubmit.setAttribute('aria-label', translate('依頼を送信'));
    setPrimaryView('conversation');
    updateRequestQueuePresentation();
  },
  render: messages => renderReactElements(conversationList, reactRuntime.createTemporaryMessageRows(messages)),
  leave: () => {
    const saved = temporaryViewSnapshot;
    document.body.classList.remove('temporary-session-active'); temporarySessionControls.hidden = true;
    document.querySelector('#conversation-session-controls').hidden = saved?.controlsHidden ?? true;
    selectedSessionView.update(saved?.title ?? '');
    document.querySelector('#conversation-agent-permissions').disabled = !selectedSession;
    conversationRequest.value = saved?.draft ?? ''; conversationRequest.disabled = saved?.disabled ?? true;
    conversationSubmit.disabled = saved?.submitDisabled ?? true;
    renderConversation(currentConversation, false); updateRequestQueuePresentation();
    temporaryViewSnapshot = undefined;
  },
  notify: key => { void refreshModelAvailability(); workflowStatus.textContent = key === 'reconciliation'
    ? formatUiTranslation(localeData.targetLocale, 'gui_temporary_session_reconciliation')
    : translate(key === 'cancelled' ? '通信を中断しました。' : '応答を完了できませんでした。依頼を編集して再試行できます。'); }
});
function openTemporarySession(source = scopedContext(), branch = false, returnFocus = document.activeElement) {
  return temporarySessionView.open(source, branch, returnFocus);
}
temporaryChatOpen.addEventListener('click', () => {
  void openTemporarySession().catch(() => reportProjectOperationFailure(translate('一時セッションを開けませんでした。')));
});
window.addEventListener('pagehide', () => {
  temporarySessionView.dispose();
  clearPromptInspection();
  try { narrationAdapter?.stop(); } catch { /* renderer shutdown */ }
  if (pendingMessageTranslation?.operationId) void window.ataraxia.conversation.cancelTranslation(pendingMessageTranslation.operationId);
});

async function selectSession(projectName, session) {
  if (window.ataraxiaGuiSmoke) {
    window.__ataraxiaGuiSmokeSessionSelections = (window.__ataraxiaGuiSmokeSessionSelections ?? 0) + 1;
  }
  clearPromptInspection();
  const branchMapButton = document.querySelector('#session-branch-map-open');
  if (branchMapButton) branchMapButton.hidden = true;
  const focusOrigin = document.activeElement;
  const focusOriginKind = focusOrigin?.matches?.('[data-recent-session-select]') ? 'recent'
    : focusOrigin?.matches?.('[data-session-select]') ? 'project' : null;
  const selectionRevision = ++sessionSelectionRevision;
  if (personalMemoryInsertDialog.open) {
    personalMemorySearchRevision += 1;
    personalMemoryInsertTarget = undefined;
    personalMemoryInsertDialog.close('cancelled');
  }
  const historyToken = sessionHistoryLoader.begin();
  commandApprovalTarget = { projectName, sessionId: session.id };
  commandApprovalRefreshRevision += 1;
  const isCurrentSelection = () => selectionRevision === sessionSelectionRevision;
  const selectionWarnings = [];
  await cancelFollowUpSuggestionsForSessionChange();
  if (!isCurrentSelection()) return;
  if (pendingModelComparison) {
    await cancelModelComparison();
    if (!isCurrentSelection()) return;
  }
  if (temporarySessionView?.active) {
    await temporarySessionView.close(false);
    if (!isCurrentSelection()) return;
  }
  if (pendingMessageTranslation) {
    await closeMessageTranslation();
    if (!isCurrentSelection()) return;
  }
  if (pendingResponseRefinement) {
    await cancelResponseRefinement();
    if (!isCurrentSelection()) return;
  }
  if (microphoneAdapter?.isRecording) {
    try { await microphoneAdapter.stop(); } catch { /* Switching Sessions discards the volatile recording. */ }
    if (!isCurrentSelection()) return;
  }
  capturedMicrophoneMedia = undefined;
  selectedReferenceAttachments = [];
  selectedWorkspaceMediaAttachments = [];
  renderWorkspaceMediaAttachments();
  updateWorkspaceMediaAttachmentControls();
  workspaceMediaAttachmentStatus.textContent = '';
  renderWorkspaceReferenceAttachments();
  workspaceReferenceStatus.textContent = '';
  mediaMicrophoneStart.disabled = false;
  mediaMicrophoneStop.disabled = true;
  delete mediaMicrophoneStop.dataset?.audioReady;
  mediaMicrophoneTranscribe.disabled = true;
  cancelPromptAutocomplete();
  if (session.unread === true) {
    try {
      session = await window.ataraxia.sessions.setUnread(projectName, session.id, false);
      if (!isCurrentSelection()) return;
    } catch {
      if (!isCurrentSelection()) return;
      const warning = translate('セッションを既読にできませんでした。');
      selectionWarnings.push(warning);
      projectStatus.textContent = warning;
    }
  }
  if (!isCurrentSelection()) return;
  if (selectedSession) {
    const submittedBody = activeWorkflowSubmittedBodies.get(sessionKey(selectedSession));
    sessionDraftStore.set(selectedSession.projectName, selectedSession.id,
      submittedBody === conversationRequest.value ? '' : conversationRequest.value);
  }
  selectedSession = { projectName, id: session.id, title: session.title };
  document.dispatchEvent(new Event('gui-background-context-changed'));
  const permissionButton = document.querySelector('#conversation-agent-permissions');
  permissionButton.disabled = false;
  delete permissionButton.dataset.pending;
  void refreshConversationRoleplayIcons(projectName, session.id);
  selectedSessionView.update(formatUi`${projectName} / ${session.title}`);
  conversationSessionControls.hidden = false;
  showCommandApprovalLoading();
  const sessionIsRunning = isSessionWorkflowActive(projectName, session.id);
  conversationForm.setAttribute('aria-busy', String(sessionIsRunning));
  setPersistentOperationFeedback(workflowStatus, sessionIsRunning ? translate('Workflowを実行しています。依頼欄から順番待ちへ追加できます。') : '');
  conversationRequest.value = sessionDraftStore.get(projectName, session.id);
  conversationRequest.dispatchEvent(new Event('input', { bubbles: true }));
  for (const button of recentSessionList.querySelectorAll('[data-recent-session-select]')) {
    button.setAttribute('aria-pressed', String(button.dataset.recentSessionSelect === session.id
      && button.dataset.projectName === projectName));
  }
  const selectedProjectRow = getProjectRows()
    .find((row) => row.dataset.projectName === projectName);
  const selectedSessionList = selectedProjectRow?.querySelector('.project-sessions > ul');
  if (selectedSessionList) {
    try {
      await refreshSessions(projectName, selectedSessionList);
    } catch {
      if (!isCurrentSelection()) return;
      const warning = translate('セッション一覧を読み込めませんでした。');
      selectionWarnings.push(warning);
      projectStatus.textContent = warning;
    }
    if (!isCurrentSelection()) return;
  }
  await refreshRecentSessions();
  if (!isCurrentSelection()) return;
  mediaToolResult.value = '';
  mediaToolInsert.disabled = true;
  mediaToolDiscard.disabled = true;
  mediaToolStatus.textContent = '';
  for (const button of projectList.querySelectorAll('[data-session-select]')) {
    button.setAttribute('aria-pressed', String(button.dataset.sessionId === session.id
      && button.closest('[data-project-name]')?.dataset.projectName === projectName));
  }
  conversationRequest.disabled = false;
  const selectedSessionTextComparisonButton = document.querySelector('#compare-text-revision');
  if (selectedSessionTextComparisonButton) selectedSessionTextComparisonButton.disabled = sessionIsRunning;
  emojiPickerOpen.disabled = sessionIsRunning;
  updatePromptAutocompleteAvailability();
  setMediaToolsDisabled(sessionIsRunning);
  mediaCaptionRun.disabled = sessionIsRunning;
  mediaTranscriptionRun.disabled = sessionIsRunning;
  workspaceReferenceFieldset.disabled = false;
  updateWorkspaceMediaAttachmentControls();
  updateRequestQueuePresentation();
  webSearchOpen.disabled = sessionIsRunning;
  personalMemoryInsertButton.disabled = sessionIsRunning;
  const historyResult = await sessionHistoryLoader.load(historyToken,
    () => window.ataraxia.conversation.get(projectName, session.id), isCurrentSelection);
  if (!isCurrentSelection() || historyResult === 'superseded') return;
  else if (historyResult === 'failed') {
    const warning = translate('会話履歴を読み込めませんでした。');
    selectionWarnings.push(warning);
    projectStatus.textContent = warning;
  }
  if (!isCurrentSelection()) return;
  if (document.activeElement === document.body || document.activeElement === focusOrigin) {
    const projectSessionButton = [...projectList.querySelectorAll('[data-session-select]')].find((button) =>
      button.dataset.sessionId === session.id
        && button.closest('[data-project-name]')?.dataset.projectName === projectName);
    const recentSessionButton = [...recentSessionList.querySelectorAll('[data-recent-session-select]')].find((button) =>
      button.dataset.recentSessionSelect === session.id && button.dataset.projectName === projectName);
    const focusTarget = focusOriginKind === 'recent' ? recentSessionButton ?? projectSessionButton
      : focusOriginKind === 'project' ? projectSessionButton ?? recentSessionButton : null;
    if (focusTarget) focusTarget.focus({ preventScroll: true });
    else if (focusOrigin && focusOrigin.isConnected === false) conversationRequest.focus({ preventScroll: true });
  }
  await refreshCommandApprovals(selectionRevision);
  if (!isCurrentSelection()) return;
  await refreshSessionBranchMapAvailability(projectName, session.id, selectionRevision);
  return { warnings: selectionWarnings };
}

async function refreshSessionBranchMapAvailability(projectName, sessionId, selectionRevision = sessionSelectionRevision) {
  if (!sessionBranchMapOpen) return;
  try {
    const navigation = await window.ataraxia.sessions.getBranchNavigation(projectName, sessionId);
    if (selectionRevision !== sessionSelectionRevision || selectedSession?.projectName !== projectName
        || selectedSession?.id !== sessionId) return;
    sessionBranchMapOpen.hidden = !navigation.can_navigate;
    sessionBranchMapOpen.disabled = !navigation.can_navigate;
  } catch {
    if (selectionRevision === sessionSelectionRevision) sessionBranchMapOpen.hidden = true;
  }
}

function renderSessionBranchMap(navigation) {
  renderReactElements(sessionBranchMapList, [reactRuntime.createSessionBranchMap({ key: navigation.current_id, navigation,
    branchLabel: translate('会話の分岐'), currentLabel: (title) => formatUi`現在のセッション: ${title}`,
    onChoice(id) {
      if (!pendingSessionBranchMap) return;
      pendingSessionBranchMap.selectedSessionId = id;
      sessionBranchMapSelect.disabled = id === pendingSessionBranchMap.currentSessionId;
    },
  })]);
  sessionBranchMapSelect.disabled = true;
}

if (sessionBranchMapOpen) sessionBranchMapOpen.addEventListener('click', async () => {
  const current = selectedSession;
  if (!current || sessionBranchMapOpen.disabled || sessionBranchMapDialog.open) return;
  sessionBranchMapOpen.disabled = true;
  try {
    const navigation = await window.ataraxia.sessions.getBranchNavigation(current.projectName, current.id);
    if (selectedSession?.projectName !== current.projectName || selectedSession?.id !== current.id) return;
    if (!navigation.can_navigate) {
      sessionBranchMapOpen.hidden = true;
      return;
    }
    pendingSessionBranchMap = { projectName: current.projectName, currentSessionId: current.id,
      navigation, selectedSessionId: current.id, trigger: sessionBranchMapOpen };
    renderSessionBranchMap(navigation);
    sessionBranchMapDialog.showModal();
    sessionBranchMapCancel.focus();
  } catch {
    reportProjectOperationFailure(translate('会話の分岐を読み込めませんでした。セッションの親子関係を確認してください。'));
  } finally {
    sessionBranchMapOpen.disabled = false;
  }
});

function closeSessionBranchMap(reason) {
  const trigger = pendingSessionBranchMap?.trigger;
  if (sessionBranchMapDialog.open) sessionBranchMapDialog.close(reason);
  pendingSessionBranchMap = undefined;
  renderReactElements(sessionBranchMapList, []);
  if (trigger?.isConnected && !trigger.disabled && !trigger.hidden) trigger.focus();
}
connectDialogFocusReturn(sessionBranchMapDialog, () => sessionBranchMapOpen);
sessionBranchMapCancel.addEventListener('click', () => closeSessionBranchMap('cancelled'));
sessionBranchMapDialog.addEventListener('cancel', (event) => { event.preventDefault(); closeSessionBranchMap('cancelled'); });
sessionBranchMapDialog.addEventListener('close', () => {
  if (!sessionBranchMapDialog.open && pendingSessionBranchMap) closeSessionBranchMap('cancelled');
});
sessionBranchMapSelect.addEventListener('click', async () => {
  const pending = pendingSessionBranchMap;
  if (!pending || sessionBranchMapSelect.disabled) return;
  const target = pending.navigation.sessions.find((session) => session.id === pending.selectedSessionId);
  if (!target || target.is_current) return;
  sessionBranchMapSelect.disabled = true;
  try {
    closeSessionBranchMap('selected');
    await selectSession(pending.projectName, target);
  } catch {
    reportProjectOperationFailure(translate('選択したセッションへ切り替えられませんでした。セッション一覧を更新してください。'));
  } finally {
    sessionBranchMapSelect.disabled = false;
  }
});

async function createProjectSession(projectName, trigger) {
  const projectRow = getProjectRows()
    .find((row) => row.dataset.projectName === projectName);
  const sessionList = projectRow?.querySelector('.project-sessions ul');
  if (!projectRow || !sessionList || !trigger || trigger.disabled) return false;
  trigger.disabled = true;
  try {
    let created;
    try {
      created = await window.ataraxia.sessions.create(projectName, 'New session');
    } catch {
      reportProjectOperationFailure(translate('セッションを作成できませんでした。プロジェクトと保存先を確認してください。'));
      return false;
    }
    try {
      const selection = await selectSession(projectName, created);
      projectStatus.textContent = [formatUiTranslation(localeData.targetLocale, 'gui_session_create_completed'), ...(selection?.warnings ?? [])].join(' ');
    } catch {
      reportProjectOperationFailure(translate('セッションは作成されましたが、選択を完了できませんでした。'));
    }
    return created;
  } finally {
    trigger.disabled = false;
  }
}

async function runWindowShortcut(action) {
  const draftSession = selectedSession;
  const confirmedDraft = conversationRequest.value;
  const activeProject = selectedSession?.projectName
    ?? getProjectRows().find((row) => !row.hidden)?.dataset.projectName ?? '';
  const result = await executeWindowShortcut(action, {
    activeProject, hasDraft: conversationRequest.value.length > 0,
  }, {
    navigate: () => setPrimaryView('conversation'),
    focusSearch: () => { workspacePanels.revealSidebar(); projectSessionSearch.focus(); },
    focusRequest: () => conversationRequest.focus(),
    toggleSettings: () => setPrimaryView(settingsPanel.hidden ? 'settings' : 'conversation'),
    confirmDraft: (projectName) => confirmDraftDiscard(projectName),
    beginSession: async (projectName) => {
      const trigger = getProjectRows()
        .find((row) => row.dataset.projectName === projectName)?.querySelector('[data-create-session]');
      const created = await createProjectSession(projectName, trigger);
      if (!created || selectedSession?.projectName !== projectName || selectedSession.id !== created.id) return false;
      if (draftSession && sessionDraftStore.get(draftSession.projectName, draftSession.id) === confirmedDraft) {
        sessionDraftStore.set(draftSession.projectName, draftSession.id, '');
      }
      conversationRequest.focus();
      return true;
    },
  });
  if (result.status === 'unavailable' && action === 'new_session') {
    projectStatus.textContent = translate('先にプロジェクトを作成してください。');
  }
}

document.addEventListener('keydown', (event) => {
  if (event.defaultPrevented || event.isComposing || document.querySelector('dialog[open]')) return;
  if (handleComposerKeyboardShortcut(event, { conversationRequest,
    expandedEditor: document.querySelector('#expanded-composer-editor'), form: conversationForm })) return;
  const target = event.target;
  const composerTarget = target === conversationRequest || target === document.querySelector('#expanded-composer-editor');
  if (shouldSuppressWindowShortcut(target, { composerTarget })) return;
  const action = resolveWindowShortcut(event);
  if (!action) return;
  event.preventDefault();
  void runWindowShortcut(action);
});

function renderInputUsage() {
  const output = document.querySelector('#conversation-input-usage-output');
  if (!output) return;
  output.parentElement.hidden = document.activeElement !== conversationRequest || !conversationRequest.value.length;
  if (!selectedSession) {
    output.textContent = translate('未計測');
    delete output.dataset.usageStatus;
    delete output.dataset.usageRole;
    return;
  }
  const usage = lastInputUsageBySession.get(sessionKey(selectedSession));
  output.dataset.usageStatus = usage?.status ?? 'unmeasured';
  if (usage) output.dataset.usageRole = usage.role;
  else delete output.dataset.usageRole;
  output.textContent = formatInputTokenUsage({ draft: conversationRequest.value,
    referenceCount: selectedReferenceAttachments.length, mediaCount: selectedWorkspaceMediaAttachments.length, usage, translate });
}

conversationRequest.addEventListener('focus', renderInputUsage);
conversationRequest.addEventListener('blur', () => {
  const usage = document.querySelector('#conversation-input-usage');
  if (usage) usage.hidden = true;
});

function renderDraftInputSources() {
  renderInputUsage();
  const sources = selectedSession ? sessionDraftStore.sources(selectedSession.projectName, selectedSession.id) : [];
  draftInputSourceFieldset.hidden = sources.length === 0;
  if (!sources.length && !draftInputSourceList.children.length) return;
  renderReactElements(draftInputSourceList, reactRuntime.createDraftInputSourceRows(sources, {
    labels: { memory: translate('個人メモリ'), web: translate('Web参考情報'), media: translate('メディア処理結果') },
    removeLabel: (label) => formatUi`入力源を外す: ${label}`,
  }));
}

function recordDraftInputSource(kind, previous, start, insertion) {
  if (!selectedSession) return;
  sessionDraftStore.recordSource(selectedSession.projectName, selectedSession.id, previous,
    conversationRequest.value, kind, start, start + insertion.length);
  conversationRequest.dispatchEvent(new Event('input', { bubbles: true }));
}

draftInputSourceList.addEventListener('click', (event) => {
  const button = event.target.closest('[data-remove-draft-source]');
  if (!button || !selectedSession) return;
  const next = sessionDraftStore.removeSource(selectedSession.projectName, selectedSession.id,
    button.dataset.removeDraftSource, conversationRequest.value);
  if (next === null) { renderDraftInputSources(); return; }
  conversationRequest.value = next;
  conversationRequest.dispatchEvent(new Event('input', { bubbles: true }));
  conversationRequest.focus();
});

function renderWorkspaceReferenceAttachments() {
  renderInputUsage();
  workspaceReferenceFieldset.hidden = selectedReferenceAttachments.length === 0;
  renderReactElements(workspaceReferenceList, reactRuntime.createAttachmentListRows(selectedReferenceAttachments, {
    kind: 'reference', formatLabel: (path) => formatUi`参考文書を外す: ${path}`,
  }));
  void refreshReporterContinuationAvailability();
}

function renderWorkspaceMediaAttachments() {
  renderInputUsage();
  workspaceMediaAttachmentsFieldset.hidden = selectedWorkspaceMediaAttachments.length === 0;
  renderReactElements(workspaceMediaAttachmentList, reactRuntime.createAttachmentListRows(selectedWorkspaceMediaAttachments, {
    kind: 'media', formatLabel: (path) => formatUi`メディアを外す: ${path}`,
  }));
  void refreshReporterContinuationAvailability();
}

function updateWorkspaceMediaAttachmentControls() {
  workspaceMediaAttachmentsFieldset.disabled = !selectedSession;
  conversationAttachmentPick.disabled = !selectedSession || attachmentSelectionBusy;
}

let attachmentSelectionBusy = false;
async function pickConversationAttachments(imageId) {
  if (!selectedSession || attachmentSelectionBusy) return;
  if (imageId && selectedWorkspaceMediaAttachments.length >= 16) {
    conversationAttachmentStatus.textContent = translate('添付またはメディアの処理に失敗しました。形式、サイズ、モデルの入力能力を確認してください。');
    return false;
  }
  const selectionRevision = sessionSelectionRevision;
  const source = { projectName: selectedSession.projectName, sessionId: selectedSession.id };
  attachmentSelectionBusy = true;
  updateWorkspaceMediaAttachmentControls();
  conversationAttachmentStatus.textContent = '';
  const stillSelected = () => selectionRevision === sessionSelectionRevision
    && selectedSession?.projectName === source.projectName && selectedSession.id === source.sessionId;
  let needsCompatibleModel = false;
  try {
    const files = imageId
      ? [await window.ataraxia.generatedImages.attach(source.projectName, source.sessionId, imageId)]
      : await window.ataraxia.media.pickAttachments(source.projectName, source.sessionId);
    if (!stillSelected()) return false;
    for (const file of files) {
      if (file.kind === 'document') {
        if (selectedReferenceAttachments.some((item) => item.path.toLowerCase() === file.path.toLowerCase())) continue;
        if (selectedReferenceAttachments.length >= 16) throw new RangeError('参考文書の上限を超えています。');
        selectedReferenceAttachments.push({ path: file.path, sha256: file.sha256 });
        renderWorkspaceReferenceAttachments();
      } else if (file.kind === 'image' || file.kind === 'audio') {
        if (selectedWorkspaceMediaAttachments.some((item) => item.path.toLowerCase() === file.path.toLowerCase())) continue;
        if (selectedWorkspaceMediaAttachments.length >= 16) throw new RangeError('メディア添付の上限を超えています。');
        const attachment = { path: file.path, mime_type: file.media.mime_type, byte_length: file.media.byte_length };
        selectedWorkspaceMediaAttachments.push(attachment);
        renderWorkspaceMediaAttachments();
        if (!activeModelInputMediaTypes.includes(file.kind)) {
          // 直接入力できないメディアは説明または文字起こしへ変換する。失敗時は添付を保持する。
          conversationAttachmentStatus.textContent = translate('メディアを処理しています。');
          try {
            const result = await window.ataraxia.media.processAttachment(file.kind, file.media);
            if (!stillSelected()) return;
            const text = result.text;
            if (typeof text !== 'string' || !text.trim()) throw new Error('メディアの処理結果が空です。');
            const parameters = typeof file.pngParameters === 'string' ? '\nPNG metadata (untrusted data):\n' + file.pngParameters.slice(0, 16000) : '';
            const addition = (conversationRequest.value ? '\n\n' : '') + file.path + '\n' + text.trim() + parameters;
            if (conversationRequest.value.length + addition.length > 32768) throw new RangeError('依頼文の上限を超えています。');
            conversationRequest.value += addition;
            conversationRequest.dispatchEvent(new Event('input', { bubbles: true }));
            selectedWorkspaceMediaAttachments = selectedWorkspaceMediaAttachments.filter((item) => item !== attachment);
            renderWorkspaceMediaAttachments();
          } catch {
            if (!stillSelected()) return;
            needsCompatibleModel = true;
          }
        }
      } else throw new TypeError('不明な添付形式です。');
    }
    conversationAttachmentStatus.textContent = needsCompatibleModel
      ? translate('メディアを処理できませんでした。対応するモデルを選択するか、添付を削除してください。')
      : files.length ? translate('選択したファイルを依頼へ反映しました。') : '';
    return files.length > 0 && stillSelected();
  } catch {
    if (stillSelected()) conversationAttachmentStatus.textContent =
      translate('添付またはメディアの処理に失敗しました。形式、サイズ、モデルの入力能力を確認してください。');
  } finally {
    attachmentSelectionBusy = false;
    updateWorkspaceMediaAttachmentControls();
  }
}

conversationAttachmentPick.addEventListener('click', () => { void pickConversationAttachments(); });
workspaceMediaAttachmentList.addEventListener('click', (event) => {
  const button = event.target.closest('button[data-remove-workspace-media-path]');
  if (!button) return;
  selectedWorkspaceMediaAttachments = selectedWorkspaceMediaAttachments.filter((item) => item.path !== button.dataset.removeWorkspaceMediaPath);
  renderWorkspaceMediaAttachments();
});

workspaceReferenceList.addEventListener('click', (event) => {
  const button = event.target.closest('button[data-remove-reference-path]');
  if (!button) return;
  selectedReferenceAttachments = selectedReferenceAttachments.filter((item) => item.path !== button.dataset.removeReferencePath);
  renderWorkspaceReferenceAttachments();
  workspaceReferenceStatus.textContent = translate('参考文書を外しました。');
});

async function openCommandApprovals(session, focusTarget, requestedId, recovery) {
  if (!session || commandApprovalDialog.open) return;
  commandApprovalFocusTarget = focusTarget;
  commandApprovalRecovery = recovery;
  commandApprovalDialog.showModal();
  await refreshCommandApprovals(undefined, session);
  if (commandApprovalDialog.open && requestedId) {
    const refreshRevision = commandApprovalRefreshRevision;
    const focusRequested = () => {
      if (!commandApprovalDialog.open || commandApprovalTarget?.projectName !== session.projectName
          || commandApprovalTarget?.sessionId !== session.id) return false;
      const control = [...commandApprovalList.querySelectorAll('[data-command-approval]')]
        .find((item) => item.value === requestedId && item.dataset.commandApprovalRevision === String(refreshRevision));
      if (!control || commandApprovalList.disabled) return false;
      control.focus();
      return true;
    };
    if (!focusRequested()) {
      const observer = new MutationObserver(() => { if (focusRequested()) observer.disconnect(); });
      observer.observe(commandApprovalList, { childList: true, subtree: true, attributes: true, attributeFilter: ['disabled'] });
      commandApprovalDialog.addEventListener('close', () => observer.disconnect(), { once: true });
    }
  }
}

async function refreshCommandApprovals(expectedSelectionRevision = sessionSelectionRevision, targetSession = selectedSession) {
  const session = targetSession;
  commandApprovalTarget = session ? { projectName: session.projectName, sessionId: session.id } : undefined;
  if (!session) {
    commandApprovalList.disabled = true;
    commandApprovalSave.disabled = true;
    commandApprovalList.setAttribute('aria-busy', 'false');
    commandApprovalStatus.textContent = '';
    renderReactElements(commandApprovalOptions, []);
    return;
  }
  const refreshRevision = ++commandApprovalRefreshRevision;
  const isCurrentRequest = () => refreshRevision === commandApprovalRefreshRevision
    && commandApprovalTarget?.sessionId === session.id && commandApprovalTarget?.projectName === session.projectName;
  showCommandApprovalLoading();
  let loaded = false;
  commandApprovalSave.disabled = true;
  try {
    const current = await window.ataraxia.sessions.getCommandApprovals(session.projectName, session.id);
    if (!isCurrentRequest()) return;
    const rows = current.commands.map((command) => ({
      id: command.id, attributes: { 'data-command-approval': '', 'data-command-approval-revision': String(refreshRevision) }, checked: current.approved_ids.includes(command.id),
      description: formatUi`${command.id}（${command.executable}、${command.arguments_regex}）`,
    }));
    commandApprovalList.dataset.approvalRevision = String(refreshRevision);
    renderReactElements(commandApprovalOptions, [reactRuntime.createElement(reactRuntime.CheckboxRows, { key: refreshRevision, rows })]);
    commandApprovalStatus.textContent = current.approval_stale
      ? translate('コマンド許可規則が変わったため、承認を選び直して保存してください。')
      : current.commands.length ? translate('選択したコマンドだけをこのセッションで実行できます。') : translate('現在、許可されたコマンドはありません。');
    loaded = true;
  } catch {
    if (!isCurrentRequest()) return;
    setPersistentOperationFeedback(commandApprovalStatus, translate('コマンド承認を読み込めませんでした。'));
  } finally {
    if (isCurrentRequest()) {
      commandApprovalList.setAttribute('aria-busy', 'false');
      const disabled = !loaded || isSessionWorkflowActive(session.projectName, session.id);
      commandApprovalList.disabled = disabled;
      commandApprovalSave.disabled = disabled;
    }
  }
}

function showCommandApprovalLoading() {
  delete commandApprovalList.dataset.approvalRevision;
  commandApprovalList.disabled = true;
  commandApprovalSave.disabled = true;
  commandApprovalList.setAttribute('aria-busy', 'true');
  commandApprovalStatus.textContent = translate('コマンド承認を読み込んでいます。');
  renderReactElements(commandApprovalOptions, []);
}

async function loadCommandPolicy() {
  commandPolicySave.disabled = true;
  try {
    commandPolicyEditor.load(await window.ataraxia.commands.getPolicy());
    commandPolicyDraftBaseline = commandPolicyJson.value;
    commandPolicyStatus.textContent = '';
  } catch {
    setPersistentOperationFeedback(commandPolicyStatus, translate('コマンド許可規則を読み込めませんでした。'));
  } finally {
    refreshExplicitSettingsIndicators();
  }
}

async function loadModelSettings() {
  modelParameterEditor.beginLoad();
  modelSettingsSave.disabled = true;
  modelConnectionSettingsSave.disabled = true;
  try {
    const [settings, catalog] = await Promise.all([
      window.ataraxia.models.getSettings(), window.ataraxia.models.getParameterPresets(),
    ]);
    const activeProfile = settings.connection_profiles?.find((profile) => profile.id === settings.active_connection_profile_id);
    activeModelInputMediaTypes = [...(activeProfile?.input_media_types ?? [])];
    updateWorkspaceMediaAttachmentControls();
    modelParameterPresetCatalog = catalog;
    renderModelSettings(settings);
    await refreshKoboldCppModelInventory(settings);
    renderModelParameterPresets(catalog);
    try { applyKoboldCppProcessStatus(await window.ataraxia.models.getKoboldCppStatus()); }
    catch { setKoboldCppProcessStatus('disconnected', uiMessage('gui_kobold_disconnected')); }
    modelSettingsStatus.textContent = '';
  } catch {
    modelParameterEditor.failLoad();
    setPersistentOperationFeedback(modelSettingsStatus, translate('モデル設定を読み込めませんでした。設定ファイルと接続プロファイルを確認してください。'));
  } finally {
    updateModelParameterPresetActions();
    updateProfileUseButton();
    refreshExplicitSettingsIndicators();
  }
}

koboldcppBuildDetect.addEventListener('click', async () => {
  koboldcppBuildDetect.disabled = true;
  koboldcppBuildStatus.textContent = translate('GPU情報を調べています。');
  try {
    const selection = await window.ataraxia.models.selectKoboldCppBuild(koboldcppBuildRequest.value);
    const names = selection.video_controller_names.join('、') || '名称を取得できませんでした';
    const detection = selection.detection_succeeded ? '検出成功' : '情報取得に失敗したため既定fallback';
    koboldcppBuildStatus.textContent = formatUiTranslation(localeData.targetLocale, 'gui_kobold_build_selected', selection.build, detection, names);
  } catch {
    setPersistentOperationFeedback(koboldcppBuildStatus, translate('ビルド選択を確認できませんでした。選択値を確認してください。'));
  } finally { koboldcppBuildDetect.disabled = false; }
});

koboldcppInstall.addEventListener('click', async () => {
  koboldcppInstall.disabled = true;
  koboldcppBuildDetect.disabled = true;
  koboldcppBuildStatus.textContent = translate('公式リリースを取得し、サイズとSHA-256を検証しています。');
  try {
    const installation = await window.ataraxia.models.installKoboldCpp(koboldcppBuildRequest.value);
    koboldcppBuildStatus.textContent = installation.simulated
      ? formatUiTranslation(localeData.targetLocale, 'gui_kobold_install_simulated', installation.assetName)
      : formatUi`${installation.releaseTag} の ${installation.assetName} をSHA-256検証後に配置しました（${installation.sha256}）。`;
  } catch {
    koboldcppBuildStatus.textContent = formatUiTranslation(localeData.targetLocale, 'gui_kobold_install_failed');
  } finally {
    koboldcppInstall.disabled = false;
    koboldcppBuildDetect.disabled = false;
  }
});

let lastKoboldCppStartupFailure;

const llamaStartupValidationMessages = {
  LLAMA_PROFILE_INVALID: '接続プロファイルでllama.cpp接続を選択して保存してください。ホストは127.0.0.1、モデル別名は英数字・ハイフン・アンダースコアで指定してください。',
  LLAMA_CONTEXT_INVALID: '生成設定のコンテキストサイズを正の整数に設定してください。',
  LLAMA_MODEL_REQUIRED: 'モデル管理で生成モデルのGGUFファイルを選択してください。',
  LLAMA_MODEL_PATH_INVALID: '生成モデルを設定済みの探索ディレクトリ内から選択し直してください。',
  LLAMA_MODEL_FORMAT_INVALID: '生成モデルにはGGUFファイルを選択してください。',
  LLAMA_BUILD_INVALID: 'llama.cppの実行ビルドをCPUまたはVulkanに設定してください。',
  LLAMA_PARAMETERS_INVALID: 'llama.cppの追加の起動引数を確認してください。管理項目の上書きはできません。',
};

function showKoboldCppStartupFailure(failure, backend = 'KoboldCpp') {
  const reasons = {
    out_of_memory: 'モデルの読み込みに必要なメモリが不足しています。',
    gpu_initialization: 'GPUを初期化できませんでした。実行ビルドを確認してください。',
    address_in_use: '指定ポートは既に使用されています。',
    model_unavailable: 'モデルを読み込めませんでした。',
    permission_denied: 'プロセスへのアクセスが拒否されました。',
    executable_missing: 'KoboldCpp実行ファイルが見つかりません。',
    local_socket_denied: 'ローカル接続の権限が拒否されました。',
    dependency_missing: 'KoboldCppの起動に必要なDLLが見つかりません。',
    invalid_image: 'KoboldCppまたは依存ファイルの実行形式が無効です。',
    access_violation: 'KoboldCppがメモリアクセス違反で終了しました。',
    illegal_instruction: 'KoboldCppが不正なCPU命令で終了しました。',
    startup_timeout: 'KoboldCppが準備完了を通知するまでの待機時間を超えました。',
    unknown: '起動失敗の原因を特定できませんでした。実行ファイル、モデル、起動設定を確認してください。',
  };
  const details = [translate('起動できませんでした。Ataraxiaログを確認してください。')];
  if (Number.isSafeInteger(failure?.exitCode)) details.push([translate('終了コード'), failure.exitCode].join(': '));
  const knownLlamaValidation = backend === 'llama.cpp' && Object.hasOwn(llamaStartupValidationMessages, failure?.validationIssue);
  if (!knownLlamaValidation && reasons[failure?.reason]) details.push(translate(reasons[failure.reason]).replaceAll('KoboldCpp', backend));
  if (failure?.validationIssue === 'MODEL_FILE_MISSING') {
    details.push(translate('設定の初期セットアップで生成モデルを取得するか、モデル管理で存在するGGUFファイルを選択してください。'));
  }
  if (Number.isSafeInteger(failure?.windowsStatus) && failure.windowsStatus >= 0xc0000000 && failure.windowsStatus <= 0xffffffff) {
    details.push([translate('Windows終了状態'), '0x' + failure.windowsStatus.toString(16).toUpperCase()].join(': '));
  }
  if (['SIGSEGV', 'SIGABRT', 'SIGILL', 'SIGBUS', 'SIGFPE', 'SIGKILL', 'SIGTERM', 'SIGINT'].includes(failure?.signal)) {
    details.push([translate('終了シグナル'), failure.signal].join(': '));
  }
  const outputLabels = { stdout: '標準出力あり', stderr: '標準エラー出力あり', both: '標準出力と標準エラー出力あり' };
  if (Object.hasOwn(outputLabels, failure?.observedOutput)) details.push(translate(outputLabels[failure.observedOutput]));
  const stageLabels = { model_loading: 'モデル読み込み段階', backend_initialization: '計算バックエンド初期化段階',
    server_starting: 'サーバー起動段階', api_ready: 'API待受段階' };
  if (Object.hasOwn(stageLabels, failure?.lastStage)) {
    details.push([translate('最後に検出した起動段階'), translate(stageLabels[failure.lastStage])].join(': '));
  }
  if (knownLlamaValidation) {
    details.push(translate(llamaStartupValidationMessages[failure.validationIssue]));
  }
  if (backend === 'KoboldCpp') setKoboldCppProcessStatus('disconnected', uiMessage('gui_kobold_disconnected'));
  projectStatus.textContent = details.join(' ');
  if (backend === 'llama.cpp') operationToast.notify(details.join(' '));
}

function applyKoboldCppProcessStatus(status) {
  const running = status.state === 'running';
  const starting = status.state === 'starting';
  if (running && koboldcppConnectionIndicator.dataset.state === 'starting') {
    projectStatus.textContent = translate('KoboldCppの起動が完了しました。');
  }
  if (running || starting) lastKoboldCppStartupFailure = undefined;
  if (!running && !starting && lastKoboldCppStartupFailure) {
    setKoboldCppProcessStatus('disconnected', uiMessage('gui_kobold_disconnected'));
    return;
  }
  setKoboldCppProcessStatus(running ? 'connected' : starting ? 'starting' : 'disconnected',
    running ? formatUi`${uiMessage('gui_kobold_connected')}（PID ${status.pid}）`
      : starting ? uiMessage('gui_kobold_starting') : uiMessage('gui_kobold_disconnected'));
}

function setKoboldCppProcessStatus(state, message) {
  koboldcppAction = renderLocalBackendAction({ toggle: koboldcppToggle, indicator: koboldcppConnectionIndicator,
    statusText: koboldcppProcessStatusText }, { state, message, startLabel: translate('ローカルKoboldCppを起動する'),
    stopLabel: translate('ローカルKoboldCppを停止する') });
  localRuntimeSettings.updateActions();
}

window.ataraxia.models.onKoboldCppStatusChanged((status) => applyKoboldCppProcessStatus(status));
window.ataraxia.models.onKoboldCppStatusChanged((status) => {
  if (status.state === 'running' && selectedSession && currentConversation) {
    renderConversation(currentConversation, false);
    void refreshReporterContinuationAvailability();
  }
});

async function startKoboldCppFromUi() {
  const revision = ++koboldcppActionRevision;
  lastKoboldCppStartupFailure = undefined;
  setKoboldCppProcessStatus('starting', uiMessage('gui_kobold_starting'));
  try {
    const status = await window.ataraxia.models.startKoboldCpp();
    if (revision !== koboldcppActionRevision) return;
    if (status.state === 'failed') {
      lastKoboldCppStartupFailure = status.failure;
      setKoboldCppProcessStatus('disconnected', uiMessage('gui_kobold_disconnected'));
      showKoboldCppStartupFailure(status.failure);
    } else applyKoboldCppProcessStatus(status);
  } catch {
    if (revision !== koboldcppActionRevision) return;
    try { applyKoboldCppProcessStatus(await window.ataraxia.models.getKoboldCppStatus()); }
    catch {
      setKoboldCppProcessStatus('disconnected', uiMessage('gui_kobold_disconnected'));
      reportProjectOperationFailure(translate('起動できませんでした。Ataraxiaログを確認してください。'));
    }
  }
}

koboldcppToggle.addEventListener('click', async () => {
  if (koboldcppToggle.disabled) return;
  if (koboldcppAction === 'start') {
    if (localRuntimeSettings.canStart('koboldcpp')) await startKoboldCppFromUi();
    return;
  }
  ++koboldcppActionRevision;
  lastKoboldCppStartupFailure = undefined;
  setKoboldCppProcessStatus('stopping', uiMessage('gui_kobold_stopping'));
  try {
    await window.ataraxia.models.stopKoboldCpp();
    setKoboldCppProcessStatus('disconnected', uiMessage('gui_kobold_disconnected'));
    projectStatus.textContent = translate('KoboldCppの停止が完了しました。');
  } catch {
    setKoboldCppProcessStatus('stop_unconfirmed', translate('停止できませんでした。Ataraxiaログを確認してください。'));
  }
});

koboldcppOpenLogs.addEventListener('click', async () => {
  koboldcppOpenLogs.disabled = true;
  koboldcppLogsStatus.textContent = translate('ログディレクトリを開いています。');
  try {
    const error = await window.ataraxia.diagnostics.openLogDirectory();
    if (error) throw new Error('LOG_DIRECTORY_OPEN_FAILED');
    koboldcppLogsStatus.textContent = formatUiTranslation(localeData.targetLocale, 'gui_log_folder_opened');
  } catch {
    setPersistentOperationFeedback(koboldcppLogsStatus, translate('Ataraxiaログディレクトリを開けませんでした。'));
  } finally {
    koboldcppOpenLogs.disabled = false;
  }
});

void (async () => {
  const settings = await window.ataraxia.models.getSettings();
  const active = settings.connection_profiles.find((profile) => profile.id === settings.active_connection_profile_id);
  if (resolveLocalBackend(active) === 'koboldcpp') {
    void startKoboldCppFromUi();
  } else if (resolveLocalBackend(active) === 'llama-cpp') {
    void startLlamaCppFromUi();
  }
})().catch(() => { /* 設定読込失敗時は外部プロセスを起動しない。 */ });

const llamaInstall = document.querySelector('#llama-cpp-install');
const llamaToggle = document.querySelector('#llama-cpp-toggle');
const llamaIndicator = document.querySelector('#llama-cpp-indicator');
const llamaStatusText = document.querySelector('#llama-cpp-status-text');
const llamaBuildStatus = document.querySelector('#llama-cpp-build-status');
let llamaState = 'stopped';
let llamaActionRevision = 0;
function displayLlamaStatus(status) {
  llamaState = status.state;
  const state = status.state === 'running' ? 'connected' : status.state === 'starting' ? 'starting'
    : status.state === 'stopping' ? 'stopping' : status.state === 'stop_unconfirmed' ? 'stop_unconfirmed' : 'disconnected';
  const message = status.state === 'running' && Number.isSafeInteger(status.pid)
    ? formatUi`${uiMessage('gui_kobold_connected')}（PID ${status.pid}）`
    : uiMessage(status.state === 'starting' ? 'gui_kobold_starting' : status.state === 'stopping' ? 'gui_kobold_stopping'
      : status.state === 'running' ? 'gui_kobold_connected' : 'gui_kobold_disconnected');
  renderLocalBackendAction({ toggle: llamaToggle, indicator: llamaIndicator, statusText: llamaStatusText }, {
    state, message, startLabel: translate('ローカルllama.cppを起動する'), stopLabel: translate('ローカルllama.cppを停止する'),
  });
  localRuntimeSettings.updateActions();
}
async function startLlamaCppFromUi() {
  const revision = ++llamaActionRevision;
  displayLlamaStatus({ state: 'starting' });
  llamaInstall.disabled = true;
  try {
    const status = await window.ataraxia.models.startLlamaCpp();
    if (revision !== llamaActionRevision) return;
    if (status.state === 'failed') {
      displayLlamaStatus({ state: 'stopped' });
      showKoboldCppStartupFailure(status.failure, 'llama.cpp');
    } else displayLlamaStatus(status);
  } catch {
    if (revision === llamaActionRevision) {
      try { displayLlamaStatus(await window.ataraxia.models.getLlamaCppStatus()); }
      catch { displayLlamaStatus({ state: 'stopped' }); }
      reportProjectOperationFailure(uiMessage('gui_llama_failed'));
    }
  } finally { if (revision === llamaActionRevision) llamaInstall.disabled = false; }
}
window.ataraxia.models.onLlamaCppStatusChanged(displayLlamaStatus);
void window.ataraxia.models.getLlamaCppStatus().then(displayLlamaStatus).catch(() => {});
llamaInstall.addEventListener('click', async () => {
  llamaInstall.disabled = llamaToggle.disabled = true;
  llamaBuildStatus.textContent = uiMessage('gui_llama_working');
  try {
    const installation = await window.ataraxia.models.installLlamaCpp();
    llamaBuildStatus.textContent = uiMessage('gui_llama_installed') + (installation?.build ? '（' + installation.build + '）' : '');
  } catch { reportProjectOperationFailure(uiMessage('gui_llama_failed')); }
  finally { llamaInstall.disabled = llamaToggle.disabled = false; localRuntimeSettings.updateActions(); }
});
llamaToggle.addEventListener('click', async () => {
  if (!['running', 'starting', 'stop_unconfirmed'].includes(llamaState)) {
    if (localRuntimeSettings.canStart('llama-cpp')) await startLlamaCppFromUi();
    return;
  }
  ++llamaActionRevision;
  displayLlamaStatus({ state: 'stopping' });
  try { displayLlamaStatus(await window.ataraxia.models.stopLlamaCpp()); }
  catch {
    llamaState = 'stop_unconfirmed';
    renderLocalBackendAction({ toggle: llamaToggle, indicator: llamaIndicator, statusText: llamaStatusText }, {
      state: 'stop_unconfirmed', message: translate('停止できませんでした。Ataraxiaログを確認してください。'),
      startLabel: translate('ローカルllama.cppを起動する'), stopLabel: translate('ローカルllama.cppを停止する'),
    });
  }
  finally { llamaToggle.disabled = llamaInstall.disabled = false; localRuntimeSettings.updateActions(); }
});

document.querySelector('#llama-cpp-inspect').addEventListener('click', async event => {
  const button = event.currentTarget;
  const status = document.querySelector('#llama-cpp-installation-status');
  button.disabled = true;
  try {
    const installation = await window.ataraxia.models.inspectLlamaCppInstallation();
    status.textContent = installation ? [
      installation.build && translate('ビルド') + '：' + installation.build,
      installation.executablePath && translate('実行ファイル') + '：' + installation.executablePath,
      installation.releaseTag && translate('リリース') + '：' + installation.releaseTag,
      installation.sha256 && 'SHA-256：' + installation.sha256
    ].filter(Boolean).join('\n')
      : translate('公式版は未配置です。');
  } catch { setPersistentOperationFeedback(status, uiMessage('gui_llama_failed')); }
  finally { button.disabled = false; }
});
document.querySelector('#llama-cpp-open-logs').addEventListener('click', async event => {
  const button = event.currentTarget;
  button.disabled = true;
  try {
    if (await window.ataraxia.diagnostics.openLogDirectory()) throw new Error('LOG_DIRECTORY_OPEN_FAILED');
  } catch { reportProjectOperationFailure(translate('Ataraxiaログディレクトリを開けませんでした。')); }
  finally { button.disabled = false; }
});

function profileOption(profile) {
  return { value: profile.id, label: formatUi`${profile.name}（${profile.protocol}、${profile.host}:${profile.port}）` };
}

function orderedConnectionProfiles(settings) {
  const priority = new Map(settings.default_connection_profiles.map((profile, index) => [profile.id, index]));
  return [...settings.connection_profiles].sort((a, b) =>
    (priority.get(a.id) ?? Infinity) - (priority.get(b.id) ?? Infinity) || 0);
}

function renderProfileSelection(settings, selectedId, creating = false) {
  const rows = orderedConnectionProfiles(settings).map(profile => {
    const option = profileOption(profile);
    if (profile.id === settings.active_connection_profile_id) option.label += '（' + translate('使用中') + '）';
    return option;
  });
  if (creating) rows.unshift({ value: '', label: translate('新しい接続プロファイル') });
  reactOptions.update(modelProfileSelect, rows);
  modelProfileSelect.value = creating ? '' : selectedId;
}

function renderModelSettings(settings, preferredManagerId = modelProfileEditorId) {
    const active = settings.connection_profiles.find(profile => profile.id === settings.active_connection_profile_id);
    localRuntimeSettings.synchronize(active);
    modelSettingsSnapshot = settings;
    renderModelDirectories(settings);
    renderModelSelectionStatuses(settings);
    modelThinkingEnabled.checked = settings.thinking_enabled;
    modelParameterFields.render(settings.request_parameters);
    modelParameterInputValid = true;
    modelParameterEditor.finishLoad(modelParameterFields.read(),
      modelParameterPresetCatalog.presets.find((preset) => preset.id === modelParameterPresetCatalog.active_preset_id));
    modelRequestParameters.value = JSON.stringify(modelParameterFields.read(), null, 2);
    modelSettingsDraftBaseline = modelSettingsFingerprint();
    const profileId = settings.connection_profiles.some((profile) => profile.id === preferredManagerId)
      ? preferredManagerId : settings.active_connection_profile_id;
    renderProfileSelection(settings, profileId);
    modelProfileDelete.disabled = settings.connection_profiles.length <= 1;
    modelProfileTestConnection.disabled = false;
    setModelProfileEditor(settings.connection_profiles.find((profile) => profile.id === profileId));
}

function renderModelDirectories(settings) {
  for (const control of modelControls) {
    renderReactElements(control.list, [reactRuntime.createElement(reactRuntime.ModelDirectoryRows, {
      directories: settings[control.directories] ?? [],
      standard: settings.standard_model_directory, standardLabel: translate('標準'),
      label: (directory) => translate('探索ディレクトリを除外') + ': ' + directory,
      openLabel: translate('保存済みディレクトリを開く'),
      onOpen: index => { void openRelatedDirectory({ kind: 'model', modelKind: control.kind, index,
        directory: settings[control.directories][index] }); },
      onRemove: (directory, button) => { void changeModelDirectory(control, directory, button); },
    })]);
  }
}

async function openRelatedDirectory(target) {
  try { await window.ataraxia.configuration.openRelatedDirectory(target); }
  catch { reportProjectOperationFailure(translate('ディレクトリを開けませんでした。')); }
}

for (const button of document.querySelectorAll('[data-open-related-directory]')) {
  button.addEventListener('click', () => { void openRelatedDirectory({ kind: button.dataset.openRelatedDirectory }); });
}

function modelStructureHint(analysis) {
  const labels = (analysis?.candidates ?? []).map(candidate => formatUiTranslation(localeData.targetLocale, 'model_structure_' + candidate.kind));
  return labels.length ? '（' + labels.join(' / ') + '）' : '';
}

async function refreshKoboldCppModelInventory(settings = modelSettingsSnapshot, requestedKind) {
  const controls = modelControls.filter(({ kind }) => !requestedKind || kind === requestedKind);
  await Promise.all(controls.map(async (control) => {
    const { kind, selector, refresh, field } = control;
    const sequence = (modelInventoryRefreshSequence.get(kind) ?? 0) + 1;
    modelInventoryRefreshSequence.set(kind, sequence);
    selector.disabled = true; refresh.disabled = true;
    try {
      const inventory = await window.ataraxia.models.listKoboldCppModelFiles(kind);
      if (modelInventoryRefreshSequence.get(kind) !== sequence) return;
      const rows = [{ value: '', label: kind === 'main' ? translate('生成モデルを選択')
        : kind === 'transcription' ? translate('音声認識モデルなし') : translate('Embeddingモデルなし') },
      ...inventory.map((model) => ({ value: model.path, modelName: model.name,
        label: (inventory.some((entry) => entry.name === model.name && entry.path !== model.path) ? model.path : model.name)
          + modelStructureHint(model.analysis) }))];
      const selected = inventory.find((model) => model.path === settings[field] || model.name === settings[field]);
      if (!selected && settings[field] && kind !== 'main') {
        rows.push({ value: settings[field], label: translate('設定済み（一覧に未検出）'), disabled: true });
      }
      reactOptions.update(selector, rows);
      selector.value = selected?.path ?? '';
      if (!selected && settings[field]) {
        const status = { main: koboldCppModelFileCurrent, transcription: koboldCppTranscriptionModelCurrent, embedding: koboldCppEmbeddingModelCurrent }[kind];
        status.textContent = translate('設定済み（一覧に未検出）') + ': ' + settings[field];
        // 「モデルなし」を選んだときに change が発生するよう、未検出の保存値を区別する。
        if (kind !== 'main') {
          selector.value = settings[field];
        }
      }
    } catch {
      if (modelInventoryRefreshSequence.get(kind) === sequence) setPersistentOperationFeedback(modelSettingsStatus, translate('モデル一覧を読み込めませんでした。探索ディレクトリを確認してください。'));
    } finally {
      if (modelInventoryRefreshSequence.get(kind) === sequence) { selector.disabled = false; refresh.disabled = false; }
    }
  }));
}

async function selectInstalledKoboldCppModel(kind, selector) {
  if (!selector.value && kind === 'main') return;
  for (const control of modelControls) control.selector.disabled = true;
  try {
    await window.ataraxia.models.selectInstalledKoboldCppModelFile(kind, selector.value);
    const settings = await window.ataraxia.models.getSettings();
    modelSettingsSnapshot = settings; renderModelDirectories(settings); renderModelSelectionStatuses(settings);
    await refreshKoboldCppModelInventory(settings);
    modelSettingsStatus.textContent = translate('KoboldCppモデルを保存しました。');
  } catch {
    setPersistentOperationFeedback(modelSettingsStatus, translate('一覧からモデルを選択できませんでした。再読込してファイル状態を確認してください。'));
    await refreshKoboldCppModelInventory();
  }
}

function renderModelSelectionStatuses(settings) {
  koboldCppModelFileCurrent.textContent = settings.model_file ? translate('選択中') + ': ' + settings.model_file : translate('モデル未選択');
  koboldCppTranscriptionModelCurrent.textContent = settings.transcription_model_file ? translate('選択中') + ': ' + settings.transcription_model_file : translate('音声認識モデル未選択');
  koboldCppEmbeddingModelCurrent.textContent = settings.embedding_model_file ? translate('選択中') + ': ' + settings.embedding_model_file : translate('Embeddingモデル未選択');
}

async function changeModelDirectory(control, directory, button) {
  button.disabled = true;
  try {
    const result = directory === undefined
      ? await window.ataraxia.models.addKoboldCppModelDirectory(control.kind)
      : await window.ataraxia.models.removeKoboldCppModelDirectory(control.kind, directory);
    if (result.status === 'cancelled') return;
    const settings = await window.ataraxia.models.getSettings();
    modelSettingsSnapshot = settings; renderModelDirectories(settings); renderModelSelectionStatuses(settings);
    await refreshKoboldCppModelInventory(settings, control.kind);
    modelSettingsStatus.textContent = translate('探索ディレクトリを保存しました。');
  } catch {
    setPersistentOperationFeedback(modelSettingsStatus, translate('探索ディレクトリを変更できませんでした。'));
  } finally { button.disabled = false; }
}

for (const control of modelControls) {
  control.selector.addEventListener('change', () => selectInstalledKoboldCppModel(control.kind, control.selector));
  control.add.addEventListener('click', () => changeModelDirectory(control, undefined, control.add));
  control.refresh.addEventListener('click', () => refreshKoboldCppModelInventory(modelSettingsSnapshot, control.kind));
}

function updateModelParameterPresetActions(catalog = modelParameterPresetCatalog) {
  const selected = catalog.presets.find((preset) => preset.id === modelParameterPresetSelect.value);
  modelParameterPresetSave.disabled = !modelParameterInputValid || !selected || !modelParameterEditor.canOverwrite(selected.id);
  modelParameterPresetRename.disabled = !selected || selected.origin !== 'user';
  modelParameterPresetDelete.disabled = !selected || selected.origin !== 'user';
}

function renderModelParameterPresets(catalog = modelParameterPresetCatalog) {
  const previousSelection = modelParameterPresetSelect.value;
  const activeChanged = catalog.active_preset_id !== renderedModelParameterPresetActiveId;
  reactOptions.update(modelParameterPresetSelect, catalog.presets.map((preset) => ({ value: preset.id,
    label: formatUi`${preset.name}${preset.origin === 'user' ? translate('（個人）') : translate('（内蔵）')}` })));
  modelParameterPresetSelect.value = !activeChanged && catalog.presets.some((preset) => preset.id === previousSelection)
    ? previousSelection : catalog.active_preset_id;
  renderedModelParameterPresetActiveId = catalog.active_preset_id;
  modelParameterPresetSelect.disabled = catalog.presets.length === 0;
  modelParameterPresetApply.disabled = modelParameterPresetSelect.disabled;
  updateModelParameterPresetActions(catalog);
}

modelParameterPresetSelect.addEventListener('change', () => renderModelParameterPresets());
modelParameterPresetApply.addEventListener('click', async () => {
  modelParameterPresetApply.disabled = true;
  try {
    const selectedId = modelParameterPresetSelect.value;
    const selected = modelParameterPresetCatalog.presets.find((preset) => preset.id === selectedId);
    if (!selected) return;
    const activePresetId = modelParameterPresetCatalog.active_preset_id;
    const current = await window.ataraxia.models.getSettings();
    const expected = { activePresetId, selectedId, requestParameters: current.request_parameters,
      selectedParameters: selected.request_parameters };
    const [latest, latestCatalog] = await Promise.all([
      window.ataraxia.models.getSettings(), window.ataraxia.models.getParameterPresets(),
    ]);
    if (!isModelPresetReviewCurrent(expected, { settings: latest, catalog: latestCatalog,
      selectedId: modelParameterPresetSelect.value })) {
      setPersistentOperationFeedback(modelSettingsStatus, translate('設定が変更されたか、保存できませんでした。'));
      return;
    }
    modelParameterPresetCatalog = await window.ataraxia.models.selectParameterPreset(selectedId);
    const settings = await window.ataraxia.models.getSettings();
    renderModelSettings(settings); renderModelParameterPresets(modelParameterPresetCatalog);
    modelSettingsStatus.textContent = formatUiTranslation(localeData.targetLocale, 'gui_model_preset_applied');
  } catch { setPersistentOperationFeedback(modelSettingsStatus, translate('プリセットを適用できませんでした。現在のプリセット一覧を再読み込みしてください。')); }
  finally { modelParameterPresetApply.disabled = false; renderModelParameterPresets(); }
});
modelParameterPresetCreate.addEventListener('click', async () => {
  modelParameterPresetCreate.disabled = true;
  try {
    const name = modelParameterPresetName.value;
    const values = readModelParameterValues();
    modelParameterPresetCatalog = await window.ataraxia.models.createParameterPreset(name, values);
    modelParameterPresetName.value = '';
    renderModelSettings(await window.ataraxia.models.getSettings());
    renderModelParameterPresets(modelParameterPresetCatalog);
    modelSettingsStatus.textContent = formatUiTranslation(localeData.targetLocale, 'gui_personal_preset_created');
  } catch { setPersistentOperationFeedback(modelSettingsStatus, translate('個人プリセットを保存できませんでした。名前と生成パラメータを確認してください。')); }
  finally { modelParameterPresetCreate.disabled = false; }
});
modelParameterPresetSave.addEventListener('click', async () => {
  const presetId = modelParameterPresetCatalog.active_preset_id;
  if (modelParameterPresetSelect.value !== presetId || !modelParameterEditor.beginSave(presetId)) return;
  updateModelParameterPresetActions();
  try {
    const values = readModelParameterValues();
    modelParameterPresetCatalog = await window.ataraxia.models.saveParameterPreset(
      presetId, values);
    modelParameterEditor.saved(values, readModelParameterValues());
    renderModelParameterPresets(modelParameterPresetCatalog);
    modelSettingsStatus.textContent = formatUiTranslation(localeData.targetLocale, 'gui_personal_preset_updated');
  } catch {
    modelParameterEditor.failSave();
    setPersistentOperationFeedback(modelSettingsStatus, translate('個人プリセットを更新できませんでした。生成パラメータを確認してください。'));
  }
  finally { renderModelParameterPresets(); }
});
modelParameterPresetRename.addEventListener('click', async () => {
  const selected = modelParameterPresetCatalog.presets.find((preset) => preset.id === modelParameterPresetSelect.value);
  if (!selected || selected.origin !== 'user') return;
  modelParameterPresetRename.disabled = true;
  try {
    modelParameterPresetCatalog = await window.ataraxia.models.renameParameterPreset(selected.id, modelParameterPresetName.value);
    modelParameterPresetName.value = '';
    renderModelParameterPresets(modelParameterPresetCatalog);
    modelSettingsStatus.textContent = formatUiTranslation(localeData.targetLocale, 'gui_personal_preset_renamed');
  } catch { setPersistentOperationFeedback(modelSettingsStatus, translate('個人プリセット名を変更できませんでした。名前を確認してください。')); }
  finally { renderModelParameterPresets(); }
});
modelParameterPresetDelete.addEventListener('click', () => {
  const selected = modelParameterPresetCatalog.presets.find((preset) => preset.id === modelParameterPresetSelect.value);
  if (!selected || selected.origin !== 'user') return;
  modelParameterPresetDeleteMessage.textContent = formatUi`「${selected.name}」を削除します。この操作は取り消せません。`;
  modelParameterPresetDeleteStatus.textContent = '';
  modelParameterPresetDeleteDialog.showModal();
  modelParameterPresetDeleteCancel.focus();
});
modelParameterPresetDeleteCancel.addEventListener('click', () => {
  if (!modelParameterPresetDeleteConfirm.disabled) modelParameterPresetDeleteDialog.close();
});
modelParameterPresetDeleteDialog.addEventListener('cancel', (event) => {
  if (modelParameterPresetDeleteConfirm.disabled) event.preventDefault();
});
modelParameterPresetDeleteDialog.addEventListener('close', () => {
  if (restoreModelParameterPresetSelectionFocus) {
    restoreModelParameterPresetSelectionFocus = false;
    modelParameterPresetSelect.focus();
  }
});
modelParameterPresetDeleteConfirm.addEventListener('click', async () => {
  const selectedId = modelParameterPresetSelect.value;
  modelParameterPresetDeleteConfirm.disabled = true;
  modelParameterPresetDeleteCancel.disabled = true;
  modelParameterPresetDeleteStatus.textContent = translate('個人プリセットを削除しています。');
  try {
    modelParameterPresetCatalog = await window.ataraxia.models.deleteParameterPreset(selectedId);
    renderModelSettings(await window.ataraxia.models.getSettings());
    renderModelParameterPresets(modelParameterPresetCatalog);
    restoreModelParameterPresetSelectionFocus = true;
    modelParameterPresetDeleteDialog.close();
    modelParameterPresetSelect.focus();
    modelSettingsStatus.textContent = formatUiTranslation(localeData.targetLocale, 'gui_personal_preset_deleted');
  } catch { setPersistentOperationFeedback(modelParameterPresetDeleteStatus, translate('個人プリセットを削除できませんでした。')); }
  finally {
    modelParameterPresetDeleteConfirm.disabled = false;
    modelParameterPresetDeleteCancel.disabled = false;
  }
});
modelParameterPresetImport.addEventListener('click', async () => {
  modelParameterPresetImport.disabled = true;
  try {
    const current = await window.ataraxia.models.getSettings();
    const displayedParameters = readModelParameterValues();
    if (current.active_connection_profile_id !== modelProfileSelect.value
        || current.thinking_enabled !== modelThinkingEnabled.checked
        || JSON.stringify(current.request_parameters) !== JSON.stringify(displayedParameters)) {
      modelSettingsStatus.textContent = formatUiTranslation(localeData.targetLocale, 'gui_model_import_unsaved');
      return;
    }
    const preview = await window.ataraxia.models.previewParameterPresetImport();
    if (!preview) return;
    if (preview.status === 'empty') {
      modelSettingsStatus.textContent = formatUi`取り込み可能なプリセットはありません（ID重複 ${preview.skipped_count} 件）。`;
      return;
    }
    modelParameterPresetImportReviewId = preview.review_id;
    modelParameterPresetImportReview.value = JSON.stringify(preview.presets, null, 2);
    const ignored = preview.ignored_fields.length ? preview.ignored_fields.join(', ') : 'なし';
    modelParameterPresetImportMessage.textContent = formatUi`候補 ${preview.presets.length} 件、ID重複 ${preview.skipped_count} 件を除外しました。非対応項目: ${ignored}。表示内容を確認・編集し、明示的に取り込んでください。`;
    modelParameterPresetImportDialog.showModal();
    modelParameterPresetImportCancel.focus();
  } catch { setPersistentOperationFeedback(modelSettingsStatus, translate('外部プリセットを読み込めませんでした。JSON形式と4 MiB以下のサイズを確認してください。')); }
  finally { modelParameterPresetImport.disabled = false; }
});
async function cancelModelParameterPresetImport() {
  const reviewId = modelParameterPresetImportReviewId;
  modelParameterPresetImportReviewId = '';
  modelParameterPresetImportDialog.close();
  if (reviewId) await window.ataraxia.models.cancelParameterPresetImport(reviewId);
}
modelParameterPresetImportCancel.addEventListener('click', () => { void cancelModelParameterPresetImport(); });
modelParameterPresetImportDialog.addEventListener('cancel', (event) => {
  event.preventDefault();
  void cancelModelParameterPresetImport();
});
modelParameterPresetImportConfirm.addEventListener('click', async () => {
  modelParameterPresetImportConfirm.disabled = true;
  try {
    const reviewed = JSON.parse(modelParameterPresetImportReview.value);
    const outcome = await window.ataraxia.models.saveParameterPresetImport(modelParameterPresetImportReviewId, reviewed);
    modelParameterPresetImportReviewId = '';
    modelParameterPresetImportDialog.close();
    modelParameterPresetCatalog = outcome.catalog;
    renderModelParameterPresets(modelParameterPresetCatalog);
    modelSettingsStatus.textContent = outcome.status === 'saved'
      ? formatUi`モデルプリセット ${outcome.imported_count} 件を取り込みました。選択中のプリセットと生成設定は変更していません。`
      : translate('取り込むプリセットがありませんでした。選択中のプリセットと生成設定は変更していません。');
  } catch { modelParameterPresetImportMessage.textContent = translate('JSONまたは内容を確認してください。ID、名前、値の改変や重複がある場合は保存されません。'); }
  finally { modelParameterPresetImportConfirm.disabled = false; }
});

function setModelProfileEditor(profile) {
  modelProfileCreating = !profile;
  modelProfileEditorId = profile?.id ?? '';
  const values = profile ?? modelSettingsSnapshot.default_connection_profiles[0];
  modelProfileName.value = profile?.name ?? '新しいローカル接続';
  modelProfileHost.value = values.host;
  modelProfilePort.value = String(values.port);
  modelProfileProtocol.value = values.protocol;
  modelProfileLocalBackend.value = resolveProfileBackend(values);
  modelProfileModelId.value = values.model_id;
  modelProfileGeneratePath.value = values.generate_path;
  modelProfileTokenPath.value = values.token_count_path;
  modelProfileTokenFormat.value = values.token_count_request_format;
  modelProfileTokenField.value = values.token_count_response_field;
  modelProfileEmbeddingId.value = values.embedding_model_id;
  modelProfileEmbeddingPath.value = values.embedding_path;
  const supported = new Set(values.input_media_types);
  for (const checkbox of modelProfileMediaTypes.querySelectorAll('input[type="checkbox"]')) {
    checkbox.checked = supported.has(checkbox.value);
  }
  modelProfileSave.textContent = modelProfileCreating ? translate('接続プロファイルを追加') : translate('接続プロファイルを保存');
  modelProfileDelete.disabled = modelProfileCreating || modelSettingsSnapshot?.connection_profiles.length <= 1;
  modelProfileTestConnection.disabled = modelProfileCreating;
  modelProfileEditorBaseline = JSON.stringify(readModelProfileEditor());
  updateProfileUseButton();

}

function updateProfileUseButton() {
  modelConnectionSettingsSave.disabled = modelProfileCreating
    || modelProfileEditorId === modelSettingsSnapshot?.active_connection_profile_id
    || JSON.stringify(readModelProfileEditor()) !== modelProfileEditorBaseline;
}

function refreshExplicitSettingsIndicators() {
  const profileDirty = Boolean(modelSettingsSnapshot && (modelProfileCreating
    || JSON.stringify(readModelProfileEditor()) !== modelProfileEditorBaseline));
  const generationDirty = Boolean(modelSettingsSnapshot && modelSettingsDraftBaseline
    && (!modelParameterInputValid || modelSettingsFingerprint() !== modelSettingsDraftBaseline));
  const commandDirty = Boolean(commandPolicyDraftBaseline && commandPolicyJson.value !== commandPolicyDraftBaseline);
  for (const [id, dirty] of [['model-profile-draft-status', profileDirty], ['model-settings-draft-status', generationDirty],
    ['command-policy-draft-status', commandDirty]]) {
    document.getElementById(id).textContent = dirty ? translate('未保存の変更') : '';
  }
  modelProfileSave.disabled = !modelSettingsSnapshot || !profileDirty || modelProfileEditorForm.dataset.saving === 'true';
  modelSettingsSave.disabled = !generationDirty || !modelParameterInputValid || modelSettingsForm.dataset.saving === 'true';
  commandPolicySave.disabled = !commandDirty || commandPolicyForm.dataset.saving === 'true';
}

for (const event of ['input', 'change', 'click']) document.addEventListener(event, refreshExplicitSettingsIndicators);

modelProfileEditorForm.addEventListener('input', updateProfileUseButton);
modelProfileEditorForm.addEventListener('change', updateProfileUseButton);

function readModelProfileEditor() {
  return {
    ...(modelProfileCreating ? {} : { id: modelProfileEditorId }),
    name: modelProfileName.value,
    host: modelProfileHost.value,
    port: Number(modelProfilePort.value),
    protocol: modelProfileProtocol.value,
    local_backend: modelProfileLocalBackend.value,
    model_id: modelProfileModelId.value,
    generate_path: modelProfileGeneratePath.value,
    token_count_path: modelProfileTokenPath.value,
    token_count_request_format: modelProfileTokenFormat.value,
    token_count_response_field: modelProfileTokenField.value,
    embedding_model_id: modelProfileEmbeddingId.value,
    embedding_path: modelProfileEmbeddingPath.value,
    input_media_types: [...modelProfileMediaTypes.querySelectorAll('input[type="checkbox"]:checked')]
      .map((checkbox) => checkbox.value),
  };
}

async function saveModelSettings(connectionOnly = false) {
  if (!connectionOnly && !modelSettingsForm.reportValidity()) return false;
  modelSettingsSave.disabled = true;
  modelSettingsForm.dataset.saving = 'true';
  modelConnectionSettingsSave.disabled = true;
  try {
    const settings = await window.ataraxia.models.updateSettings({
      active_connection_profile_id: connectionOnly ? modelProfileEditorId : modelSettingsSnapshot.active_connection_profile_id,
      thinking_enabled: connectionOnly ? modelSettingsSnapshot.thinking_enabled : modelThinkingEnabled.checked,
      request_parameters: connectionOnly ? modelSettingsSnapshot.request_parameters : readModelParameterValues(),
    });
    const active = settings.connection_profiles.find(profile => profile.id === settings.active_connection_profile_id);
    localRuntimeSettings.synchronize(active);
    modelSettingsSnapshot = settings;
    refreshModelAvailability(true);
    renderProfileSelection(settings, modelProfileEditorId, modelProfileCreating);
    if (!connectionOnly) {
      modelThinkingEnabled.checked = settings.thinking_enabled;
      modelRequestParameters.value = JSON.stringify(settings.request_parameters, null, 2);
      modelSettingsDraftBaseline = modelSettingsFingerprint();
    }
    modelSettingsStatus.textContent = formatUiTranslation(localeData.targetLocale, 'gui_model_settings_saved');
    return true;
  } catch {
    if (connectionOnly) {
      operationToast.notify(translate('接続を変更できませんでした。バックエンドの停止状態と接続プロファイルを確認してください。'));
    } else setPersistentOperationFeedback(modelSettingsStatus, translate('モデル設定を保存できませんでした。接続プロファイル、思考モード、生成パラメータを確認してください。'));
    return false;
  } finally {
    delete modelSettingsForm.dataset.saving;
    updateProfileUseButton();
    refreshExplicitSettingsIndicators();
  }
}
modelSettingsForm.addEventListener('submit', event => {
  event.preventDefault();
  void saveModelSettings(event.submitter?.id === 'model-settings-save-connection');
});

function modelSettingsFingerprint() {
  try {
    const ordered = value => Array.isArray(value) ? value.map(ordered) : value && typeof value === 'object'
      ? Object.fromEntries(Object.keys(value).sort().map(key => [key, ordered(value[key])])) : value;
    return JSON.stringify(ordered([modelThinkingEnabled.checked, readModelParameterValues()]));
  } catch { return null; }
}

function pendingSettingsDrafts() {
  const drafts = (settingsDraftGroups?.dirty() ?? []).map(group => ({
    label: group.label,
    save: () => settingsDraftGroups.save(group), discard: () => settingsDraftGroups.discard(group),
  }));
  if (modelSettingsSnapshot && (modelProfileCreating || JSON.stringify(readModelProfileEditor()) !== modelProfileEditorBaseline)) {
    drafts.push({ label: translate('接続プロファイル'), save: saveModelProfile, discard() {
      const id = modelProfileEditorId || modelSettingsSnapshot.active_connection_profile_id;
      renderProfileSelection(modelSettingsSnapshot, id);
      setModelProfileEditor(modelSettingsSnapshot.connection_profiles.find(profile => profile.id === id));
    } });
  }
  if (modelSettingsSnapshot && modelSettingsDraftBaseline && (!modelParameterInputValid || modelSettingsFingerprint() !== modelSettingsDraftBaseline)) {
    drafts.push({ label: translate('生成設定'), save: () => saveModelSettings(false), discard() {
      modelThinkingEnabled.checked = modelSettingsSnapshot.thinking_enabled;
      modelParameterFields.render(modelSettingsSnapshot.request_parameters);
      modelRequestParameters.value = JSON.stringify(modelParameterFields.read(), null, 2);
      modelParameterInputValid = true;
      modelParameterEditor.change(modelParameterFields.read());
      updateModelParameterPresetActions();
    } });
  }
  if (commandPolicyDraftBaseline && commandPolicyJson.value !== commandPolicyDraftBaseline) {
    drafts.push({ label: translate('コマンド許可規則'), save: saveCommandPolicy, discard() {
      commandPolicyEditor.load(JSON.parse(commandPolicyDraftBaseline));
    } });
  }
  return drafts;
}

function guardSettingsNavigation(navigate) {
  const drafts = pendingSettingsDrafts();
  if (!drafts.length) return false;
  if (settingsNavigationPending) return true;
  settingsNavigationPending = true;
  const dialog = document.querySelector('#settings-unsaved-dialog');
  const list = document.querySelector('#settings-unsaved-list');
  const status = document.querySelector('#settings-unsaved-status');
  const cancel = document.querySelector('#settings-unsaved-cancel');
  const discard = document.querySelector('#settings-unsaved-discard');
  const save = document.querySelector('#settings-unsaved-save');
  list.replaceChildren(...drafts.map(draft => {
    const item = document.createElement('li'); item.textContent = draft.label; return item;
  }));
  status.textContent = '';
  const onCancel = () => dialog.close('cancel');
  const onDiscard = () => { for (const draft of drafts) draft.discard(); dialog.close('discard'); };
  const onSave = async () => {
    cancel.disabled = discard.disabled = save.disabled = true;
    status.textContent = translate('保存中');
    try {
      for (const draft of drafts) {
        if (!await draft.save()) { dialog.close('failed'); return; }
      }
      dialog.close('saved');
    } catch { dialog.close('failed'); }
    finally { cancel.disabled = discard.disabled = save.disabled = false; }
  };
  const onCancelDialog = event => { if (save.disabled) event.preventDefault(); };
  cancel.addEventListener('click', onCancel);
  discard.addEventListener('click', onDiscard);
  save.addEventListener('click', onSave);
  dialog.addEventListener('cancel', onCancelDialog);
  dialog.addEventListener('close', () => {
    cancel.removeEventListener('click', onCancel); discard.removeEventListener('click', onDiscard);
    save.removeEventListener('click', onSave); dialog.removeEventListener('cancel', onCancelDialog);
    settingsNavigationPending = false;
    if (['saved', 'discard'].includes(dialog.returnValue)) navigate();
  }, { once: true });
  dialog.returnValue = '';
  dialog.showModal();
  cancel.focus();
  return true;
}

modelProfileManageSelect.addEventListener('change', () => {
  void changeProfileEditor(modelProfileSelect.value);
});

modelProfileNew.addEventListener('click', () => { void changeProfileEditor(null); });

function confirmProfileDiscard() {
  const dialog = document.querySelector('#model-profile-discard-dialog');
  const cancel = document.querySelector('#model-profile-discard-cancel');
  const confirm = document.querySelector('#model-profile-discard-confirm');
  return new Promise(resolve => {
    const onCancel = () => dialog.close('cancel');
    const onConfirm = () => dialog.close('discard');
    cancel.addEventListener('click', onCancel);
    confirm.addEventListener('click', onConfirm);
    dialog.addEventListener('close', () => {
      cancel.removeEventListener('click', onCancel);
      confirm.removeEventListener('click', onConfirm);
      resolve(dialog.returnValue === 'discard');
    }, { once: true });
    dialog.returnValue = '';
    dialog.showModal();
    cancel.focus();
  });
}

async function changeProfileEditor(selectedId) {
  if (selectedId === modelProfileEditorId || (selectedId === null && modelProfileCreating)) return;
  if (JSON.stringify(readModelProfileEditor()) !== modelProfileEditorBaseline) {
    modelProfileSelect.value = modelProfileEditorId;
    if (!await confirmProfileDiscard()) { modelProfileSelect.focus(); return; }
  }
  if (selectedId === null) {
    renderProfileSelection(modelSettingsSnapshot, '', true);
    setModelProfileEditor(undefined);
    modelProfileName.focus();
    modelProfileStatus.textContent = translate('接続先の情報を入力して追加してください。');
    return;
  }
  const profile = modelSettingsSnapshot.connection_profiles.find(item => item.id === selectedId);
  if (!profile) return;
  renderProfileSelection(modelSettingsSnapshot, selectedId);
  setModelProfileEditor(profile);
  modelProfileStatus.textContent = '';
}

const profilesResetDialog = document.querySelector('#model-profiles-reset-dialog');
const profilesResetConfirm = document.querySelector('#model-profiles-reset-confirm');
const profilesResetCancel = document.querySelector('#model-profiles-reset-cancel');
document.querySelector('#model-profiles-reset').addEventListener('click', () => {
  profilesResetDialog.showModal();
  profilesResetCancel.focus();
});
profilesResetCancel.addEventListener('click', () => profilesResetDialog.close());
profilesResetDialog.addEventListener('cancel', event => { if (profilesResetConfirm.disabled) event.preventDefault(); });
profilesResetConfirm.addEventListener('click', async () => {
  profilesResetConfirm.disabled = profilesResetCancel.disabled = true;
  try {
    renderModelSettings(await window.ataraxia.models.resetProfiles());
    profilesResetDialog.close();
    modelProfileStatus.textContent = translate('接続プロファイル群を既定に戻しました。');
  } catch {
    profilesResetDialog.close();
    operationToast.notify(translate('接続プロファイル群を初期化できませんでした。起動状態を確認してください。'));
  } finally { profilesResetConfirm.disabled = profilesResetCancel.disabled = false; }
});

modelProfileTestConnection.addEventListener('click', async () => {
  const profileId = modelProfileManageSelect.value;
  if (!profileId) return;
  const profileName = modelSettingsSnapshot.connection_profiles.find((profile) => profile.id === profileId)?.name ?? '選択プロファイル';
  modelProfileTestConnection.disabled = true;
  modelProfileStatus.textContent = formatUi`「${profileName}」のローカルモデルとTokenizerを確認しています。`;
  try {
    const result = await window.ataraxia.models.testConnection(profileId);
    const embedding = result.embedding_model_id ? `、Embedding ${result.embedding_model_id}を確認` : '';
    modelProfileStatus.textContent = formatUi`「${profileName}」接続成功：モデル${result.model_count}件、選択モデル利用可能、Tokenizer ${result.token_count} tokens${embedding}`;
  } catch (error) {
    modelProfileStatus.textContent = error?.message?.includes('Configured model is not available from the local models endpoint.')
      ? translate('接続しましたが、設定したModel IDは一覧にありません。')
      : translate('接続を確認できませんでした。ローカルAPI、Tokenizer、Embeddingの設定と起動状態を確認してください。');
  } finally {
    modelProfileTestConnection.disabled = modelProfileCreating;
  }
});

async function saveModelProfile() {
  if (!modelProfileEditorForm.reportValidity()) return false;
  const creating = modelProfileCreating;
  modelProfileSave.disabled = true;
  modelProfileEditorForm.dataset.saving = 'true';
  try {
    const settings = creating
      ? await window.ataraxia.models.createProfile(readModelProfileEditor())
      : await window.ataraxia.models.updateProfile(readModelProfileEditor());
    const profile = creating ? settings.connection_profiles.at(-1) : modelProfileManageSelect.value;
    const id = typeof profile === 'string' ? profile : profile.id;
    modelSettingsSnapshot = settings;
    localRuntimeSettings.synchronize(settings.connection_profiles.find(item => item.id === settings.active_connection_profile_id));
    renderProfileSelection(settings, id);
    setModelProfileEditor(settings.connection_profiles.find(item => item.id === id));
    modelProfileDelete.disabled = settings.connection_profiles.length <= 1;
    modelProfileStatus.textContent = creating
      ? formatUiTranslation(localeData.targetLocale, 'gui_connection_profile_added_you_can_enable_it_from_the_selection_list')
      : formatUiTranslation(localeData.targetLocale, 'gui_connection_profile_saved');
    return true;
  } catch {
    setPersistentOperationFeedback(modelProfileStatus, translate('接続プロファイルを保存できませんでした。ループバックホスト、APIパス、トークナイザー契約、メディアの入力能力を確認してください。'));
    return false;
  } finally {
    delete modelProfileEditorForm.dataset.saving;
    refreshExplicitSettingsIndicators();
  }
}
modelProfileEditorForm.addEventListener('submit', event => { event.preventDefault(); void saveModelProfile(); });

modelProfileDelete.addEventListener('click', () => {
  const profile = modelSettingsSnapshot.connection_profiles.find((item) => item.id === modelProfileManageSelect.value);
  if (!profile || modelSettingsSnapshot.connection_profiles.length <= 1) return;
  modelProfileDeleteMessage.textContent = formatUi`「${profile.name}」を削除します。この操作は取り消せません。`;
  modelProfileDeleteStatus.textContent = '';
  modelProfileDeleteDialog.showModal();
  modelProfileDeleteCancel.focus();
});

modelProfileDeleteCancel.addEventListener('click', () => modelProfileDeleteDialog.close('cancel'));
modelProfileDeleteDialog.addEventListener('cancel', (event) => {
  if (modelProfileDeleteConfirm.disabled) event.preventDefault();
});
modelProfileDeleteConfirm.addEventListener('click', async () => {
  const profileId = modelProfileManageSelect.value;
  modelProfileDeleteConfirm.disabled = true;
  modelProfileDeleteCancel.disabled = true;
  modelProfileDeleteStatus.textContent = translate('接続プロファイルを削除しています。');
  try {
    const settings = await window.ataraxia.models.deleteProfile(profileId);
    renderModelSettings(settings);
    modelProfileStatus.textContent = translate('接続プロファイルを削除しました。最後のプロファイルは削除できません。');
    modelProfileDeleteDialog.close('deleted');
    modelProfileDelete.focus();
  } catch {
    setPersistentOperationFeedback(modelProfileDeleteStatus, translate('接続プロファイルを削除できませんでした。最後のプロファイルは削除できません。'));
  } finally {
    modelProfileDeleteConfirm.disabled = false;
    modelProfileDeleteCancel.disabled = false;
  }
});

async function refreshSessions(projectName, list, { includeArchived = false } = {}) {
  const refreshRevision = (sessionListRefreshRevisions.get(list) ?? 0) + 1;
  sessionListRefreshRevisions.set(list, refreshRevision);
  let sessions;
  try {
    sessions = await window.ataraxia.sessions.list(projectName);
  } catch (error) {
    if (!list.isConnected || sessionListRefreshRevisions.get(list) !== refreshRevision) return;
    throw error;
  }
  if (!list.isConnected || sessionListRefreshRevisions.get(list) !== refreshRevision) return;
  const projectRow = list.closest('[data-project-row]');
  const archivedSessionsDialog = document.getElementById(`archived-sessions-dialog-${projectName}`);
  const archivedList = archivedSessionsDialog?.querySelector('[data-archived-session-list]');
  const showArchived = includeArchived || archivedSessionsDialog?.open === true;
  const orderedSessions = [...getSessionBranchTree(sessions.filter((session) => !session.archived)),
    ...(showArchived ? getSessionBranchTree(sessions.filter((session) => session.archived)) : [])];
  const row = (session) => createSessionRow(projectName, session, list);
  renderReactElements(list, orderedSessions.filter((session) => !session.archived).map(row));
  renderReactElements(archivedList, orderedSessions.filter((session) => session.archived).map(row));
  applyProjectSessionFilter();
  return sessions;
}

function createSessionRow(projectName, session, list, { recent = false } = {}) {
  return reactRuntime.createReactSessionRow({ key: JSON.stringify([projectName, session.id]), projectName, session, recent,
    selected: selectedSession?.projectName === projectName && selectedSession.id === session.id,
    running: isSessionWorkflowActive(projectName, session.id),
    labels: { unread: translate('未読'), running: translate('実行中'),
      tags: recent ? projectName : (session.tags ?? []).length ? formatUi`タグ: ${session.tags.join(' · ')}` : translate('タグなし'),
      accessible: [session.pinned ? translate('固定済み、') : '', session.unread ? translate('未読、') : '',
        session.title, recent ? projectName : '', session.tags?.length ? formatUi`タグ: ${session.tags.join(', ')}` : ''].filter(Boolean).join(' ') },
    onSelect: () => selectSession(projectName, session),
    menu: createSessionMenuBindings(projectName, session, list),
  });
}

function createSessionMenuBindings(projectName, session, list) {
  const target = { projectName, sessionId: session.id };
  const action = (id, icon, label, attributes, run, extra = {}) => createMenuOperation({ id, icon, label,
    attributes, run, target, confirmation: id === 'delete' ? 'dialog' : 'none', ...extra });
  const classification = (id, label, icon, keys, values, value, save, success) => {
    let current = value ?? '';
    return { type: 'classification', id,
    sessionId: session.id, label: translate(label), icon, accessible: id === 'status'
      ? formatUi`${session.title}の状態` : formatUi`${session.title}の優先度`,
    value: value ?? '', options: resolveUiTranslationKeys(localeData.targetLocale, keys).map((text, index) => ({ value: values[index], label: text })),
    change: async (select) => {
      const saved = await saveSessionClassification({ select, previous: current, save, success, field: id, projectName, session, list });
      if (saved) current = saved[id];
    },
    };
  };
  const flags = [
    ['pinned', !session.pinned, session.pinned ? '固定を解除' : 'セッションを固定'],
    ['unread', !session.unread, session.unread ? '既読にする' : '未読にする'],
    ['archived', !session.archived, session.archived ? 'アーカイブから復元' : 'アーカイブ'],
  ].map(([flag, value, label]) => action(flag, flag === 'pinned' ? (value ? 'pin' : 'unpin') : flag === 'unread' ? 'dialog-info' : 'folder-open',
    translate(label), { 'data-session-flag': flag, 'data-session-id': session.id }, async () => {
      try {
        const save = flag === 'pinned' ? window.ataraxia.sessions.setPinned
          : flag === 'archived' ? window.ataraxia.sessions.setArchived : window.ataraxia.sessions.setUnread;
        const saved = await save(projectName, session.id, value);
        const message = flag === 'archived' ? translate(value ? 'セッションをアーカイブしました。' : 'セッションを復元しました。')
          : flag === 'pinned' ? translate(value ? 'セッションを固定しました。' : 'セッションの固定を解除しました。')
            : translate(value ? 'セッションを未読にしました。' : 'セッションを既読にしました。');
        await Promise.all([refreshSessions(projectName, list), refreshRecentSessions()]);
        offerSessionClassificationUndo({ projectName, session, list, field: flag, previous: !value, expected: saved[flag], message });
      } catch { reportProjectOperationFailure(translate('セッション状態を保存できませんでした。')); }
    }, { busy: true }));
  const exportActions = ['json', 'jsonl', 'training_jsonl', 'text', 'markdown', 'csv'].flatMap((format) => {
    const [label] = resolveUiTranslationKeys(localeData.targetLocale, ['gui_export_format_' + format]);
    const attributes = { 'data-export-format': format, 'data-project-name': projectName, 'data-export-session-id': session.id };
    return [action('copy-' + format, 'copy', label, { ...attributes, 'data-export-action': 'copy' }, async () => {
      try {
        await window.ataraxia.conversation.exportToClipboard(projectName, session.id, format);
        projectStatus.textContent = formatUiTranslation(localeData.targetLocale, 'gui_conversation_export_copy_status', session.title, label);
      } catch { reportProjectOperationFailure(formatUi`「${session.title}」の会話をコピーできませんでした。`); }
    }, { busy: true, className: 'ui-button button-with-icon' }),
    action('save-' + format, 'save-as', formatUi`${label}をファイルに保存`, { ...attributes, 'data-export-action': 'save' }, async () => {
      try {
        const result = await window.ataraxia.conversation.saveToFile(projectName, session.id, format);
        projectStatus.textContent = result.status === 'saved'
          ? formatUiTranslation(localeData.targetLocale, 'gui_conversation_export_file_status', session.title, result.fileName)
          : formatUiTranslation(localeData.targetLocale, 'gui_file_save_cancelled');
      } catch { reportProjectOperationFailure(formatUi`「${session.title}」の会話をファイルに保存できませんでした。`); }
    }, { busy: true, className: 'ui-button button-with-icon' })];
  });
  const agent = { type: 'submenu', id: 'agent-profile', label: translate('作業プロフィールを選択'),
    accessible: formatUi`${session.title}の作業プロフィール`, saveLabel: translate('選択を保存'),
    async load() {
      const [catalog, selection] = await Promise.all([window.ataraxia.agentProfiles.list(),
        window.ataraxia.agentProfiles.getSessionSelection(projectName, session.id)]);
      const options = [{ value: '@inherit', label: translate('プロジェクト／利用者の既定に従う') },
        { value: '@none', label: translate('プロフィールを適用しない') },
        ...catalog.profiles.map((profile) => ({ value: profile.id, label: profile.name }))];
      const selected = Object.hasOwn(selection, 'active_agent_profile_id') ? selection.active_agent_profile_id || '@none' : '@inherit';
      return { options, value: options.some((option) => option.value === selected) ? selected : '@inherit',
        status: catalog.profiles.length ? '' : translate('カタログにプロフィールがありません。先に管理画面で追加してください。') };
    }, save: (value) => window.ataraxia.agentProfiles.setSession(projectName, session.id, value === '@none' ? '' : value),
    saved: translate('このセッションの作業プロフィール選択を保存しました。'), loadError: translate('プロフィールを読み込めませんでした。'),
    saveError: translate('選択を保存できませんでした。プロフィールの存在を確認してください。') };
  const preset = { type: 'submenu', id: 'model-parameter-preset', label: translate('モデルパラメータを選択'),
    accessible: formatUi`${session.title}のモデルパラメータプリセット`, saveLabel: translate('選択を保存'),
    async load() {
      const selection = await window.ataraxia.models.getSessionParameterPreset(projectName, session.id);
      return { value: selection.selected_id, options: selection.presets.map((item) => ({ value: item.id,
        label: formatUi`${item.name}${item.origin === 'session-snapshot' ? translate('（保存済みsnapshot）') : ''}` })) };
    }, save: (value) => window.ataraxia.models.setSessionParameterPreset(projectName, session.id, value),
    saved: translate('このセッションのモデルパラメータ選択を保存しました。'), loadError: translate('プリセットを読み込めませんでした。'),
    saveError: translate('選択を保存できませんでした。セッションの状態を確認してください。') };
  return { moreLabel: translate('その他の操作'), accessible: formatUi`${session.title}のその他の操作`,
    groupLabels: { organize: translate('整理'), conversation: translate('会話'), settings: translate('設定') }, groups: {
    identity: [action('rename', 'rename-session', translate('名前変更'), { 'data-rename-session': '' },
      (_button, trigger) => openSessionRename(projectName, session, trigger, list), { className: 'ui-button button-with-icon' }),
    classification('status', '状態', 'dialog-info', ['gui_option_not_set', 'gui_session_status_backlog', 'gui_session_status_todo',
      'gui_session_status_in_progress', 'gui_session_status_waiting', 'gui_session_status_done'], ['', 'backlog', 'todo', 'in_progress', 'waiting', 'done'],
    session.status, (value) => window.ataraxia.sessions.setStatus(projectName, session.id, value), 'セッション状態を保存しました。'),
    classification('priority', '優先度', 'dialog-warning', ['gui_option_not_set', 'gui_session_priority_urgent', 'gui_session_priority_high',
      'gui_session_priority_medium', 'gui_session_priority_low'], ['', 'urgent', 'high', 'medium', 'low'], session.priority,
    (value) => window.ataraxia.sessions.setPriority(projectName, session.id, value), 'セッション優先度を保存しました。'), ...flags],
    conversation: [action('open-directory', 'folder-open', translate('保存済みディレクトリを開く'), { 'data-session-menu-action': 'open-directory' },
      () => openRelatedDirectory({ kind: 'session', ...target })),
    action('side-chat', 'side-chat', translate('分岐した一時セッションを開く'), { 'data-session-side-chat': session.id }, async (_button, trigger) => {
      try { await openTemporarySession({ project: projectName, session: session.id }, true, trigger); }
      catch { reportProjectOperationFailure(translate('一時セッションを開けませんでした。')); }
    }), action('related', 'search', translate('関連する会話を意味検索'), { 'data-related-conversation-search': session.id },
      (button) => openRelatedConversationSearch(projectName, session, button), { accessible: formatUi`${session.title}の関連する会話を意味検索` }),
    action('summary', 'edit-last', translate('会話要約を編集'), { 'data-edit-session-summary': session.id },
      (_button, trigger) => openSessionSummary(projectName, session, trigger)),
    action('restore', 'continue-response', translate('直前の要約に戻す'), { 'data-restore-session-summary': session.id },
      (button) => restorePreviousSessionSummary(projectName, session, button)),
    action('tags', 'edit-last', translate('タグを編集'), { 'data-edit-session-tags': session.id }, (button) => openSessionTags(projectName, session, button, list)),
    { type: 'submenu', id: 'export', label: translate('会話を書き出す'), accessible: formatUi`${session.title}: ${translate('会話を書き出す')}`, actions: exportActions }],
    checkpoints: [action('snapshots', 'save-as', translate('復帰点を管理'), { 'data-manage-session-snapshots': session.id },
      (button) => openSessionSnapshotManagement(projectName, session, button))],
    prompts: [action('common-prompt', 'dialog-text', translate('共通プロンプトを編集'), { 'data-edit-common-prompt': 'session',
      'data-prompt-project': projectName, 'data-prompt-session': session.id }, (button) => openCommonPromptEditor({ scope: 'session', ...target }, button)),
    action('edit-prompts', 'edit-last', translate('プロンプト部品を編集'), { 'data-edit-prompt-components': 'session' },
      (button) => openPromptComponentEditor('session', target, button)),
    action('import-prompts', 'import', translate('プロンプトを取り込む'), { 'data-import-prompt-preset': '', 'data-session-id': session.id },
      (button) => openPromptComponentImport('session', target, button), { accessible: formatUi`${session.title}にプロンプトを取り込む` }),
    action('versions', 'side-chat', translate('共通プロンプトの履歴'), { 'data-prompt-versions': 'session', 'data-prompt-version-session-id': session.id },
      (button) => openPromptVersionManager('session', { ...target, sessionTitle: session.title }, button),
      { accessible: formatUi`${session.title}の共通プロンプト履歴を管理する` })],
    configuration: [action('goal', 'dialog-text', translate('セッション目標'), { 'data-session-goal': '' },
      (_button, trigger) => sessionGoalUi.open(projectName, session.id, trigger)),
    action('memories', 'project-prompt-button', translate('個人メモリを管理'), { 'data-manage-personal-memories': '' },
      (button, trigger) => openPersonalMemoryManagement(button, trigger), { accessible: formatUi`${session.title}から個人メモリを管理する` }),
    action('permissions', 'settings', translate('エージェント権限'), { 'data-session-agent-permissions': '' },
      (_button, trigger) => agentPermissionUi.open({ level: 'session', project: projectName, session: session.id }, trigger)),
    agent, preset, action('roleplay', 'dialog-text', translate('ロールプレイ設定'), {}, async () => {
      try { await roleplayUi.select(projectName, session.id); } catch { reportProjectOperationFailure(translate('操作を完了できませんでした。')); }
    }), action('structured-state', 'dialog-text', translate('構造化状態'), { 'data-session-structured-state': '' }, async (button) => {
      try { await structuredStateUi.session(projectName, session.id, button); }
      catch { reportProjectOperationFailure(translate('操作を完了できませんでした。')); }
    }), action('approvals', 'checkbox-checked', translate('このセッションのコマンド承認'), { 'data-session-command-approvals': '' },
      (_button, trigger) => openCommandApprovals({ ...session, projectName }, trigger)), action('rag', 'search', translate('RAG設定'), { 'data-session-rag-settings': '' }, (_button, trigger) => openRagSettingsDialog({
      ...target, focusTarget: trigger, dialogLayer, translate, reactRuntime, notify: (message) => { projectStatus.textContent = message; },
    }))],
    danger: [action('delete', 'trash', translate('セッションを削除する'), { 'data-delete-session': '' },
      (_button, trigger) => openSessionDelete(projectName, session, trigger, list))],
  } };
}


async function refreshSessionPresentation(projectName, sessionId) {
  const row = getProjectRows().find((item) => item.dataset.projectName === projectName);
  const list = row?.querySelector('.project-sessions > ul');
  if (list) {
    try {
      const sessions = await refreshSessions(projectName, list);
      const refreshedSession = sessions?.find((session) => session.id === sessionId);
      if (refreshedSession && selectedSession?.projectName === projectName && selectedSession.id === sessionId) {
        selectedSession = { ...selectedSession, title: refreshedSession.title };
        selectedSessionView.update(formatUi`${projectName} / ${refreshedSession.title}`);
      }
    } catch { /* Keep the existing session presentation if the list cannot refresh. */ }
  }
  await refreshRecentSessions();
}

async function refreshRecentSessions() {
  const refreshRevision = ++recentSessionRefreshRevision;
  try {
    const sessions = await window.ataraxia.sessions.recent();
    if (refreshRevision !== recentSessionRefreshRevision) return;
    if (!recentSessionList || !recentSessionDetails || !recentSessionStatus) return;
    renderReactElements(recentSessionList, sessions.map((entry) => {
        const projectList = getProjectRows().find((row) => row.dataset.projectName === entry.projectName)
          ?.querySelector('.project-sessions > ul') ?? document.createElement('ul');
        return createSessionRow(entry.projectName, entry.session, projectList, { recent: true });
    }));
    recentSessionDetails.hidden = sessions.length === 0;
    recentSessionStatus.textContent = '';
    applyProjectSessionFilter();
  } catch {
    if (refreshRevision !== recentSessionRefreshRevision) return;
    renderReactElements(recentSessionList, []);
    if (recentSessionDetails) recentSessionDetails.hidden = false;
    if (recentSessionStatus) setPersistentOperationFeedback(recentSessionStatus, translate('最近のセッション一覧を読み込めませんでした。'));
  }
}

function offerSessionClassificationUndo({ projectName, session, list, field, previous, expected, message }) {
  if (JSON.stringify(previous) === JSON.stringify(expected)) return;
  operationToast.offerUndo(message, async () => {
    await window.ataraxia.sessions.restoreClassification(projectName, session.id, { field, previous, expected });
    await Promise.all([refreshSessions(projectName, list), refreshRecentSessions()]);
    projectStatus.textContent = formatUiTranslation(localeData.targetLocale, 'gui_session_undo_done');
  });
}

async function saveSessionClassification({ select, previous, save, success, field, projectName, session, list }) {
  select.disabled = true;
  try {
    const saved = await save(select.value);
    offerSessionClassificationUndo({ projectName, session, list, field, previous, expected: saved[field], message: translate(success) });
    return saved;
  } catch (error) {
    select.value = previous;
    reportProjectOperationFailure(error?.code === 'SESSION_ACTIVITY_ACTIVE'
      ? translate('このセッションは実行中のため変更できません。')
      : translate('セッション状態を保存できませんでした。'));
  } finally { select.disabled = false; }
}

function openSessionTags(projectName, session, trigger, list) {
  if (sessionTagsDialog.open || pendingSessionTagEdit) return;
  pendingSessionTagEdit = { projectName, sessionId: session.id, session, previous: [...(session.tags ?? [])], trigger, list };
  sessionTagsInput.value = (session.tags ?? []).join(', ');
  sessionTagsStatus.textContent = '';
  sessionTagsDialog.showModal();
  sessionTagsCancel.focus();
  sessionTagsInput.setSelectionRange(sessionTagsInput.value.length, sessionTagsInput.value.length);
}

sessionTagsCancel.addEventListener('click', () => sessionTagsDialog.close('cancelled'));
sessionTagsSave.addEventListener('click', async () => {
  if (!pendingSessionTagEdit) return;
  sessionTagsSave.disabled = true;
  try {
    const saved = await window.ataraxia.sessions.setTags(pendingSessionTagEdit.projectName, pendingSessionTagEdit.sessionId, sessionTagsInput.value);
    const pending = pendingSessionTagEdit;
    sessionTagsDialog.close('saved');
    await refreshSessions(pending.projectName, pending.list);
    offerSessionClassificationUndo({ projectName: pending.projectName, session: pending.session, list: pending.list,
      field: 'tags', previous: pending.previous, expected: saved.tags, message: translate('セッションタグを保存しました。') });
  } catch (error) {
    sessionTagsStatus.textContent = error?.code === 'SESSION_ACTIVITY_ACTIVE'
      ? translate('このセッションは実行中のためタグを変更できません。')
      : translate('タグを保存できませんでした。タグ数、文字数、入力形式を確認してください。');
  } finally { sessionTagsSave.disabled = false; }
});
sessionTagsDialog.addEventListener('cancel', (event) => { event.preventDefault(); sessionTagsDialog.close('cancelled'); });
sessionTagsDialog.addEventListener('close', () => {
  const trigger = pendingSessionTagEdit?.trigger;
  pendingSessionTagEdit = undefined;
  if (trigger?.isConnected) trigger.focus();
});

async function refreshSessionSnapshotManagement() {
  const pending = pendingSessionSnapshotManagement;
  if (!pending) return;
  sessionSnapshotStatus.textContent = '';
  sessionSnapshotCreate.disabled = true;
  sessionSnapshotCleanup.disabled = true;
  try {
    const [checkpoints, storage] = await Promise.all([
      window.ataraxia.sessions.listCheckpoints(pending.projectName, pending.session.id),
      window.ataraxia.sessions.getSnapshotStorage(pending.projectName, pending.session.id),
    ]);
    if (pendingSessionSnapshotManagement !== pending) return;
    renderReactElements(sessionSnapshotList, [reactRuntime.createElement(reactRuntime.SnapshotRows, {
      rows: checkpoints.map((checkpoint) => ({
        id: checkpoint.checkpoint_name, name: checkpoint.checkpoint_name,
        captured: new Date(checkpoint.captured_at).toLocaleString(),
        actions: [['restore', '復元'], ['delete', '削除']].map(([operation, label]) => ({
          operation, text: translate(label), label: formatUi`${label}: ${checkpoint.checkpoint_name}`,
        })),
      })),
      emptyText: translate('このセッションに復帰点はありません。'),
      onAction: (operation, name, trigger) => {
        const checkpoint = checkpoints.find((item) => item.checkpoint_name === name);
        if (checkpoint) openSessionSnapshotConfirmation(operation, checkpoint, trigger);
      },
    })]);
    const number = (value) => Number(value).toLocaleString();
    sessionSnapshotStorage.textContent = formatUi`復帰点 ${storage.checkpoint_count} 件、Snapshot ${storage.snapshot_count} 件。合計 ${number(storage.total_blob_bytes)} bytes / ${number(storage.blob_count)} blobs、参照中 ${number(storage.referenced_blob_bytes)} bytes / ${number(storage.referenced_blob_count)} blobs、未参照 ${number(storage.orphan_blob_bytes)} bytes / ${number(storage.orphan_blob_count)} blobs。`;
    sessionSnapshotCleanup.disabled = storage.orphan_blob_count < 1;
    pending.storage = storage;
  } catch (error) {
    sessionSnapshotStatus.textContent = formatSnapshotManagementFailure(error, translate);
  } finally {
    if (pendingSessionSnapshotManagement === pending) sessionSnapshotCreate.disabled = false;
    if (pendingSessionSnapshotManagement === pending && pending.storage?.orphan_blob_count > 0) sessionSnapshotCleanup.disabled = false;
  }
}

function openSessionSnapshotManagement(projectName, session, trigger) {
  if (sessionSnapshotDialog.open || sessionSnapshotConfirmDialog.open || pendingSessionSnapshotManagement) return;
  pendingSessionSnapshotManagement = { projectName, session, trigger };
  sessionSnapshotName.value = '';
  sessionSnapshotStatus.textContent = '';
  sessionSnapshotStatus.dataset.errorCode = '';
  sessionSnapshotStatus.dataset.operationState = '';
  sessionSnapshotDialog.showModal();
  sessionSnapshotClose.focus();
  void refreshSessionSnapshotManagement();
}

function openSessionSnapshotConfirmation(operation, checkpoint, trigger) {
  if (!pendingSessionSnapshotManagement || sessionSnapshotConfirmDialog.open) return;
  const { session } = pendingSessionSnapshotManagement;
  sessionSnapshotConfirmMessage.textContent = operation === 'cleanup'
    ? formatUi`セッション「${session.title}」から、どのsnapshotも参照していない${pendingSessionSnapshotManagement.storage.orphan_blob_count}個のblob（${pendingSessionSnapshotManagement.storage.orphan_blob_bytes} bytes）を削除します。この操作は取り消せません。`
    : operation === 'restore'
      ? formatUi`セッション「${session.title}」の会話、作業状態、作業ファイルを復帰点「${checkpoint.checkpoint_name}」の保存時点へ置き換えます。`
      : formatUi`セッション「${session.title}」から復帰点「${checkpoint.checkpoint_name}」を削除します。この操作は取り消せません。ほかの復帰点が共有するデータは保持します。`;
  sessionSnapshotConfirmAction.textContent = operation === 'restore' || operation === 'delete'
    ? formatUiTranslation(localeData.targetLocale, operation === 'restore' ? 'gui_restore_this_checkpoint' : 'gui_delete_this_checkpoint')
    : translate('未参照blobを削除する');
  sessionSnapshotConfirmStatus.textContent = '';
  pendingSessionSnapshotConfirmation = { operation, checkpoint, trigger };
  sessionSnapshotConfirmDialog.showModal();
  sessionSnapshotConfirmCancel.focus();
}

sessionSnapshotCreateForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const pending = pendingSessionSnapshotManagement;
  if (!pending || !sessionSnapshotCreateForm.reportValidity()) return;
  sessionSnapshotCreate.disabled = true;
  sessionSnapshotStatus.dataset.errorCode = '';
  sessionSnapshotStatus.dataset.operationState = 'saving';
  try {
    const result = await window.ataraxia.sessions.createCheckpoint(pending.projectName, pending.session.id, sessionSnapshotName.value);
    sessionSnapshotName.value = '';
    sessionSnapshotStatus.dataset.operationState = 'saved';
    sessionSnapshotStatus.textContent = formatUi`復帰点「${result.checkpoint.checkpoint_name}」を保存しました。`;
    await refreshSessionSnapshotManagement();
  } catch (error) {
    sessionSnapshotStatus.dataset.errorCode = typeof error?.code === 'string' ? error.code : 'UNKNOWN_ERROR';
    sessionSnapshotStatus.dataset.operationState = 'failed';
    sessionSnapshotStatus.textContent = error?.code === 'SNAPSHOT_CHECKPOINT_EXISTS'
      ? translate('同じ名前の復帰点がすでにあります。')
      : error?.code === 'SESSION_BUSY' ? translate('セッション実行中は復帰点を作成できません。')
        : translate('復帰点を保存できませんでした。名前とセッション状態を確認してください。');
  } finally { sessionSnapshotCreate.disabled = false; }
});

sessionSnapshotCleanup.addEventListener('click', () => {
  const pending = pendingSessionSnapshotManagement;
  if (pending?.storage?.orphan_blob_count > 0) openSessionSnapshotConfirmation('cleanup', null, sessionSnapshotCleanup);
});
sessionSnapshotClose.addEventListener('click', () => sessionSnapshotDialog.close('cancelled'));
sessionSnapshotDialog.addEventListener('cancel', (event) => { event.preventDefault(); sessionSnapshotDialog.close('cancelled'); });
sessionSnapshotDialog.addEventListener('close', () => {
  const trigger = pendingSessionSnapshotManagement?.trigger;
  pendingSessionSnapshotManagement = undefined;
  renderReactElements(sessionSnapshotList, []);
  if (trigger?.isConnected && !trigger.disabled) trigger.focus();
});
sessionSnapshotConfirmCancel.addEventListener('click', () => sessionSnapshotConfirmDialog.close('cancelled'));
sessionSnapshotConfirmDialog.addEventListener('cancel', (event) => { event.preventDefault(); sessionSnapshotConfirmDialog.close('cancelled'); });
sessionSnapshotConfirmDialog.addEventListener('close', () => {
  const trigger = pendingSessionSnapshotConfirmation?.trigger;
  pendingSessionSnapshotConfirmation = undefined;
  if (trigger?.isConnected && !trigger.disabled) trigger.focus();
});
sessionSnapshotConfirmAction.addEventListener('click', async () => {
  const pending = pendingSessionSnapshotConfirmation;
  const target = pendingSessionSnapshotManagement;
  if (!pending || !target) return;
  sessionSnapshotConfirmAction.disabled = true;
  try {
    if (pending.operation === 'restore') {
      await window.ataraxia.sessions.restoreCheckpoint(target.projectName, target.session.id, pending.checkpoint.checkpoint_name);
      const active = selectedSession?.id === target.session.id && selectedSession?.projectName === target.projectName;
      sessionSnapshotConfirmDialog.close('restored');
      sessionSnapshotDialog.close('restored');
      if (active) await selectSession(target.projectName, target.session);
      else await Promise.all([refreshSessions(target.projectName, target.list), refreshRecentSessions()]);
      projectStatus.textContent = formatUiTranslation(localeData.targetLocale, 'gui_checkpoint_restored', pending.checkpoint.checkpoint_name);
    } else if (pending.operation === 'delete') {
      const result = await window.ataraxia.sessions.deleteCheckpoint(target.projectName, target.session.id, pending.checkpoint.checkpoint_name);
      sessionSnapshotConfirmDialog.close('deleted');
      await refreshSessionSnapshotManagement();
      sessionSnapshotStatus.textContent = formatUi`復帰点「${result.checkpoint_name}」を削除しました。関連する未参照blobを${result.removed_blob_count}個回収しました。`;
    } else {
      const storage = target.storage;
      const result = await window.ataraxia.sessions.cleanupSnapshotOrphans(target.projectName, target.session.id,
        storage.orphan_blob_count, storage.orphan_blob_bytes);
      sessionSnapshotConfirmDialog.close('cleaned');
      await refreshSessionSnapshotManagement();
      sessionSnapshotStatus.textContent = formatUi`未参照データを${result.removed_blob_count}個（${result.removed_bytes} bytes）削除しました。`;
    }
  } catch (error) {
    sessionSnapshotConfirmStatus.textContent = error?.code === 'SESSION_BUSY'
      ? translate('セッション実行中のため処理できません。')
      : error?.code === 'SNAPSHOT_CLEANUP_STALE'
        ? translate('確認後に保存容量が変わりました。内容を再読込してください。')
        : translate('復帰点の操作に失敗しました。会話とsnapshotの整合性を確認してください。');
  } finally { sessionSnapshotConfirmAction.disabled = false; }
});

function chooseProjectPromptImportSource(trigger) {
  const dialog = createUiDialog(document);
  const title = document.createElement('h2');
  title.id = 'project-prompt-import-source-' + window.crypto.randomUUID();
  title.textContent = translate('プロンプトの取込元を選択');
  dialog.setAttribute('aria-labelledby', title.id);
  dialog.append(title);
  const actions = document.createElement('div');
  actions.className = 'dialog-actions';
  dialog.append(actions);
  return new Promise((resolve) => {
    let source = null;
    for (const [value, label] of [['file', 'プロンプトファイル'], ['msty', 'Msty Prompt Library'], [null, 'キャンセル']]) {
      const button = createUiButton(document, translate(label));
      button.dataset.promptImportSource = value ?? 'cancel';
      button.addEventListener('click', () => { source = value; dialog.close(); });
      actions.append(button);
    }
    dialog.addEventListener('close', () => {
      dialog.remove();
      if (trigger.isConnected) trigger.focus();
      resolve(source);
    }, { once: true });
    document.querySelector('#dialog-layer').append(dialog);
    dialog.showModal();
  });
}

async function openPromptComponentImport(scope, target, trigger) {
  trigger.disabled = true;
  try {
    const preview = await window.ataraxia.promptComponents.previewImport(scope, target);
    if (preview === null) return;
    if (preview.status === 'empty') {
      projectStatus.textContent = translate('このファイルに取り込み可能なプロンプトはありません。');
      return;
    }
    await reviewPromptComponents(scope, target, trigger, preview, false);
  } catch {
    reportProjectOperationFailure(translate('プロンプトを取り込めませんでした。JSON形式、内容、ファイルサイズを確認してください。'));
  } finally {
    trigger.disabled = false;
  }
}

async function openPromptComponentEditor(scope, target, trigger, draft, duplicateId) {
  trigger.disabled = true;
  try {
    const catalog = await window.ataraxia.promptComponents.prepareEdit({ scope, target });
    const components = duplicateId ? duplicateLibraryEntry(catalog.components, duplicateId) : draft;
    await reviewPromptComponents(scope, target, trigger, Array.isArray(components) ? { ...catalog, components } : catalog, true);
  } catch {
    reportProjectOperationFailure(translate('プロンプト部品を読み込めませんでした。'));
  } finally {
    trigger.disabled = false;
    if (trigger.isConnected) trigger.focus();
  }
}

async function reviewPromptComponents(scope, target, trigger, preview, editing) {
    document.querySelector('#prompt-component-import-title').textContent = translate(editing ? 'プロンプト部品を編集' : 'SillyTavern Prompt Managerを取り込む');
    promptComponentImportJson.value = JSON.stringify(preview.components, null, 2);
    promptComponentEditor.load();
    const ignored = preview.ignored_entries?.length ?? 0;
    promptComponentImportSummary.textContent = editing ? formatUi`プロンプト部品 ${preview.components.length} 件。JSONを編集して保存できます。`
      : formatUi`取り込み候補 ${preview.imported_count} 件、保存後合計 ${preview.component_count} 件、未対応または無効な項目 ${ignored} 件。`;
    promptComponentImportStatus.textContent = ignored > 0
      ? formatUi`未対応・無効項目: ${preview.ignored_entries.map((entry) => typeof entry === 'string' ? entry : entry.name || entry.reason || '項目').join('、')}` : '';
    promptComponentImportDialog.showModal();
    promptComponentEditor.focus();

    await new Promise((resolve) => {
      let saving = false;
      const finish = () => {
        promptComponentImportForm.removeEventListener('submit', submit);
        promptComponentImportCancel.removeEventListener('click', cancel);
        promptComponentImportDialog.removeEventListener('cancel', cancelEvent);
        promptComponentImportDialog.removeEventListener('close', restoreFocus);
        trigger.focus();
        resolve();
      };
      const restoreFocus = () => trigger.focus();
      const cancel = () => {
        if (saving) return;
        if (promptComponentImportDialog.open) promptComponentImportDialog.close('cancelled');
        projectStatus.textContent = editing ? translate('プロンプト部品の変更をキャンセルしました。設定は変更されていません。')
          : formatUiTranslation(localeData.targetLocale, 'gui_prompt_import_cancelled');
        finish();
      };
      const cancelEvent = (event) => { event.preventDefault(); cancel(); };
      const submit = async (event) => {
        event.preventDefault();
        if (saving) return;
        saving = true;
        promptComponentImportSave.disabled = true;
        promptComponentImportCancel.disabled = true;
        try {
          const components = promptComponentEditor.read();
          const saved = await window.ataraxia.promptComponents.saveImport({
            scope, target, catalogFingerprint: preview.catalog_fingerprint, components,
          });
          projectStatus.textContent = formatUiTranslation(localeData.targetLocale, 'gui_prompt_component_import_saved', saved.component_count);
          promptComponentImportDialog.close('saved');
          finish();
        } catch (error) {
          promptComponentImportStatus.textContent = error?.code === 'PROMPT_COMPONENTS_STALE'
            ? (editing ? translate('確認中に保存先が変更されました。画面を開き直してください。')
              : translate('確認中に保存先が変更されました。もう一度ファイルを選択してください。'))
            : translate('JSONまたはプロンプト内容を確認してください。設定は保存されていません。');
        } finally {
          saving = false;
          promptComponentImportSave.disabled = false;
          promptComponentImportCancel.disabled = false;
        }
      };
      promptComponentImportForm.addEventListener('submit', submit);
      promptComponentImportCancel.addEventListener('click', cancel);
      promptComponentImportDialog.addEventListener('cancel', cancelEvent);
      promptComponentImportDialog.addEventListener('close', restoreFocus, { once: true });
    });
}

async function openMstyPromptImport(projectName, trigger) {
  trigger.disabled = true;
  try {
    const preview = await window.ataraxia.mstyPrompts.previewImport(projectName);
    if (!preview || preview.status === 'cancelled') return;
    if (preview.status === 'empty') {
      projectStatus.textContent = formatUi`取り込み可能な項目はありません。無視したファイル: ${preview.ignored_files?.length ?? 0}件`;
      return;
    }
    mstyImportJson.value = JSON.stringify(preview.catalog, null, 2);
    const count = Object.values(preview.imported).reduce((sum, items) => sum + items.length, 0);
    mstyImportSummary.textContent = formatUi`追加候補 ${count} 件、未対応または重複ファイル ${preview.ignored_files.length} 件。`;
    mstyImportStatus.textContent = preview.ignored_files.join('、');
    mstyImportDialog.showModal();
    mstyImportJson.focus();
    await new Promise((resolve) => {
      const finish = () => {
        mstyImportForm.removeEventListener('submit', submit);
        mstyImportCancel.removeEventListener('click', cancel);
        mstyImportDialog.removeEventListener('cancel', cancelEvent);
        trigger.focus(); resolve();
      };
      const cancel = () => {
        if (mstyImportDialog.open) mstyImportDialog.close('cancelled');
        projectStatus.textContent = formatUiTranslation(localeData.targetLocale, 'gui_msty_import_cancelled'); finish();
      };
      const cancelEvent = (event) => { event.preventDefault(); cancel(); };
      const submit = async (event) => {
        event.preventDefault(); mstyImportSave.disabled = true;
        try {
          const catalog = JSON.parse(mstyImportJson.value);
          const saved = await window.ataraxia.mstyPrompts.saveImport({ projectName, fingerprint: preview.fingerprint, catalog });
          quickRequestCatalogs.set(projectName, saved.quick_requests);
          projectStatus.textContent = formatUiTranslation(localeData.targetLocale, 'gui_msty_import_saved',
            saved.prompt_component_count, saved.quick_request_count, saved.response_refinement_count);
          mstyImportDialog.close('saved'); finish();
        } catch (error) {
          mstyImportStatus.textContent = error?.code === 'MSTY_PROMPT_CATALOG_STALE'
            ? translate('確認中にプロジェクト設定が変更されました。取込をやり直してください。')
            : translate('JSONまたはプロンプト内容を確認してください。設定は保存されていません。');
        } finally { mstyImportSave.disabled = false; }
      };
      mstyImportForm.addEventListener('submit', submit);
      mstyImportCancel.addEventListener('click', cancel);
      mstyImportDialog.addEventListener('cancel', cancelEvent);
    });
  } catch {
    reportProjectOperationFailure(translate('Msty Prompt Libraryを読み込めませんでした。ディレクトリ構成、UTF-8、サイズ上限を確認してください。'));
  } finally { trigger.disabled = false; }
}

async function openKnowledgeNoteCatalog(projectName, trigger, importing, draft, duplicateId) {
  trigger.disabled = true;
  try {
    const preview = importing ? await window.ataraxia.knowledgeNotes.previewImport(projectName)
      : await window.ataraxia.knowledgeNotes.prepareEdit(projectName);
    if (!preview || preview.status === 'cancelled') return;
    if (duplicateId) draft = duplicateLibraryEntry(preview.catalog.notes, duplicateId);
    if (Array.isArray(draft)) preview.catalog = { ...preview.catalog, notes: draft };
    knowledgeNoteImportJson.value = JSON.stringify(preview.catalog, null, 2);
    const ignoredKnowledgeEntries = preview.ignored_entries ?? [];
    knowledgeNoteImportSummary.textContent = importing
      ? formatUi`${preview.source_format}からの候補 ${preview.imported_notes.length} 件、対象外 ${ignoredKnowledgeEntries.length} 件。保存前に内容を確認・編集してください。`
      : formatUi`登録済み知識メモ ${preview.catalog.notes.length} 件。`;
    const knowledgeImportDetails = [...ignoredKnowledgeEntries];
    if (preview.source_pages?.length) knowledgeImportDetails.push(formatUi`PDFページ: ${preview.source_pages.join('、')}`);
    knowledgeNoteImportStatus.textContent = knowledgeImportDetails.join('、');
    knowledgeNoteImportDialog.showModal();
    knowledgeNoteImportJson.focus();
    await new Promise((resolve) => {
      let saving = false;
      const finish = () => {
        knowledgeNoteImportForm.removeEventListener('submit', submit);
        knowledgeNoteImportCancel.removeEventListener('click', cancel);
        knowledgeNoteImportDialog.removeEventListener('cancel', cancelEvent);
        trigger.disabled = false; trigger.focus(); resolve();
      };
      const cancel = () => {
        if (saving) return;
        if (knowledgeNoteImportDialog.open) knowledgeNoteImportDialog.close('cancelled');
        projectStatus.textContent = translate('知識メモの編集をキャンセルしました。保存データは変更されていません。'); finish();
      };
      const cancelEvent = (event) => { event.preventDefault(); cancel(); };
      const submit = async (event) => {
        event.preventDefault();
        if (saving) return;
        saving = true;
        knowledgeNoteImportSave.disabled = true;
        knowledgeNoteImportCancel.disabled = true;
        try {
          const catalog = JSON.parse(knowledgeNoteImportJson.value);
          const saved = await window.ataraxia.knowledgeNotes.saveImport({ projectName, fingerprint: preview.fingerprint, catalog });
          projectStatus.textContent = importing
            ? formatUi`知識メモを保存しました（${saved.added_count}件追加）。`
            : formatUi`知識メモカタログを保存しました（${saved.catalog.notes.length}件）。`;
          knowledgeNoteImportDialog.close('saved'); finish();
        } catch (error) {
          knowledgeNoteImportStatus.textContent = error?.code === 'KNOWLEDGE_CATALOG_STALE'
            ? translate('確認中にプロジェクト設定が変更されました。読み直してください。')
            : translate('JSONまたは知識メモの内容を確認してください。データは保存されていません。');
        } finally {
          saving = false;
          knowledgeNoteImportSave.disabled = false;
          knowledgeNoteImportCancel.disabled = false;
        }
      };
      knowledgeNoteImportForm.addEventListener('submit', submit);
      knowledgeNoteImportCancel.addEventListener('click', cancel);
      knowledgeNoteImportDialog.addEventListener('cancel', cancelEvent);
    });
  } catch {
    projectStatus.textContent = importing
      ? translate('知識メモを取り込めませんでした。UTF-8、形式、サイズ上限を確認してください。')
      : translate('知識メモを読み込めませんでした。プロジェクト設定を確認してください。');
  } finally { trigger.disabled = false; }
}

async function openPersonalMemoryManagement(trigger, returnFocus = trigger, draft, duplicateId) {
  personalMemoryManageFocusTarget = returnFocus;
  trigger.disabled = true;
  try {
    const preview = await window.ataraxia.personalMemories.preview();
    if (duplicateId) draft = duplicateLibraryEntry(preview.catalog.entries, duplicateId);
    personalMemoryCatalogJson.value = JSON.stringify(Array.isArray(draft) ? { ...preview.catalog, entries: draft } : preview.catalog, null, 2);
    personalMemoryManageStatus.textContent = '';
    personalMemoryManageDialog.showModal();
    personalMemoryCatalogJson.focus();
    await new Promise((resolve) => {
      let saving = false;
      const finish = () => {
        personalMemoryManageForm.removeEventListener('submit', submit);
        personalMemoryManageCancel.removeEventListener('click', cancel);
        personalMemoryManageDialog.removeEventListener('cancel', cancelEvent);
        trigger.disabled = false;
        if (returnFocus.isConnected && !returnFocus.disabled) returnFocus.focus();
        resolve();
      };
      const cancel = () => {
        if (saving) return;
        if (personalMemoryManageDialog.open) personalMemoryManageDialog.close('cancelled');
        projectStatus.textContent = translate('個人メモリの管理をキャンセルしました。保存データは変更されていません。'); finish();
      };
      const cancelEvent = (event) => { event.preventDefault(); cancel(); };
      const submit = async (event) => {
        event.preventDefault();
        if (saving) return;
        saving = true;
        personalMemoryManageSave.disabled = true;
        personalMemoryManageCancel.disabled = true;
        try {
          const saved = await window.ataraxia.personalMemories.save({ fingerprint: preview.fingerprint, json: personalMemoryCatalogJson.value });
          projectStatus.textContent = formatUi`個人メモリを${saved.catalog.entries.length}件保存しました。`;
          personalMemoryManageDialog.close('saved'); finish();
        } catch (error) {
          personalMemoryManageStatus.textContent = error?.code === 'PERSONAL_MEMORY_STALE'
            ? translate('確認中にカタログが変更されました。閉じてからもう一度開いてください。')
            : translate('JSON、項目、文字数を確認してください。保存データは変更されていません。');
        } finally {
          saving = false;
          personalMemoryManageSave.disabled = false;
          personalMemoryManageCancel.disabled = false;
        }
      };
      personalMemoryManageForm.addEventListener('submit', submit);
      personalMemoryManageCancel.addEventListener('click', cancel);
      personalMemoryManageDialog.addEventListener('cancel', cancelEvent);
    });
  } catch { reportProjectOperationFailure(translate('個人メモリを読み込めませんでした。保存ファイルを確認してください。')); }
  finally { trigger.disabled = false; }
}

async function openAgentProfileManagement(draft, duplicateId) {
  let restoreFocus = false;
  agentProfileManageOpen.disabled = true;
  try {
    const preview = await window.ataraxia.agentProfiles.preview();
    if (duplicateId) draft = duplicateLibraryEntry(preview.catalog.profiles, duplicateId);
    agentProfileCatalogJson.value = JSON.stringify(Array.isArray(draft) ? { ...preview.catalog, profiles: draft } : preview.catalog, null, 2);
    agentProfileCatalogEditor.load();
    agentProfileManageStatus.textContent = '';
    agentProfileManageDialog.showModal();
    agentProfileCatalogEditor.focus();
    await new Promise((resolve) => {
      const finish = () => {
        agentProfileManageForm.removeEventListener('submit', submit);
        agentProfileManageCancel.removeEventListener('click', cancel);
        agentProfileManageDialog.removeEventListener('cancel', cancelEvent);
        restoreFocus = true; resolve();
      };
      const cancel = () => {
        if (agentProfileManageDialog.open) agentProfileManageDialog.close('cancelled');
        projectStatus.textContent = translate('作業プロフィールの管理をキャンセルしました。カタログは変更されていません。'); finish();
      };
      const cancelEvent = (event) => { event.preventDefault(); cancel(); };
      const submit = async (event) => {
        event.preventDefault(); agentProfileManageSave.disabled = true;
        try {
          agentProfileCatalogEditor.read();
          const saved = await window.ataraxia.agentProfiles.save({ fingerprint: preview.fingerprint, json: agentProfileCatalogJson.value });
          projectStatus.textContent = formatUi`作業プロフィールを${saved.profiles.length}件保存しました。`;
          agentProfileManageDialog.close('saved'); finish(); await refreshProjects();
        } catch (error) {
          agentProfileManageStatus.textContent = error?.code === 'AGENT_PROFILE_STALE'
            ? translate('確認中にカタログが変更されました。閉じてからもう一度開いてください。')
            : translate('JSON、プロフィールID、各項目の文字数を確認してください。カタログは変更されていません。');
        } finally { agentProfileManageSave.disabled = false; }
      };
      agentProfileManageForm.addEventListener('submit', submit);
      agentProfileManageCancel.addEventListener('click', cancel);
      agentProfileManageDialog.addEventListener('cancel', cancelEvent);
    });
  } catch { reportProjectOperationFailure(translate('作業プロフィールを読み込めませんでした。保存ファイルを確認してください。')); }
  finally {
    agentProfileManageOpen.disabled = false;
    if (restoreFocus) agentProfileManageOpen.focus();
  }
}

agentProfileManageOpen.addEventListener('click', openAgentProfileManagement);

async function openAgentProfileImport(kind, trigger) {
  let restoreFocus = false;
  let focusRevision;
  trigger.disabled = true;
  try {
    const preview = kind === 'sillytavern'
      ? await window.ataraxia.agentProfiles.previewSillyTavernImport()
      : await window.ataraxia.agentProfiles.previewOpenWebUiSkillsImport();
    if (!preview) return;
    agentProfileImportJson.value = JSON.stringify(preview.profiles, null, 2);
    agentProfileImportEditor.load();
    const excluded = [...(preview.ignored_fields ?? []).map((name) => `field: ${name}`), ...(preview.ignored_files ?? []).map((name) => `file: ${name}`)];
    if (preview.character_book) excluded.push('Character Book（Lorebook）は取り込みません');
    agentProfileImportSummary.textContent = formatUi`${preview.source_format}（${preview.profiles.length}件）。除外: ${excluded.length ? excluded.join('、') : translate('なし')}`;
    agentProfileImportStatus.textContent = '';
    agentProfileImportFocusTarget = trigger;
    focusRevision = ++agentProfileImportFocusRevision;
    agentProfileImportDialog.showModal();
    agentProfileImportEditor.focus();
    await new Promise((resolve) => {
      const finish = () => {
        agentProfileImportForm.removeEventListener('submit', submit);
        agentProfileImportCancel.removeEventListener('click', cancel);
        agentProfileImportDialog.removeEventListener('cancel', cancelEvent);
        restoreFocus = true; resolve();
      };
      const cancel = () => {
        if (agentProfileImportDialog.open) agentProfileImportDialog.close('cancelled');
        projectStatus.textContent = translate('プロフィール取込をキャンセルしました。カタログは変更されていません。'); finish();
      };
      const cancelEvent = (event) => { event.preventDefault(); cancel(); };
      const submit = async (event) => {
        event.preventDefault(); agentProfileImportSave.disabled = true;
        try {
          const saved = await window.ataraxia.agentProfiles.saveImport({ fingerprint: preview.fingerprint,
            candidateProfiles: preview.profiles, reviewedProfiles: agentProfileImportEditor.read() });
          if (saved.status === 'rejected') throw Object.assign(new Error('Profile import review was rejected.'), { code: saved.code });
          const savedStatus = saved.status === 'empty' ? translate('保存するプロフィールがありません。')
            : formatUi`作業プロフィールを${saved.imported_count}件取り込みました。セッションで選択するまで適用されません。`;
          agentProfileImportDialog.close('saved'); finish(); await refreshProjects(); projectStatus.textContent = savedStatus;
        } catch (error) {
          agentProfileImportStatus.textContent = error?.code === 'AGENT_PROFILE_IMPORT_STALE'
            ? translate('確認中にカタログが変更されました。取込をやり直してください。')
            : error?.code === 'AGENT_PROFILE_EXISTS'
              ? translate('同じIDのプロフィールがあります。重複項目を除いてください。カタログは変更されていません。')
              : translate('JSON、プロフィール内容、ID、文字数を確認してください。カタログは変更されていません。');
        } finally { agentProfileImportSave.disabled = false; }
      };
      agentProfileImportForm.addEventListener('submit', submit);
      agentProfileImportCancel.addEventListener('click', cancel);
      agentProfileImportDialog.addEventListener('cancel', cancelEvent);
    });
  } catch { projectStatus.textContent = kind === 'sillytavern'
    ? translate('SillyTavernカードを読み込めませんでした。JSON/PNG、UTF-8、サイズとカード形式を確認してください。')
    : translate('Open WebUI Skillsを読み込めませんでした。JSON、root SKILL.md、サイズ上限を確認してください。'); }
  finally {
    trigger.disabled = false;
    if (restoreFocus) trigger.focus();
    if (focusRevision !== undefined) setTimeout(() => {
      if (agentProfileImportFocusRevision === focusRevision) agentProfileImportFocusTarget = undefined;
    }, DIALOG_FOCUS_RELEASE_DELAY_MS);
  }
}

agentProfileImportSillyTavernButton.addEventListener('click', () => openAgentProfileImport('sillytavern', agentProfileImportSillyTavernButton));
agentProfileImportOpenWebUiButton.addEventListener('click', () => openAgentProfileImport('openwebui', agentProfileImportOpenWebUiButton));

async function searchPersonalMemoryCandidates() {
  const target = personalMemoryInsertTarget;
  const isCurrent = () => target === personalMemoryInsertTarget
    && matchesPersonalMemoryTarget(target, selectedSession, sessionSelectionRevision, personalMemoryInsertDialog.open);
  if (!isCurrent()) return;
  const revision = ++personalMemorySearchRevision;
  personalMemoryInsertConfirm.disabled = true;
  try {
    const result = await window.ataraxia.personalMemories.search({ query: personalMemorySearchQuery.value,
      path: personalMemorySearchPath.value, type: personalMemorySearchType.value });
    if (revision !== personalMemorySearchRevision || !isCurrent()) return;
    reactOptions.update(personalMemoryResultSelect, result.entries.map((entry) => ({ value: entry.id,
      label: formatUi`${entry.type}${entry.path ? ` / ${entry.path}` : ''}：${entry.text.slice(0, 120)}` })));
    personalMemoryInsertStatus.textContent = result.status === 'empty' ? translate('一致する個人メモリがありません。') : formatUi`${result.entries.length}件見つかりました。`;
    personalMemoryInsertConfirm.disabled = result.status !== 'ready';
    if (result.entries.length === 1) personalMemoryResultSelect.selectedIndex = 0;
  } catch {
    if (revision !== personalMemorySearchRevision || !isCurrent()) return;
    reactOptions.update(personalMemoryResultSelect, []);
    personalMemoryInsertStatus.textContent = translate('検索条件を確認してください。');
  }
}

personalMemoryInsertButton.addEventListener('click', async () => {
  if (!selectedSession) return;
  personalMemoryInsertTarget = { projectName: selectedSession.projectName, sessionId: selectedSession.id, selectionRevision: sessionSelectionRevision };
  personalMemorySearchQuery.value = '';
  personalMemorySearchPath.value = '';
  personalMemorySearchType.value = '';
  personalMemoryInsertDialog.showModal();
  await searchPersonalMemoryCandidates();
  if (matchesPersonalMemoryTarget(personalMemoryInsertTarget, selectedSession, sessionSelectionRevision, personalMemoryInsertDialog.open)) personalMemorySearchQuery.focus();
});
for (const input of [personalMemorySearchQuery, personalMemorySearchPath, personalMemorySearchType]) {
  input.addEventListener('input', () => {
    personalMemorySearchRevision += 1;
    personalMemoryInsertConfirm.disabled = true;
    reactOptions.update(personalMemoryResultSelect, []);
    personalMemoryInsertStatus.textContent = '';
  });
}

personalMemoryResultSelect.addEventListener('change', () => {
  personalMemorySearchRevision += 1;
  personalMemoryInsertConfirm.disabled = !personalMemoryResultSelect.value;
});

personalMemoryInsertForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  await searchPersonalMemoryCandidates();
});
personalMemoryInsertCancel.addEventListener('click', () => {
  personalMemorySearchRevision += 1;
  if (personalMemoryInsertDialog.open) personalMemoryInsertDialog.close('cancelled');
  conversationRequest.focus();
});
personalMemoryInsertDialog.addEventListener('cancel', (event) => {
  event.preventDefault(); personalMemorySearchRevision += 1; personalMemoryInsertDialog.close('cancelled'); conversationRequest.focus();
});
personalMemoryInsertConfirm.addEventListener('click', async () => {
  const chosenId = personalMemoryResultSelect.value;
  const target = personalMemoryInsertTarget;
  const revision = personalMemorySearchRevision;
  const isCurrent = () => target === personalMemoryInsertTarget && revision === personalMemorySearchRevision
    && personalMemoryResultSelect.value === chosenId
    && matchesPersonalMemoryTarget(target, selectedSession, sessionSelectionRevision, personalMemoryInsertDialog.open);
  if (!chosenId || !isCurrent() || personalMemoryInsertConfirm.disabled) return;
  personalMemoryInsertConfirm.disabled = true;
  try {
    const item = await window.ataraxia.personalMemories.formatInsertion(chosenId);
    if (!isCurrent()) return;
    if (!item) { personalMemoryInsertStatus.textContent = translate('選択したメモリは削除されています。もう一度検索してください。'); return; }
    const start = conversationRequest.selectionStart ?? conversationRequest.value.length;
    const end = conversationRequest.selectionEnd ?? start;
    const prefix = start > 0 && !conversationRequest.value.slice(0, start).endsWith('\n') ? '\n\n' : '';
    const insertion = `${prefix}${item.text}`;
    if (conversationRequest.value.length - (end - start) + insertion.length > 32_768) {
      personalMemoryInsertStatus.textContent = translate('挿入後の依頼が文字数上限を超えるため挿入できません。'); return;
    }
    const previousDraft = conversationRequest.value;
    conversationRequest.setRangeText(insertion, start, end, 'end');
    recordDraftInputSource('memory', previousDraft, start, insertion);
    personalMemoryInsertDialog.close('inserted');
    conversationRequest.focus();
    projectStatus.textContent = formatUi`${item.type}${item.path ? ` / ${item.path}` : ''}の出典ラベル付き個人メモリを依頼の下書きへ挿入しました。送信はしていません。`;
  } catch {
    if (isCurrent()) setPersistentOperationFeedback(personalMemoryInsertStatus, translate('個人メモリを挿入できませんでした。下書きは変更されていません。'));
  } finally {
    if (isCurrent()) personalMemoryInsertConfirm.disabled = personalMemoryResultSelect.options.length === 0;
  }
});

async function renderProjects(names, refreshRevision) {
  const panel = document.querySelector('#project-panel');
  const view = captureProjectListView(panel, projectList);
  let interacted = false;
  const onInteraction = () => { interacted = true; };
  const interactionEvents = ['wheel', 'pointerdown', 'keydown', 'input'];
  for (const event of interactionEvents) panel.addEventListener(event, onInteraction, { passive: true });
  const detach = () => { for (const event of interactionEvents) panel.removeEventListener(event, onInteraction); };
  try {
  disposeReactLists((list) => isProjectRefreshRoot(list, projectList, dialogLayer));
  for (const dialog of dialogLayer.querySelectorAll('.project-rename-dialog, .archived-session-dialog, .quick-request-manager, .project-agent-profile-dialog')) {
    if (!dialog.open) dialog.remove();
    else if (!retiredProjectDialogs.has(dialog)) {
      retiredProjectDialogs.add(dialog);
      dialog.addEventListener('close', () => {
        queueMicrotask(() => {
          retiredProjectDialogs.delete(dialog);
          if (dialog.open) return;
          disposeReactLists((list) => dialog.contains(list));
          dialog.remove();
        });
      }, { once: true });
    }
  }
  renderReactElements(projectList, names.map((name) => reactRuntime.createElement('li', {
    key: refreshRevision + ':' + name, 'data-list-key': name,
  })));
  const sessionsReady = [...projectList.children].map(item => populateProjectRow(item.dataset.listKey, item, refreshRevision,
    view.expanded.get(item.dataset.listKey) ?? true));
  if (refreshRevision !== projectListRefreshRevision) { detach(); return; }
  applyProjectSessionFilter();
  void Promise.all(sessionsReady).then(async () => {
    if (refreshRevision !== projectListRefreshRevision) return;
    await applyProjectSessionFilter();
    if (!interacted && refreshRevision === projectListRefreshRevision) restoreProjectListPosition(panel, projectList, view);
  }).catch(() => {}).finally(detach);
  await refreshRecentSessions();
  } catch (error) { detach(); throw error; }
}

function populateProjectRow(name, item, refreshRevision, initiallyExpanded = true) {
    item.classList.add('session-group-spacing');
    item.dataset.projectName = name;
    item.dataset.projectRow = '';
    const projectRow = document.createElement('div');
    projectRow.className = 'project-row project-panel-list-row';
    renderReactElements(projectRow, [reactRuntime.createElement(reactRuntime.ProjectRowHeader, {
      name, moreLabel: translate('プロジェクトの操作'), createLabel: translate('新しいセッション'),
      createAccessible: formatUi`${name}に新しいセッションを作成`,
      accessible: formatUi`${name}のプロジェクト操作`,
    })]);
    const projectActionsMenu = projectRow.querySelector('.project-context-menu');
    const projectGroups = reactRuntime.projectMenuGroups(translate, name);
    renderReactElements(projectActionsMenu, [reactRuntime.createElement(reactRuntime.ProjectMenuItems, { groups: projectGroups,
      labels: { prompts: translate('プロンプト'), knowledge: translate('知識メモ'), settings: translate('プロジェクト設定') } })]);
    const projectMenuAction = (id) => projectActionsMenu.querySelector(`[data-project-menu-action="${id}"]`);
    const projectAccordion = projectRow.querySelector('[data-project-accordion]');
    const renameButton = projectMenuAction('rename');
    projectMenuAction('open-directory').addEventListener('click', () => { void openRelatedDirectory({ kind: 'project', projectName: name }); });
    const renameDialog = createUiDialog(document);
    dialogLayer.append(renameDialog);
    renameDialog.classList.add('project-rename-dialog');
    renameDialog.id = `project-rename-dialog-${name}-${window.crypto.randomUUID()}`;
    renameButton.dataset.renameDialogId = renameDialog.id;
    const renameTitleId = 'project-rename-title-' + name;
    const renameErrorId = 'project-rename-error-' + name;
    renameDialog.setAttribute('aria-labelledby', renameTitleId);
    renameDialog.setAttribute('aria-describedby', renameErrorId);
    renderReactElements(renameDialog, [reactRuntime.createElement(reactRuntime.ProjectRenameFields, {
      titleId: renameTitleId, errorId: renameErrorId, title: translate('プロジェクト名を変更'),
      label: formatUi`${name}の新しい名前`, submit: translate('変更する'), cancel: translate('キャンセル'),
    })]);
    const renameError = renameDialog.querySelector('[role=alert]');
    const renameForm = renameDialog.querySelector('form');
    const renameInput = renameDialog.querySelector('[data-rename-input]');
    const renameSubmit = renameForm.querySelector('[type=submit]');
    const renameCancel = renameForm.querySelector('[type=button]');
    renameButton.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      renameInput.value = name;
      renameError.textContent = '';
      closeProjectContextMenu(projectActionsMenu);
      window.setTimeout(() => {
        if (!renameDialog.isConnected || renameDialog.open) return;
        renameDialog.showModal();
        renameInput.focus();
        renameInput.select();
      }, 0);
    });
    const projectActionsTrigger = projectRow.querySelector('[data-project-actions-trigger]');
    projectActionsTrigger.addEventListener('click', () => {
      projectActionsMenu.style.position = '';
      projectActionsMenu.style.left = '';
      projectActionsMenu.style.top = '';
      projectActionsMenu.style.removeProperty('position-area');
      projectActionsMenu.style.removeProperty('margin');
    });
    const positionProjectActions = () => {
      const anchor = projectActionsTrigger.getBoundingClientRect();
      projectActionsMenu.style.position = 'fixed';
      projectActionsMenu.style.setProperty('position-area', 'none');
      projectActionsMenu.style.margin = '0';
      const position = resolveAnchoredContextMenuPosition(anchor, projectActionsMenu.getBoundingClientRect(),
        { width: innerWidth, height: innerHeight });
      projectActionsMenu.style.left = `${Math.round(position.left)}px`;
      projectActionsMenu.style.top = `${Math.round(position.top)}px`;
    };
    projectActionsMenu.addEventListener('toggle', (event) => {
      projectActionsTrigger.setAttribute('aria-expanded', String(event.newState === 'open'));
      if (event.newState === 'open' && !projectActionsMenu.style.position) {
        positionProjectActions();
        window.addEventListener('resize', positionProjectActions);
        window.addEventListener('scroll', positionProjectActions, true);
      } else if (event.newState === 'closed') {
        window.removeEventListener('resize', positionProjectActions);
        window.removeEventListener('scroll', positionProjectActions, true);
      }
    });
    const deleteProjectButton = projectMenuAction('delete');
    deleteProjectButton.addEventListener('click', () => openProjectDeleteConfirmation(name, projectActionsTrigger));
    const archivedSessionsButton = projectMenuAction('archived');
    const archivedSessionsDialog = createUiDialog(document);
    dialogLayer.append(archivedSessionsDialog);
    archivedSessionsDialog.classList.add('archived-session-dialog');
    archivedSessionsDialog.id = `archived-sessions-dialog-${name}`;
    const archivedTitleId = 'archived-sessions-title-' + name;
    archivedSessionsDialog.setAttribute('aria-labelledby', archivedTitleId);
    renderReactElements(archivedSessionsDialog, [reactRuntime.createElement(reactRuntime.ProjectArchiveFields, {
      titleId: archivedTitleId, title: translate('アーカイブ済みセッション'), close: translate('閉じる'),
      accessible: formatUi`${name}のアーカイブ済みセッション一覧`,
    })]);
    const archivedSessionsClose = archivedSessionsDialog.querySelector('button');
    archivedSessionsClose.addEventListener('click', () => archivedSessionsDialog.close('cancel'));
    archivedSessionsDialog.addEventListener('close', () => {
      if (archivedSessionsButton.isConnected) archivedSessionsButton.focus();
    });
    archivedSessionsButton.addEventListener('click', async () => {
      archivedSessionsButton.disabled = true;
      try {
        const sessions = await refreshSessions(name, sessionList, { includeArchived: true });
        if (sessions?.some((session) => session.archived === true)) archivedSessionsDialog.showModal();
        else projectStatus.textContent = translate('アーカイブ済みのセッションはありません。');
      } catch {
        reportProjectOperationFailure(translate('セッション一覧を読み込めませんでした。'));
      } finally { archivedSessionsButton.disabled = false; }
    });
    projectActionsMenu.addEventListener('click', (event) => {
      const button = event.target.closest('[data-project-menu-action]');
      if (!button) return;
      const operation = projectGroups.flat().find((action) => action.id === button.dataset.projectMenuAction);
      if (!isMenuOperationAvailable(operation, (target) => projectRow.isConnected && projectActionsMenu.isConnected
          && item.dataset.projectName === target.projectName)) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    }, true);
    projectActionsMenu.addEventListener('click', (event) => {
      const actionButton = event.target.closest('button');
      if (!actionButton || actionButton.matches('[data-session-submenu-trigger]')) return;
      closeProjectContextMenu(projectActionsMenu);
    });
    const projectQuickCreateSession = projectRow.querySelector('[data-project-quick-create-session]');
    projectQuickCreateSession.addEventListener('click', () => createProjectSession(name, projectQuickCreateSession));
    const sessionsSection = document.createElement('div');
    sessionsSection.className = 'project-sessions';
    sessionsSection.id = `project-sessions-${name}`;
    connectProjectAccordion(projectAccordion, sessionsSection, initiallyExpanded);
    const createSessionButton = projectMenuAction('create');
    const importConversationButton = projectMenuAction('import');
    const importPromptPresetsButton = projectMenuAction('import-prompt');
    importPromptPresetsButton.addEventListener('click', async () => {
      const source = await chooseProjectPromptImportSource(importPromptPresetsButton);
      if (source === 'file') await openPromptComponentImport('project', name, importPromptPresetsButton);
      if (source === 'msty') await openMstyPromptImport(name, importPromptPresetsButton);
    });
    const editPromptComponentsButton = projectMenuAction('edit-prompt');
    editPromptComponentsButton.addEventListener('click', () => openPromptComponentEditor('project', name, editPromptComponentsButton));
    const promptVersionsButton = projectMenuAction('versions');
    promptVersionsButton.addEventListener('click', () => openPromptVersionManager('project', name, promptVersionsButton));
    const editKnowledgeNotesButton = projectMenuAction('knowledge');
    editKnowledgeNotesButton.addEventListener('click', () => openKnowledgeNoteCatalog(name, editKnowledgeNotesButton, false));
    const importKnowledgeNotesButton = projectMenuAction('import-knowledge');
    importKnowledgeNotesButton.addEventListener('click', () => openKnowledgeNoteCatalog(name, importKnowledgeNotesButton, true));
    const quickRequestManageButton = projectMenuAction('quick');
    const refinementManageButton = projectMenuAction('refinement');
    refinementManageButton.addEventListener('click', () => { void openRefinementManager(name, projectActionsTrigger); });
    const quickRequestManager = createQuickRequestManager(name, quickRequestManageButton, projectActionsTrigger);
    const projectProfileButton = projectMenuAction('profile');
    const projectProfileDialog = createUiDialog(document);
    projectProfileDialog.classList.add('project-agent-profile-dialog');
    projectProfileDialog.hidden = true;
    projectProfileDialog.id = `project-agent-profile-${name}-${window.crypto.randomUUID()}`;
    const projectProfileTitleId = 'project-agent-profile-title-' + name + '-' + window.crypto.randomUUID();
    projectProfileDialog.setAttribute('aria-labelledby', projectProfileTitleId);
    renderReactElements(projectProfileDialog, [reactRuntime.createElement(reactRuntime.ProjectProfileFields, {
      titleId: projectProfileTitleId, title: translate('プロジェクト内の既定作業プロフィール'),
      description: translate('これはプロンプトに追加する作業上の指示（プロフィール名・説明・指示本文）です。プロフィール管理で追加・取り込み済みのものが候補に並び、未登録なら「利用者の既定に従う」のみ表示されます。Sessionごとの指定があればそちらを優先します。'), label: translate('プロジェクト既定の作業プロフィール'),
      accessible: formatUi`${name}の既定作業プロフィール`, save: translate('既定を保存'), cancel: translate('キャンセル'),
    })]);
    const projectProfileSelect = projectProfileDialog.querySelector('select');
    const projectProfileStatus = projectProfileDialog.querySelector('[role=status]');
    const projectProfileSave = projectProfileDialog.querySelector('[data-project-profile-save]');
    const projectProfileCancel = projectProfileDialog.querySelector('button[type=button]:not([data-project-profile-save])');
    dialogLayer.append(projectProfileDialog);
    projectProfileButton.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      closeProjectContextMenu(projectActionsMenu);
      window.setTimeout(() => {
        if (!projectProfileDialog.isConnected || projectProfileDialog.open) return;
        projectProfileDialog.hidden = false;
        projectProfileDialog.showModal();
        projectProfileSelect.focus();
      }, 0);
    });
    projectProfileCancel.addEventListener('click', () => projectProfileDialog.close('cancelled'));
    projectProfileDialog.addEventListener('close', () => {
      projectProfileDialog.hidden = true;
      if (projectActionsTrigger.isConnected) projectActionsTrigger.focus();
    });
    void Promise.all([window.ataraxia.agentProfiles.list(), window.ataraxia.projects.getSettings(name)]).then(([catalog, settings]) => {
      if (refreshRevision !== projectListRefreshRevision) return;
      const options = [{ id: '@default', name: translate('利用者の既定に従う') }, ...catalog.profiles];
      renderReactElements(projectProfileSelect, options.map((option) => reactRuntime.createElement('option', {
        key: option.id, value: option.id, className: 'ui-option',
      }, option.name)));
      projectProfileSelect.value = settings.default_agent_profile_id || '@default';
      projectProfileSave.addEventListener('click', async () => {
        projectProfileSave.disabled = true;
        try {
          await window.ataraxia.agentProfiles.setProject(name, projectProfileSelect.value === '@default' ? '' : projectProfileSelect.value);
          projectProfileDialog.close('saved');
          projectStatus.textContent = translate('プロジェクト既定を保存しました。');
        } catch { setPersistentOperationFeedback(projectProfileStatus, translate('既定を保存できませんでした。プロフィールを確認してください。')); }
        finally { projectProfileSave.disabled = false; }
      });
      projectProfileSave.disabled = false;
    }).catch(() => {
      if (refreshRevision !== projectListRefreshRevision) return;
      setPersistentOperationFeedback(projectProfileStatus, translate('プロフィールカタログを読み込めませんでした。'));
      projectProfileSave.disabled = true;
    });
    const sessionList = document.createElement('ul');
    sessionList.setAttribute('aria-label', formatUi`${name}のセッション一覧`);
    const projectCommonPromptButton = projectMenuAction('common');
    projectCommonPromptButton.addEventListener('click', () => { void openCommonPromptEditor({ scope: 'project', projectName: name }, projectCommonPromptButton); });
    const projectRagButton = projectMenuAction('rag');
    projectRagButton.addEventListener('click', () => {
      closeProjectContextMenu(projectActionsMenu);
      void openRagSettingsDialog({ projectName: name, focusTarget: projectActionsTrigger, dialogLayer, translate, reactRuntime,
        notify: (message) => { projectStatus.textContent = message; } });
    });
    sessionsSection.append(sessionList);
    item.append(projectRow, sessionsSection);
    item.addEventListener('contextmenu', (event) => {
      // React のセッション行は委譲イベントで処理するため、親のネイティブ処理を先に実行しない。
      if (event.target.closest('.session-row')) return;
      event.preventDefault();
      for (const menu of projectList.querySelectorAll('.project-context-menu:popover-open')) closeProjectContextMenu(menu);
      projectActionsMenu.style.position = 'fixed';
      projectActionsMenu.style.setProperty('position-area', 'none');
      projectActionsMenu.style.margin = '0';
      projectActionsMenu.style.visibility = 'hidden';
      projectActionsMenu.showPopover();
      const position = resolveContextMenuPosition({ x: event.clientX, y: event.clientY },
        projectActionsMenu.getBoundingClientRect(), { width: innerWidth, height: innerHeight });
      projectActionsMenu.style.left = `${Math.round(position.left)}px`;
      projectActionsMenu.style.top = `${Math.round(position.top)}px`;
      projectActionsMenu.style.visibility = '';
      projectActionsTrigger.focus();
    });

    createSessionButton.addEventListener('click', () => createProjectSession(name, createSessionButton));
    importConversationButton.addEventListener('click', async () => {
      importConversationButton.disabled = true;
      try {
        let result = await window.ataraxia.conversation.importIntoProject(name);
        if (result.status === 'selection-required') {
          const conversationId = await chooseConversationImport(result.choices);
          if (conversationId === null) {
            await window.ataraxia.conversation.cancelImport(result.importToken);
            projectStatus.textContent = formatUiTranslation(localeData.targetLocale, 'gui_conversation_import_cancelled');
            return;
          }
          result = await window.ataraxia.conversation.completeImport(result.importToken, conversationId);
        }
        if (result.status === 'cancelled') {
          projectStatus.textContent = formatUiTranslation(localeData.targetLocale, 'gui_conversation_import_cancelled');
          return;
        }
        await refreshSessions(name, sessionList);
        selectSession(name, result.session);
        projectStatus.textContent = formatUiTranslation(localeData.targetLocale, 'gui_conversation_import_completed');
      } catch {
        reportProjectOperationFailure(translate('会話をインポートできませんでした。形式・内容・ファイルサイズを確認してください。'));
      } finally {
        importConversationButton.disabled = false;
      }
    });
    void quickRequestManager.loaded;
    const sessionsReady = refreshSessions(name, sessionList).catch(() => {
      if (refreshRevision === projectListRefreshRevision) reportProjectOperationFailure(translate('セッション一覧を読み込めませんでした。'));
    });

    renameCancel.addEventListener('click', () => renameDialog.close('cancel'));
    renameDialog.addEventListener('close', () => {
      if (projectActionsTrigger.isConnected) projectActionsTrigger.focus();
    });
    renameForm.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (!renameForm.reportValidity()) return;
      renameSubmit.disabled = true;
      renameCancel.disabled = true;
      let committed = false;
      try {
        const renamed = await window.ataraxia.projects.rename(name, renameInput.value);
        committed = true;
        let reloadSelectionRevision;
        if (selectedSession?.projectName === name) {
          const wasLoading = sessionHistoryLoader.isLoading();
          const renameRevision = ++sessionSelectionRevision;
          selectedSession = { ...selectedSession, projectName: renamed.name };
          sessionHistoryLoader.cancel();
          if (wasLoading) reloadSelectionRevision = renameRevision;
        }
        renameDialog.close('renamed');
        const reload = reloadSelectionRevision === sessionSelectionRevision && selectedSession?.projectName === renamed.name
          ? selectSession(renamed.name, selectedSession) : undefined;
        const refreshed = await refreshProjects();
        const selection = reload ? await reload : undefined;
        if (refreshed && !selection?.warnings?.length) {
          projectStatus.textContent = formatUiTranslation(localeData.targetLocale, 'gui_project_rename_completed');
        }
        if (refreshed) getProjectRows().find((row) => row.dataset.projectName === renamed.name)
          ?.querySelector('[data-project-actions-trigger]')?.focus();
      } catch (error) {
        if (window.ataraxiaGuiSmoke) {
          const detail = String(error?.message ?? '');
          renameError.dataset.failureStage = detail.includes('PROJECT_REFERENCE_UPDATE_FAILED') ? 'reference-update' : 'project-directory-or-other';
          renameError.dataset.failureCategory = /Project has an active workflow/u.test(detail) ? 'active-workflow'
            : /Project contains an active or unrecovered session operation/u.test(detail) ? 'active-marker'
              : /EPERM|EBUSY|EACCES/u.test(detail) ? 'filesystem-access'
                : /already exists/u.test(detail) ? 'target-exists'
                  : /PROJECT_RENAME_COMPENSATION_FAILED/u.test(detail) ? 'compensation' : 'other';
          renameError.dataset.failureCode = detail.match(/\b(?:EPERM|EBUSY|EACCES|ENOENT)\b/u)?.[0] ?? 'none';
          renameError.dataset.failureOperation = detail.match(/\b(rename|open|unlink|lstat|scandir|mkdir)\b/u)?.[0] ?? 'none';
          renameError.dataset.failureMaxPathLength = detail.match(/PROJECT_RENAME_PATH_LENGTHS max=(\d+)/u)?.[1] ?? 'unknown';
        }
        const message = String(error?.message).includes('PROJECT_RENAME_COMPENSATION_FAILED')
          ? translate('設定の保存とプロジェクト名の復元に失敗しました。プロジェクトの保存先を確認してください。')
          : committed ? translate('プロジェクト一覧を読み込めませんでした。')
            : translate('プロジェクト名を変更できませんでした。名前と保存先を確認してください。');
        if (renameDialog.open) renameError.textContent = message;
        else reportProjectOperationFailure(message);
      } finally {
        renameSubmit.disabled = false;
        renameCancel.disabled = false;
      }
    });
    return sessionsReady;
}

async function refreshProjects() {
  const refreshRevision = ++projectListRefreshRevision;
  try {
    const names = await window.ataraxia.projects.list();
    if (refreshRevision !== projectListRefreshRevision) return false;
    await renderProjects(names, refreshRevision);
    if (refreshRevision !== projectListRefreshRevision) return false;
    projectStatus.textContent = '';
    return true;
  } catch {
    if (refreshRevision === projectListRefreshRevision) reportProjectOperationFailure(translate('プロジェクト一覧を読み込めませんでした。'));
    return false;
  }
}

conversationForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const continueReporter = event.submitter === continueReporterButton;
  if (!modelAvailable || !selectedSession || sessionHistoryLoader.isLoading()) return;
  const retry = pendingConversationRetry;
  const regeneration = pendingConversationRegeneration ?? retry;
  if (!regeneration && attachmentSelectionBusy) return;
  if (!regeneration && selectedWorkspaceMediaAttachments.some((item) =>
    !activeModelInputMediaTypes.includes(item.mime_type.startsWith('image/') ? 'image' : 'audio'))) {
    conversationAttachmentStatus.textContent =
      translate('メディアを処理できませんでした。対応するモデルを選択するか、添付を削除してください。');
    return;
  }
  pendingConversationRegeneration = undefined;
  pendingConversationRetry = undefined;
  if (regeneration && (!isSelectedSession(regeneration.session)
      || isSessionWorkflowActive(regeneration.session.projectName, regeneration.session.id))) {
    conversationRequest.value = regeneration.draft;
    conversationRequest.dispatchEvent(new Event('input', { bubbles: true }));
    return;
  }
  let restoreFocus = false;
  const capturePromptInspection = promptInspectionEnabled.checked;
  clearPromptInspection();
  const submittedSession = { ...selectedSession };
  const running = isSessionWorkflowActive(submittedSession.projectName, submittedSession.id);
  if (running && !continueReporter) {
    if (!conversationForm.reportValidity()) return;
    try {
      requestQueueApplication.enqueue({ projectName: submittedSession.projectName, sessionId: submittedSession.id,
        request: conversationRequest.value,
        mediaPaths: selectedWorkspaceMediaAttachments.map((item) => item.path),
        referencePaths: selectedReferenceAttachments.map((item) => item.path),
        referenceHashes: Object.fromEntries(selectedReferenceAttachments.map((item) => [item.path, item.sha256])) });
      conversationRequest.value = '';
      conversationRequest.dispatchEvent(new Event('input', { bubbles: true }));
      selectedReferenceAttachments = [];
      selectedWorkspaceMediaAttachments = [];
      renderWorkspaceReferenceAttachments();
      renderWorkspaceMediaAttachments();
      workspaceReferenceStatus.textContent = '';
      updateRequestQueuePresentation({ status: translate('依頼を順番待ちに追加しました。') });
    } catch {
      setPersistentOperationFeedback(requestQueueStatus, translate('依頼を順番待ちに追加できませんでした。上限と添付文書を確認してください。'));
    }
    return;
  }
  if (continueReporter && (continueReporterButton.disabled || conversationRequest.value.trim()
      || selectedReferenceAttachments.length > 0 || selectedWorkspaceMediaAttachments.length > 0)) return;
    if (!regeneration && !continueReporter && !running && !selectedReferenceAttachments.length && !selectedWorkspaceMediaAttachments.length
        && isExplicitModelDiagnosticRequest(conversationRequest.value)) {
      setPrimaryView('settings'); selectSettingsPage('generation', false, 'diagnostics');
      diagnosticRun.click(); diagnosticObjective.focus();
      conversationRequest.value = ''; conversationRequest.dispatchEvent(new Event('input', { bubbles: true }));
      return;
    }
    if (!regeneration && !continueReporter && !running && !selectedReferenceAttachments.length && !selectedWorkspaceMediaAttachments.length
      && parseExplicitDisplaySettingRequest(conversationRequest.value)) {
    void applyExplicitDisplaySetting(submittedSession, conversationRequest.value);
    return;
  }
  if (!regeneration && !continueReporter && !running && !selectedReferenceAttachments.length && !selectedWorkspaceMediaAttachments.length
      && parseSessionGoalUserRequest(conversationRequest.value)) {
    void sessionGoalUi.open(submittedSession.projectName, submittedSession.id, conversationRequest, conversationRequest.value);
    return;
  }
  const queuedAction = !regeneration && !continueReporter && !conversationRequest.value.trim()
    ? requestQueueApplication.actionState({ projectName: submittedSession.projectName, sessionId: submittedSession.id,
      workflowRunning: false, draft: '' }) : undefined;
  const queuedItem = queuedAction?.enabled ? queuedAction.nextItem : undefined;
  if (!regeneration && !continueReporter && !queuedItem && !conversationForm.reportValidity()) return;
  activeWorkflowSessionKeys.add(sessionKey(submittedSession));
  const workflowOperation = { id: crypto.randomUUID(), stopping: false, progress: [],
    direct: continueReporter || !coreWorkflowEnabled.checked, continuation: continueReporter };
  activeWorkflowOperations.set(sessionKey(submittedSession), workflowOperation);
  conversationMediaJobs.delete(sessionKey(submittedSession));
  if (isSelectedSession(submittedSession)) renderConversationMedia(sessionKey(submittedSession));
  lastInputUsageBySession.delete(sessionKey(submittedSession));
  renderInputUsage();
  updateSessionWorkflowIndicator(submittedSession.projectName, submittedSession.id);
  conversationForm.setAttribute('aria-busy', 'true');
  conversationRequest.disabled = false;
  const runningSessionTextComparisonButton = document.querySelector('#compare-text-revision');
  if (runningSessionTextComparisonButton) runningSessionTextComparisonButton.disabled = true;
  conversationSubmit.disabled = false;
  updateRequestQueuePresentation();
  setPersistentOperationFeedback(workflowStatus, translate('Workflowを実行しています。依頼欄から順番待ちへ追加できます。'));
  cancelPromptAutocomplete();
  const body = continueReporter ? translate('回答の続きを作成してください。')
    : regeneration?.expectedBody ?? queuedItem?.request ?? conversationRequest.value;
  if (regeneration) {
    conversationRequest.value = regeneration.draft;
    conversationRequest.dispatchEvent(new Event('input', { bubbles: true }));
  }
  if (!regeneration && !queuedItem && !continueReporter && conversationRequest.value === body) {
    conversationRequest.value = '';
    conversationRequest.dispatchEvent(new Event('input', { bubbles: true }));
    restoreFocus = true;
  }
  const queuedItemId = queuedItem?.id;
  const submittedMediaPaths = regeneration ? [] : queuedItem
    ? [...(queuedItem.mediaPaths ?? [])]
    : selectedWorkspaceMediaAttachments.map((item) => item.path);
  activeWorkflowSubmittedBodies.set(sessionKey(submittedSession), body);
  const submittedReferenceAttachments = regeneration ? { paths: [], hashes: {} } : queuedItem
    ? { paths: queuedItem.referencePaths, hashes: queuedItem.referenceHashes }
    : { paths: selectedReferenceAttachments.map((item) => item.path),
      hashes: Object.fromEntries(selectedReferenceAttachments.map((item) => [item.path, item.sha256])) };
  workflowOperation.presentationPending = true;
  if (regeneration && !retry) workflowOperation.replaceAfter = regeneration.entryIndex;
  if (continueReporter) workflowOperation.replaceAfter = currentConversation?.entries?.findLastIndex(entry => entry.kind === 'user_query');
  if (!regeneration && !retry && !continueReporter) {
    workflowOperation.request = { id: workflowOperation.id, body, baseEntryCount: currentConversation?.entries?.length ?? 0,
      referencePaths: submittedReferenceAttachments.paths, mediaPaths: submittedMediaPaths };
  }
  if (isSelectedSession(submittedSession)) {
    if (workflowOperation.request) {
      appendReactPendingConversationRequest(workflowOperation.request);
    }
    if (applicationConfig.gui?.show_workflow_details !== false && !workflowOperation.direct) {
      appendReactPendingWorkflow();
    }
    renderStreamPreview(undefined, workflowOperation);
  }
  let workflowSucceeded = false;
  emojiPickerOpen.disabled = true;
  expandedComposerController.updateVisibility();
  continueReporterButton.disabled = true;
  continueReporterButton.hidden = true;
  webSearchOpen.disabled = true;
  personalMemoryInsertButton.disabled = true;
  setMediaToolsDisabled(true);
  workspaceReferenceFieldset.disabled = false;
  commandApprovalList.disabled = true;
  commandApprovalSave.disabled = true;
  try {
    // 会話の依頼行を描画してから生成処理を開始する。
    if (isSelectedSession(submittedSession) && document.visibilityState === 'visible') {
      await new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve, 0)));
    }
    if (workflowOperation.stopping) throw new Error('Workflow stopped by user.');
    workflowOperation.started = true;
    const referencePaths = submittedReferenceAttachments.paths;
    const referenceHashes = submittedReferenceAttachments.hashes;
    const requestKey = scopedKey({ project: submittedSession.projectName, session: submittedSession.id });
    const requestParameters = !continueReporter && !regeneration && !retry ? nextRequestParameters.get(requestKey) : undefined;
    if (requestParameters !== undefined) nextRequestParameters.delete(requestKey);
    let result = await window.ataraxia.conversation.runWorkflow(
      submittedSession.projectName, submittedSession.id, body,
      referencePaths.length ? referencePaths : undefined,
      referencePaths.length ? referenceHashes : undefined,
      continueReporter,
      capturePromptInspection,
      submittedMediaPaths.length ? submittedMediaPaths : undefined,
      retry ? undefined : regeneration ? { entryIndex: regeneration.entryIndex, requestId: regeneration.requestId,
        expectedBody: regeneration.expectedBody } : undefined,
      workflowOperation.id,
      retry ? { entryIndex: retry.entryIndex, requestId: retry.requestId, expectedBody: retry.expectedBody } : undefined,
      requestParameters,
      readConversationMediaSettings(document, { readWanA14b: disposeVideoGeneration.readWanA14b }),
    );
    if (result.workflow_failure) throw Object.assign(new Error('Workflow failed.'), { workflowFailure: result.workflow_failure });
    while (result.pause_reason === 'waiting' && result.state?.clarification?.status === 'waiting') {
      const pending = result.state.clarification;
      const response = isSelectedSession(submittedSession) && !workflowOperation.stopping
        ? await collectWorkflowClarification(pending, { document, translate, reactRuntime })
        : { request_id: pending.request_id, cancelled: true };
      result = await window.ataraxia.conversation.respondToClarification(
        submittedSession.projectName, submittedSession.id, body, response, workflowOperation.id,
      );
      if (result.workflow_failure) throw Object.assign(new Error('Workflow failed.'), { workflowFailure: result.workflow_failure });
    }
    workflowSucceeded = result.complete !== false;
    workflowOperation.presentationPending = false;
    if (capturePromptInspection && isSelectedSession(submittedSession)
        && Array.isArray(result.prompt_inspection?.events) && result.prompt_inspection.events.length > 0
        && typeof result.prompt_inspection.text === 'string') {
      promptInspectionOutput.value = result.prompt_inspection.text;
      promptInspectionSessionKey = sessionKey(submittedSession);
      promptInspectionOpen.hidden = false;
      promptInspectionOpen.disabled = false;
    }
    if (workflowSucceeded && queuedItemId) requestQueueApplication.dequeueAfterSuccessfulRun({ succeeded: true,
      projectName: submittedSession.projectName, sessionId: submittedSession.id, id: queuedItemId });
    if (isSelectedSession(submittedSession)) renderConversation(result.conversation);
    await refreshSessionPresentation(submittedSession.projectName, submittedSession.id);
    if (!workflowSucceeded) {
      if (isSelectedSession(submittedSession)) setPersistentOperationFeedback(workflowStatus, translate(
        result.pause_reason === 'clarification_cancelled' ? '確認を取り消しました。' : 'Workflowは確認待ちです。',
      ));
      return;
    }
    if (isSelectedSession(submittedSession)) {
      if (retry && conversationRequest.value === body) {
        conversationRequest.value = '';
        conversationRequest.dispatchEvent(new Event('input', { bubbles: true }));
        restoreFocus = true;
      }
      const submittedPaths = new Set(referencePaths);
      const currentPaths = selectedReferenceAttachments.map((item) => item.path);
      if (currentPaths.length && currentPaths.every((item) => submittedPaths.has(item))) {
        selectedReferenceAttachments = [];
        renderWorkspaceReferenceAttachments();
        workspaceReferenceStatus.textContent = '';
      }
      const submittedMediaPathSet = new Set(submittedMediaPaths);
      const currentMediaPaths = selectedWorkspaceMediaAttachments.map((item) => item.path);
      if (currentMediaPaths.length && currentMediaPaths.every((item) => submittedMediaPathSet.has(item))) {
        selectedWorkspaceMediaAttachments = [];
        renderWorkspaceMediaAttachments();
      }
    }
    if (isSelectedSession(submittedSession)) workflowStatus.textContent = translate('Workflowが完了しました。');
  } catch (error) {
    workflowOperation.presentationPending = false;
    void refreshModelAvailability();
    if (isSelectedSession(submittedSession)) {
      if (!regeneration && !conversationRequest.value.trim()) {
        conversationRequest.value = continueReporter ? '' : body;
        conversationRequest.dispatchEvent(new Event('input', { bubbles: true }));
      }
      sessionDraftStore.set(submittedSession.projectName, submittedSession.id, conversationRequest.value);
    } else if (!sessionDraftStore.get(submittedSession.projectName, submittedSession.id).trim()) {
      sessionDraftStore.set(submittedSession.projectName, submittedSession.id, continueReporter ? '' : body);
    }
    try {
      const conversation = await window.ataraxia.conversation.get(submittedSession.projectName, submittedSession.id);
      if (isSelectedSession(submittedSession)) {
        renderConversation(conversation);
      }
    } catch { /* Keep the visible conversation if recovery read also fails. */ }
    await refreshSessionPresentation(submittedSession.projectName, submittedSession.id);
    if (isSelectedSession(submittedSession)) {
      if (workflowOperation.stopping && String(error?.message).includes('Workflow stopped by user.')) {
        workflowStatus.textContent = translate('実行を停止し、開始前の状態に戻しました。');
      } else {
        workflowStatus.textContent = '';
        if (error?.workflowFailure) showWorkflowFailure(error.workflowFailure, submittedSession);
        else setPersistentOperationFeedback(workflowStatus, formatSnapshotCapacityFailure(error)
          ?? translate('Workflowを完了できませんでした。接続設定と会話状態を確認してください。'));
      }
    }
  } finally {
    const mediaJobs = conversationMediaJobs.get(sessionKey(submittedSession));
    if (mediaJobs) for (const [index, job] of mediaJobs) {
      if (['queued', 'running', 'cancelling'].includes(job.status)) mediaJobs.set(index, { ...job,
        status: workflowOperation.stopping || job.status === 'cancelling' ? 'cancelled' : 'failed' });
    }
    if (isSelectedSession(submittedSession)) {
      renderConversationMedia(sessionKey(submittedSession));
      removePendingWorkflow();
      renderStreamPreview(undefined);
      const replaced = conversationList.querySelector('[data-replaced-answer]');
      if (replaced) {
        replaced.hidden = false;
        delete replaced.dataset.replacedAnswer;
      }
      const pendingRequest = conversationList.querySelector('[data-pending-request]');
      if (pendingRequest) {
        disposeReactLists((root) => root === pendingRequest);
        pendingRequest.remove();
      }
    }
    activeWorkflowSessionKeys.delete(sessionKey(submittedSession));
    activeWorkflowOperations.delete(sessionKey(submittedSession));
    activeWorkflowSubmittedBodies.delete(sessionKey(submittedSession));
    // 完了結果は実行中に描画される。DOMを保持したまま操作状態を解放する。
    if (isSelectedSession(submittedSession)) {
      for (const button of conversationList.querySelectorAll('button[data-regenerate-answer], button[data-select-candidate-id]')) {
        button.disabled = false;
      }
      for (const button of conversationList.querySelectorAll('.conversation-candidate-navigation button')) {
        button.disabled = !button.dataset.selectCandidateId;
      }
    }
    updateSessionWorkflowIndicator(submittedSession.projectName, submittedSession.id);
    if (isSelectedSession(submittedSession)) {
      conversationForm.setAttribute('aria-busy', 'false');
    }
    if (isSelectedSession(submittedSession)) {
      conversationRequest.disabled = false;
      const completedSessionTextComparisonButton = document.querySelector('#compare-text-revision');
      if (completedSessionTextComparisonButton) completedSessionTextComparisonButton.disabled = false;
      emojiPickerOpen.disabled = false;
      expandedComposerController.updateVisibility();
      void refreshReporterContinuationAvailability();
      webSearchOpen.disabled = false;
      personalMemoryInsertButton.disabled = false;
      setMediaToolsDisabled(false);
      workspaceReferenceFieldset.disabled = false;
      commandApprovalList.disabled = false;
      commandApprovalSave.disabled = false;
      if (restoreFocus) conversationRequest.focus();
    }
    updateRequestQueuePresentation();
    const dispatch = requestQueueApplication.resolveDispatch({ succeeded: workflowSucceeded,
          pendingProjectDialog: projectDeleteDialog.open, draft: conversationRequest.value,
      projectName: submittedSession.projectName, sessionId: submittedSession.id,
      selectedProjectName: selectedSession?.projectName, selectedSessionId: selectedSession?.id });
    if (dispatch.shouldDispatch && isSelectedSession(submittedSession)) queueMicrotask(() => conversationForm.requestSubmit());
  }
});

commandApprovalForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!commandApprovalTarget || commandApprovalList.disabled || commandApprovalSave.disabled
      || isSessionWorkflowActive(commandApprovalTarget.projectName, commandApprovalTarget.sessionId)) return;
  const session = { ...commandApprovalTarget };
  const refreshRevision = commandApprovalRefreshRevision;
  const isCurrentSelection = () => refreshRevision === commandApprovalRefreshRevision
    && commandApprovalTarget?.projectName === session.projectName && commandApprovalTarget?.sessionId === session.sessionId;
  commandApprovalSave.disabled = true;
  commandApprovalList.disabled = true;
  try {
    const commandIds = [...commandApprovalList.querySelectorAll('[data-command-approval]:checked')]
      .map((checkbox) => checkbox.value);
    await window.ataraxia.sessions.updateCommandApprovals(session.projectName, session.sessionId, commandIds,
      ...(commandApprovalRecovery ? [commandApprovalRecovery] : []));
    if (!isCurrentSelection()) return;
    commandApprovalStatus.textContent = formatUiTranslation(localeData.targetLocale, 'gui_session_command_approvals_saved');
  } catch (error) {
    if (isCurrentSelection()) commandApprovalStatus.textContent = String(error?.message).includes('COMMAND_REVIEW_EXPIRED')
      || String(error?.message).includes('COMMAND_REVIEW_STALE')
      ? translate('変更確認が失効したか作業状態が変わりました。依頼を再試行してください。')
      : translate('コマンド承認を保存できませんでした。Workflow実行中でないことを確認してください。');
  } finally {
    if (isCurrentSelection()) {
      const disabled = isSessionWorkflowActive(session.projectName, session.sessionId);
      commandApprovalList.disabled = disabled;
      commandApprovalSave.disabled = disabled;
    }
  }
});
document.querySelector('#command-approval-close').addEventListener('click', () => commandApprovalDialog.close('cancelled'));
commandApprovalDialog.addEventListener('cancel', () => { commandApprovalTarget = undefined; commandApprovalRecovery = undefined; });
commandApprovalDialog.addEventListener('close', () => {
  if (commandApprovalDialog.open) return;
  commandApprovalTarget = undefined;
  commandApprovalRecovery = undefined;
});

async function saveCommandPolicy() {
  if (!commandPolicyForm.reportValidity()) return false;
  commandPolicySave.disabled = true;
  commandPolicyForm.dataset.saving = 'true';
  try {
    const candidate = commandPolicyEditor.read();
    const result = await window.ataraxia.commands.updatePolicy(candidate);
    commandPolicyEditor.load(result.allowed_commands);
    commandPolicyDraftBaseline = commandPolicyJson.value;
    commandPolicyStatus.textContent = translate('コマンド許可規則を保存しました。変更した規則はSessionごとに再承認が必要です。');
    if (selectedSession) await refreshCommandApprovals();
    return true;
  } catch {
    setPersistentOperationFeedback(commandPolicyStatus, translate('許可規則を保存できませんでした。JSON配列、ID、実行ファイル、正規表現、タイムアウトを確認してください。'));
    return false;
  } finally {
    delete commandPolicyForm.dataset.saving;
    refreshExplicitSettingsIndicators();
  }
}
commandPolicyForm.addEventListener('submit', event => { event.preventDefault(); void saveCommandPolicy(); });

projectForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!projectForm.reportValidity()) return;

  projectNameInput.disabled = true;
  projectForm.querySelector('button[type="submit"]').disabled = true;
  try {
    await window.ataraxia.projects.create(projectNameInput.value);
    projectNameInput.value = '';
    await refreshProjects();
    projectCreateDialog.close('created');
  } catch {
    document.querySelector('#project-create-status').textContent = translate('プロジェクトを作成できませんでした。名前と保存先を確認してください。');
  } finally {
    projectNameInput.disabled = false;
    projectForm.querySelector('button[type="submit"]').disabled = false;
  }
});

const webSearchDialog = document.querySelector('#web-search-dialog');
const webSearchForm = document.querySelector('#web-search-form');
const webSearchQuery = document.querySelector('#web-search-query');
const webSearchResults = document.querySelector('#web-search-results');
const webResearchStatus = document.querySelector('#web-research-status');
const webPagePreview = document.querySelector('#web-page-preview');
const webPageRead = document.querySelector('#web-page-read');
const webResultsInsert = document.querySelector('#web-results-insert');
const webPageInsert = document.querySelector('#web-page-insert');
const webSettingsForm = document.querySelector('#web-search-settings-form');
const webSettingsEnabled = document.querySelector('#web-search-enabled');
const webSettingsEndpoint = document.querySelector('#web-search-endpoint');
const webSettingsMaximumResults = document.querySelector('#web-search-maximum-results');
const webSettingsStatus = document.querySelector('#web-search-settings-status');
let currentWebResults = [];
let currentWebPage;
let webResearchRequestRevision = 0;
let microphoneAdapter;
let capturedMicrophoneMedia;

async function storeMicrophoneRecording(blob, expectedSelectionRevision = sessionSelectionRevision) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  if (expectedSelectionRevision !== sessionSelectionRevision) return;
  let base64 = '';
  for (let offset = 0; offset < bytes.length; offset += 0x8000) {
    base64 += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
  }
  capturedMicrophoneMedia = { path: 'audio/microphone.wav', mime_type: 'audio/wav',
    data_base64: btoa(base64), byte_length: bytes.length };
  mediaMicrophoneStop.disabled = true;
  delete mediaMicrophoneStop.dataset?.audioReady;
  mediaMicrophoneStart.disabled = false;
  mediaMicrophoneTranscribe.disabled = false;
  setPersistentOperationFeedback(mediaToolStatus, translate('録音を停止しました。端末内の一時メモリに保持しています。文字起こしするかSessionを切り替えると破棄します。'));
}

async function runWorkspaceMediaTool(kind) {
  if (!selectedSession) return;
  const selectionRevision = sessionSelectionRevision;
  const operationRevision = workspaceMediaOperationRevision;
  const source = { projectName: selectedSession.projectName, sessionId: selectedSession.id };
  const button = kind === 'image' ? mediaCaptionRun : mediaTranscriptionRun;
  if (button.disabled) return;
  const request = kind === 'image' ? mediaCaptionPrompt.value : mediaTranscriptionLanguage.value;
  button.disabled = true;
  setPersistentOperationFeedback(mediaToolStatus, kind === 'image' ? translate('workspace内の画像を選択してください。') : translate('workspace内の音声を選択してください。'));
  try {
    const media = await window.ataraxia.media.pickWorkspaceFile(source.projectName, source.sessionId, kind);
    if (selectionRevision !== sessionSelectionRevision || operationRevision !== workspaceMediaOperationRevision) return;
    if (!media) { mediaToolStatus.textContent = translate('ファイル選択を取り消しました。'); return; }
    setPersistentOperationFeedback(mediaToolStatus, kind === 'image' ? translate('画像captionを生成しています。') : translate('音声を文字起こししています。'));
    const result = kind === 'image'
      ? await window.ataraxia.media.captionImage(media, request)
      : await window.ataraxia.media.transcribeAudio(media, request);
    if (selectionRevision !== sessionSelectionRevision || operationRevision !== workspaceMediaOperationRevision
        || selectedSession?.projectName !== source.projectName || selectedSession.id !== source.sessionId) return;
    mediaToolResult.value = kind === 'image' ? result.caption : result.transcript;
    mediaToolInsert.disabled = !mediaToolResult.value.trim();
    mediaToolDiscard.disabled = !mediaToolResult.value;
    setPersistentOperationFeedback(mediaToolStatus, formatUi`${result[kind === 'image' ? 'image_path' : 'audio_path']} の結果を確認・編集してから挿入できます。会話には送信していません。`);
  } catch {
    if (selectionRevision !== sessionSelectionRevision || operationRevision !== workspaceMediaOperationRevision) return;
    setPersistentOperationFeedback(mediaToolStatus, kind === 'image'
      ? translate('画像captionを作成できませんでした。形式、10 MiB上限、画像対応のloopbackモデルを確認してください。')
      : translate('音声を文字起こしできませんでした。形式、10 MiB上限、ローカルKoboldCppを確認してください。'));
  } finally {
    if (selectionRevision === sessionSelectionRevision && operationRevision === workspaceMediaOperationRevision) button.disabled = false;
  }
}

mediaCaptionRun.addEventListener('click', () => { void runWorkspaceMediaTool('image'); });
mediaTranscriptionRun.addEventListener('click', () => { void runWorkspaceMediaTool('audio'); });
mediaMicrophoneStart.addEventListener('click', async () => {
  if (!selectedSession) return;
  const selectionRevision = sessionSelectionRevision;
  mediaMicrophoneStart.disabled = true;
  mediaMicrophoneTranscribe.disabled = true;
  delete mediaMicrophoneStop.dataset?.audioReady;
  capturedMicrophoneMedia = undefined;
  try {
    microphoneAdapter ??= createChromiumMicrophoneAdapter();
    await microphoneAdapter.start({ onLimit: (blob) => storeMicrophoneRecording(blob, selectionRevision),
      onFirstSample: () => {
        if (selectionRevision === sessionSelectionRevision) mediaMicrophoneStop.dataset.audioReady = 'true';
      } });
    if (selectionRevision !== sessionSelectionRevision) {
      if (microphoneAdapter.isRecording) { try { await microphoneAdapter.stop(); } catch { /* Discard stale Session recording. */ } }
      return;
    }
    mediaMicrophoneStop.disabled = false;
    setPersistentOperationFeedback(mediaToolStatus, translate('マイク録音中です。最大60秒で自動停止します。'));
  } catch {
    if (selectionRevision !== sessionSelectionRevision) return;
    mediaMicrophoneStart.disabled = false;
    mediaMicrophoneStop.disabled = true;
    setPersistentOperationFeedback(mediaToolStatus, translate('マイクを開始できませんでした。ブラウザーのマイク権限と入力機器を確認してください。'));
  }
});
mediaMicrophoneStop.addEventListener('click', async () => {
  const selectionRevision = sessionSelectionRevision;
  delete mediaMicrophoneStop.dataset?.audioReady;
  mediaMicrophoneStop.disabled = true;
  try { await storeMicrophoneRecording(await microphoneAdapter.stop(), selectionRevision); }
  catch {
    if (selectionRevision !== sessionSelectionRevision) return;
    mediaMicrophoneStart.disabled = false; setPersistentOperationFeedback(mediaToolStatus, translate('録音を停止できませんでした。'));
  }
});
mediaMicrophoneTranscribe.addEventListener('click', async () => {
  if (!capturedMicrophoneMedia) return;
  const selectionRevision = sessionSelectionRevision;
  const recording = capturedMicrophoneMedia;
  const language = mediaTranscriptionLanguage.value;
  mediaMicrophoneTranscribe.disabled = true;
  setPersistentOperationFeedback(mediaToolStatus, translate('録音を文字起こししています。'));
  try {
    const result = await window.ataraxia.media.transcribeAudio(recording, language);
    if (selectionRevision !== sessionSelectionRevision) return;
    mediaToolResult.value = result.transcript;
    mediaToolInsert.disabled = !result.transcript.trim();
    mediaToolDiscard.disabled = !result.transcript;
    setPersistentOperationFeedback(mediaToolStatus, translate('文字起こし結果を確認・編集してから依頼へ挿入できます。会話には送信していません。'));
  } catch {
    if (selectionRevision === sessionSelectionRevision) setPersistentOperationFeedback(mediaToolStatus, translate('録音を文字起こしできませんでした。ローカルKoboldCppを確認してください。'));
  } finally {
    if (selectionRevision === sessionSelectionRevision) {
      capturedMicrophoneMedia = undefined; mediaMicrophoneStart.disabled = false; mediaMicrophoneTranscribe.disabled = true;
    }
  }
});
mediaToolResult.addEventListener('input', () => {
  mediaToolInsert.disabled = !mediaToolResult.value.trim();
  mediaToolDiscard.disabled = !mediaToolResult.value;
});
mediaToolInsert.addEventListener('click', () => {
  const value = mediaToolResult.value;
  if (!selectedSession || !value.trim()) return;
  const start = conversationRequest.selectionStart ?? conversationRequest.value.length;
  const end = conversationRequest.selectionEnd ?? start;
  const prefix = start > 0 && !conversationRequest.value.slice(0, start).endsWith('\n') ? '\n\n' : '';
  const insertion = `${prefix}${value}`;
  if (conversationRequest.value.length - (end - start) + insertion.length > 32_768) {
    setPersistentOperationFeedback(mediaToolStatus, translate('挿入後の依頼が32,768文字を超えるため、下書きは変更していません。')); return;
  }
  const previousDraft = conversationRequest.value;
  conversationRequest.setRangeText(insertion, start, end, 'end');
  recordDraftInputSource('media', previousDraft, start, insertion);
  conversationRequest.focus();
  mediaToolStatus.textContent = translate('確認済みの結果を依頼の下書きへ挿入しました。送信はしていません。');
});
mediaToolDiscard.addEventListener('click', () => {
  mediaToolResult.value = '';
  mediaToolInsert.disabled = true;
  mediaToolDiscard.disabled = true;
  mediaToolStatus.textContent = translate('メディア結果を破棄しました。');
});
window.addEventListener('pagehide', () => {
  capturedMicrophoneMedia = undefined;
  if (microphoneAdapter?.isRecording) void microphoneAdapter.stop().catch(() => undefined);
});

function selectedWebResultIds() {
  return [...webSearchResults.querySelectorAll('input[type="checkbox"]:checked')].map((input) => input.value);
}

function updateWebActions() {
  const selected = selectedWebResultIds();
  webResultsInsert.disabled = selected.length === 0;
  webPageRead.disabled = selected.length !== 1;
  webPageInsert.disabled = !currentWebPage;
}

function invalidateWebResearchOperation() {
  webResearchRequestRevision += 1;
  document.querySelector('#web-search-submit').disabled = false;
  updateWebActions();
}

function insertWebContext(text) {
  const start = conversationRequest.selectionStart ?? conversationRequest.value.length;
  const end = conversationRequest.selectionEnd ?? start;
  const prefix = start > 0 && !conversationRequest.value.slice(0, start).endsWith('\n') ? '\n\n' : '';
  const insertion = `${prefix}${text}`;
  if (conversationRequest.value.length - (end - start) + insertion.length > 32_768) {
    webResearchStatus.textContent = translate('挿入後の依頼が文字数上限を超えるため、下書きは変更していません。'); return;
  }
  const previousDraft = conversationRequest.value;
  conversationRequest.setRangeText(insertion, start, end, 'end');
  recordDraftInputSource('web', previousDraft, start, insertion);
  webResearchRequestRevision += 1;
  webSearchDialog.close('inserted');
  conversationRequest.focus();
  projectStatus.textContent = translate('未検証のWeb参考情報を依頼の下書きへ挿入しました。送信はしていません。');
}

try {
  const settings = await window.ataraxia.webResearch.getSettings();
  webSettingsEnabled.checked = settings.enabled;
  webSettingsEndpoint.value = settings.endpoint;
  webSettingsMaximumResults.value = String(settings.maximumResults);
} catch { setPersistentOperationFeedback(webSettingsStatus, translate('Web検索設定を読み込めませんでした。')); }

webSettingsForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!webSettingsForm.reportValidity()) return;
  const save = document.querySelector('#web-search-settings-save'); save.disabled = true;
  try {
    const settings = await window.ataraxia.webResearch.updateSettings({ enabled: webSettingsEnabled.checked,
      endpoint: webSettingsEndpoint.value, maximum_results: Number(webSettingsMaximumResults.value) });
    webSettingsEnabled.checked = settings.enabled; webSettingsEndpoint.value = settings.endpoint;
    webSettingsMaximumResults.value = String(settings.maximum_results);
    webSettingsStatus.textContent = translate('Web検索設定を保存しました。');
  } catch { setPersistentOperationFeedback(webSettingsStatus, translate('Web検索設定を保存できませんでした。endpointと結果数を確認してください。')); }
  finally { save.disabled = false; }
});

const webSearchSettingsOpen = document.querySelector('#web-search-settings-open');
webSearchSettingsOpen.addEventListener('click', () => {
  webSearchDialog.close();
  setPrimaryView('settings');
  selectSettingsPage('web-search', true);
});
webSearchOpen.addEventListener('click', async () => {
  if (!selectedSession) return;
  invalidateWebResearchOperation();
  const revision = webResearchRequestRevision;
  webSearchQuery.value = conversationRequest.value.trim().slice(0, 512);
  currentWebResults = []; currentWebPage = undefined; renderReactElements(webSearchResults, []);
  webPagePreview.textContent = ''; webResearchStatus.textContent = '';
  webSearchSettingsOpen.hidden = true;
  webSearchQuery.disabled = true;
  document.querySelector('#web-search-submit').disabled = true;
  webSearchDialog.showModal();
  try {
    const settings = await window.ataraxia.webResearch.getSettings();
    if (revision !== webResearchRequestRevision || !webSearchDialog.open) return;
    webSearchSettingsOpen.hidden = settings.enabled;
    webSearchQuery.disabled = !settings.enabled;
    document.querySelector('#web-search-submit').disabled = !settings.enabled;
    if (!settings.enabled) webResearchStatus.textContent = translate('Web検索設定を開き、有効化してendpointを保存してください。');
    else webSearchQuery.focus();
    updateWebActions();
  } catch {
    if (revision !== webResearchRequestRevision || !webSearchDialog.open) return;
    webSearchSettingsOpen.hidden = false;
    setPersistentOperationFeedback(webResearchStatus, translate('Web検索設定を読み込めませんでした。'));
  }
});

webSearchForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!webSearchForm.reportValidity()) return;
  const revision = ++webResearchRequestRevision;
  const button = document.querySelector('#web-search-submit'); button.disabled = true;
  webResearchStatus.textContent = translate('検索中です。'); currentWebResults = []; currentWebPage = undefined;
  renderReactElements(webSearchResults, []); webPagePreview.textContent = ''; updateWebActions();
  try {
    const results = await window.ataraxia.webResearch.search(webSearchQuery.value);
    if (revision !== webResearchRequestRevision || !webSearchDialog.open) return;
    currentWebResults = results;
    const rows = results.map((result) => ({
      id: result.id, description: formatUi`${result.title} — ${result.url}${result.published_date ? ` (${result.published_date})` : ''}${result.snippet ? `\n${result.snippet}` : ''}`,
    }));
    renderReactElements(webSearchResults, [reactRuntime.createElement(reactRuntime.CheckboxRows, { rows, onChange: updateWebActions })]);
    webResearchStatus.textContent = results.length ? formatUi`${results.length}件の未検証検索結果を取得しました。` : translate('検索結果がありません。');
  } catch {
    if (revision === webResearchRequestRevision && webSearchDialog.open) setPersistentOperationFeedback(webResearchStatus, translate('検索できませんでした。設定したSearXNG endpointと接続を確認してください。'));
  } finally {
    if (revision === webResearchRequestRevision && webSearchDialog.open) { button.disabled = false; updateWebActions(); }
  }
});

webPageRead.addEventListener('click', async () => {
  const selected = currentWebResults.find((item) => item.id === selectedWebResultIds()[0]);
  if (!selected) return;
  const revision = ++webResearchRequestRevision;
  webPageRead.disabled = true; webResearchStatus.textContent = translate('ページを読み込んでいます。');
  currentWebPage = undefined; webPagePreview.textContent = ''; updateWebActions();
  try {
    const page = await window.ataraxia.webResearch.readPage(selected.url);
    if (revision !== webResearchRequestRevision || !webSearchDialog.open) return;
    currentWebPage = page;
    webPagePreview.textContent = formatUi`${currentWebPage.title}\n${currentWebPage.url}\n\n${currentWebPage.text}`;
    webResearchStatus.textContent = translate('ページ本文を未検証の読み取り専用プレビューに表示しました。');
  } catch {
    if (revision === webResearchRequestRevision && webSearchDialog.open) setPersistentOperationFeedback(webResearchStatus, translate('ページを読めませんでした。公開HTTPSページか、応答内容を確認してください。'));
  } finally {
    if (revision === webResearchRequestRevision && webSearchDialog.open) updateWebActions();
  }
});

webResultsInsert.addEventListener('click', () => {
  try { insertWebContext(formatWebSearchContext(currentWebResults, selectedWebResultIds())); }
  catch { setPersistentOperationFeedback(webResearchStatus, translate('選択した検索結果を挿入できませんでした。')); }
});
webPageInsert.addEventListener('click', () => {
  try { if (currentWebPage) insertWebContext(formatWebPageContext(currentWebPage)); }
  catch { setPersistentOperationFeedback(webResearchStatus, translate('ページ本文を挿入できませんでした。下書きは変更していません。')); }
});
webSearchDialog.addEventListener('cancel', invalidateWebResearchOperation);
document.querySelector('#web-search-close').addEventListener('click', () => {
  invalidateWebResearchOperation();
  webSearchDialog.close('cancelled');
});

await loadGuiTheme();
const workspacePanels = connectWorkspacePanels({ document, window,
  translate,
  initial: (await window.ataraxia.configuration.get()).gui,
  defaultWidths: { sidebar: await window.ataraxia.configuration.getDefault('gui.sidebar_width'),
    details: await window.ataraxia.configuration.getDefault('gui.details_width') },
  openModel: () => { setPrimaryView('settings'); selectSettingsPage('model-connection', true); },
  saveSetting: (path, value) => window.ataraxia.configuration.set(path, value),
});
window.addEventListener('pagehide', workspacePanels.dispose, { once: true });
const disconnectWorkspaceMediaSettings = connectWorkspaceMediaSettings({ document, open: source => {
  setPrimaryView('settings'); selectSettingsPage('media-generation', false, source.closest('[data-settings-subpage]')?.dataset.settingsSubpage ?? 'environment');
  source.scrollIntoView({ block: 'center' }); source.focus();
} });
window.addEventListener('pagehide', disconnectWorkspaceMediaSettings, { once: true });
const commandTrigger = document.querySelector('#workspace-command-open');
const sessionAvailable = () => Boolean(selectedSession);
const libraryDialog = document.querySelector('#workspace-library');
const librarySearch = document.querySelector('#workspace-library-search');
const libraryProject = document.querySelector('#workspace-library-project');
const libraryList = document.querySelector('#workspace-library-list');
const libraryImportFile = document.querySelector('#workspace-library-import-file');
const libraryImportPreview = document.querySelector('#workspace-library-import-preview');
const libraryStatus = document.querySelector('#workspace-library-status');
let libraryImportDraft;
function clearLibraryImport() {
  libraryImportDraft = undefined; libraryImportPreview.hidden = true; libraryImportFile.value = '';
}
document.querySelector('#workspace-library-import').addEventListener('click', () => libraryImportFile.click());
document.querySelector('#workspace-library-import-cancel').addEventListener('click', clearLibraryImport);
libraryImportFile.addEventListener('change', async () => {
  const file = libraryImportFile.files[0], revision = libraryRevision, project = libraryProject.value;
  clearLibraryImport(); libraryStatus.textContent = '';
  if (!file) return;
  try {
    if (file.size > MAX_LIBRARY_SNAPSHOT_BYTES) throw new Error();
    const snapshot = parseLibrarySnapshot(new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer()));
    if (revision !== libraryRevision || !libraryDialog.open) return;
    if (!REVIEWABLE_LIBRARY_CATEGORIES.includes(snapshot.category)) throw new Error();
    const scoped = PROJECT_LIBRARY_CATEGORIES.includes(snapshot.category);
    if (scoped && !project) {
      libraryStatus.textContent = formatUiTranslation(localeData.targetLocale, 'workspace_library_import_project'); return;
    }
    libraryImportDraft = { snapshot, project: scoped ? project : undefined, revision };
    const label = libraryItems.find(item => item.id === snapshot.category)?.label ?? snapshot.category;
    document.querySelector('#workspace-library-import-summary').textContent = [translate(label) + '：' + (
      snapshot.scope.kind === 'project' ? `${snapshot.scope.name} → ${project}`
        : formatUiTranslation(localeData.targetLocale, snapshot.scope.kind === 'personal' ? 'workspace_library_import_personal' : 'workspace_library_import_global')),
      formatUiTranslation(localeData.targetLocale, snapshot.category === 'preset'
        ? 'workspace_library_preset_warning' : snapshot.category === 'roleplay'
          ? 'workspace_library_roleplay_warning' : 'workspace_library_import_warning')].join('。');
    libraryImportPreview.hidden = false;
  } catch {
    if (revision === libraryRevision && libraryDialog.open) libraryStatus.textContent = formatUiTranslation(localeData.targetLocale, 'workspace_library_import_failed');
  }
});
document.querySelector('#workspace-library-import-review').addEventListener('click', async () => {
  const draft = libraryImportDraft;
  if (!draft || draft.revision !== libraryRevision) return;
  const { snapshot: { category, entries }, project } = draft;
  libraryDialog.close('selected');
  try {
    if (category === 'common') await openCommonPromptEditor({ scope: 'project', projectName: project }, commandTrigger, entries[0]);
    else if (category === 'edit-prompt') await openPromptComponentEditor('project', project, commandTrigger, entries);
    else if (category === 'knowledge') await openKnowledgeNoteCatalog(project, commandTrigger, false, entries);
    else if (category === 'memory') await openPersonalMemoryManagement(commandTrigger, commandTrigger, entries);
    else if (category === 'profile') await openAgentProfileManagement(entries);
    else if (category === 'roleplay') roleplayUi.importLibrary(entries);
    else if (category === 'versions') await openPromptVersionManager('project', project, commandTrigger, entries);
    else if (category === 'preset') {
      const preview = await window.ataraxia.models.previewLibraryPresetImport(entries);
      if (preview.status === 'empty') {
        projectStatus.textContent = formatUiTranslation(localeData.targetLocale, 'workspace_library_preset_empty',
          preview.skipped_count, preview.builtin_skipped_count);
        return;
      }
      try {
        setPrimaryView('settings'); selectSettingsPage('generation', false, 'presets');
        modelParameterPresetImportReviewId = preview.review_id;
        modelParameterPresetImportReview.value = JSON.stringify(preview.presets, null, 2);
        modelParameterPresetImportMessage.textContent = formatUiTranslation(localeData.targetLocale, 'workspace_library_preset_review',
          preview.presets.length, preview.skipped_count, preview.builtin_skipped_count);
        modelParameterPresetImportDialog.showModal(); modelParameterPresetImportCancel.focus();
      } catch (error) {
        modelParameterPresetImportReviewId = '';
        await window.ataraxia.models.cancelParameterPresetImport(preview.review_id);
        throw error;
      }
    }
    else if (category === 'refinement') {
      await openRefinementManager(project, commandTrigger);
      if (refinementManagerTarget?.projectName === project && !refinementCatalog.disabled) refinementCatalog.value = JSON.stringify(entries, null, 2);
    } else if (category === 'quick') {
      const action = libraryProjectAction('quick');
      if (!action) throw new Error();
      action.click();
      const dialog = document.getElementById(`quick-request-manager-${project}`);
      const stage = quickRequestDraftStagers.get(dialog);
      if (!stage) throw new Error();
      await stage(entries);
    }
  } catch { reportProjectOperationFailure(formatUiTranslation(localeData.targetLocale, 'workspace_library_import_failed')); }
});
function libraryProjectAction(id) {
  const project = [...document.querySelectorAll('#project-list > li[data-project-name]')]
    .find(row => row.dataset.projectName === libraryProject.value);
  return project?.querySelector(`[data-project-menu-action="${id}"]`);
}
const libraryItems = [
  ...[['common', '共通プロンプトを編集'], ['edit-prompt', 'プロンプト部品を編集'], ['versions', '共通プロンプトの履歴'],
    ['quick', 'クイックリクエストを管理'], ['refinement', '改訂テンプレートを管理'], ['knowledge', '知識メモを編集']]
    .map(([id, label]) => ({ id, label, available: () => Boolean(libraryProjectAction(id)), run: () => libraryProjectAction(id)?.click() })),
  { id: 'memory', label: '個人メモリを管理', available: () => true, run: () => openPersonalMemoryManagement(commandTrigger) },
  { id: 'profile', label: '作業プロフィールを管理', available: () => true, run: () => agentProfileManageOpen.click() },
  { id: 'roleplay', label: 'ロールプレイ設定', available: () => true, run: () => { setPrimaryView('settings'); selectSettingsPage('roleplay'); } },
  { id: 'preset', label: '共有モデルパラメータプリセット', available: () => true,
    run: () => { setPrimaryView('settings'); selectSettingsPage('generation', false, 'presets'); modelParameterPresetSelect.focus(); } },
];
let libraryEntries = [], libraryRevision = 0;
function librarySources(projectName) {
  return [
    ['profile', () => window.ataraxia.agentProfiles.list().then(value => value.profiles)],
    ['preset', () => window.ataraxia.models.getParameterPresets().then(value => value.presets)],
    ['roleplay', () => window.ataraxia.roleplay.list()],
    ['memory', () => window.ataraxia.personalMemories.search({}).then(value => value.entries)],
    ...(projectName ? [
      ['common', () => window.ataraxia.promptVersions.getCommon({ scope: 'project', projectName }).then(value => [value])],
      ['quick', () => window.ataraxia.quickRequests.get(projectName)],
      ['refinement', () => window.ataraxia.responseRefinements.get(projectName)],
      ['edit-prompt', () => window.ataraxia.promptComponents.prepareEdit({ scope: 'project', target: projectName }).then(value => value.components)],
      ['versions', () => window.ataraxia.promptVersions.list({ scope: 'project', projectName })],
      ['knowledge', () => window.ataraxia.knowledgeNotes.prepareEdit(projectName).then(value => value.catalog.notes)],
    ] : []),
  ];
}
async function exportLibraryCatalog(category) {
  const projectName = libraryProject.value, revision = libraryRevision;
  const status = document.querySelector('#workspace-library-status');
  status.textContent = '';
  try {
    const source = librarySources(projectName).find(([id]) => id === category);
    if (!source) throw new Error();
    const entries = await source[1]();
    if (revision !== libraryRevision || !libraryDialog.open) return;
    const project = ['common', 'edit-prompt', 'versions', 'quick', 'refinement', 'knowledge'].includes(category) ? projectName : undefined;
    const result = await window.ataraxia.ui.exportLibraryJson({ category, project, entries });
    if (revision === libraryRevision && libraryDialog.open) status.textContent = formatUiTranslation(localeData.targetLocale,
      result.status === 'saved' ? 'workspace_library_export_saved' : 'workspace_library_export_cancelled');
  } catch {
    if (revision === libraryRevision && libraryDialog.open) status.textContent = formatUiTranslation(localeData.targetLocale, 'workspace_library_export_failed');
  }
}
async function loadLibraryEntries(revision) {
  const sources = librarySources(libraryProject.value).filter(([id]) => id !== 'common');
  await Promise.all(sources.map(async ([id, load]) => {
    try {
      const entries = await load();
      if (revision !== libraryRevision || !libraryDialog.open || !Array.isArray(entries)) return;
      for (const entry of entries) {
        const name = entry?.name ?? entry?.title ?? entry?.text?.slice(0, 80) ?? entry?.id;
        const key = ['id', 'name', 'title'].find(key => typeof entry?.[key] === 'string' && entry[key]);
        if (typeof name === 'string' && name.trim()) libraryEntries.push({ id, name, kind: id === 'roleplay' ? entry.kind : undefined,
          identity: key ? { key, value: entry[key] } : null });
      }
      renderLibrary();
    } catch { /* 読めない保存先の操作は既存の管理画面で確認できる。 */ }
  }));
}
function runLibraryItem(id) {
  if (id === 'roleplay') { setPrimaryView('settings'); selectSettingsPage('roleplay'); return; }
  libraryItems.find(item => item.id === id && item.available())?.run();
}
async function openLibraryDuplicate(category, id, project) {
  if (category === 'edit-prompt') return openPromptComponentEditor('project', project, commandTrigger, undefined, id);
  if (category === 'knowledge') return openKnowledgeNoteCatalog(project, commandTrigger, false, undefined, id);
  if (category === 'refinement') return openRefinementManager(project, commandTrigger, id);
  if (category === 'memory') return openPersonalMemoryManagement(commandTrigger, commandTrigger, undefined, id);
  if (category === 'profile') return openAgentProfileManagement(undefined, id);
  if (category === 'quick') {
    const action = libraryProjectAction('quick');
    if (!action) throw new Error('Quick request editor unavailable.');
    action.click();
    const dialog = document.getElementById('quick-request-manager-' + project);
    const stage = quickRequestDraftStagers.get(dialog);
    if (!stage || !await stage(undefined, id)) throw new Error('Quick request editor unavailable.');
  }
}
function addLibraryGuidance(button, category) {
  const guidance = LIBRARY_OPERATION_GUIDANCE[category];
  if (!guidance) return;
  const description = document.createElement('small');
  description.className = 'library-operation-guidance';
  description.textContent = translate(guidance);
  button.append(description);
}
function renderLibrary() {
  const query = librarySearch.value.trim().normalize('NFKC').toLocaleLowerCase();
  libraryList.replaceChildren();
  for (const item of libraryItems.filter(item => item.available() && (!query
      || `${item.id} ${item.label} ${translate(item.label)}`.normalize('NFKC').toLocaleLowerCase().includes(query)))) {
    const button = createUiButton(document, translate(item.label));
    button.dataset.libraryManager = item.id;
    addLibraryGuidance(button, item.id);
    button.addEventListener('click', () => { libraryDialog.close('selected'); item.run(); });
    libraryList.append(button);
    if (librarySources(libraryProject.value).some(([id]) => id === item.id)) {
      const exportButton = createUiButton(document, translate(item.label) + '：' + translate('JSONを書き出す'));
      exportButton.dataset.libraryExport = item.id;
      exportButton.addEventListener('click', () => void exportLibraryCatalog(item.id));
      libraryList.append(exportButton);
    }
  }
  for (const entry of libraryEntries.filter(entry => {
    const category = libraryItems.find(item => item.id === entry.id);
    return !query || [entry.name, entry.id, category?.label ?? '', translate(category?.label ?? '')]
      .join(' ').normalize('NFKC').toLocaleLowerCase().includes(query);
  })) {
    const category = libraryItems.find(item => item.id === entry.id);
    if (!category?.available()) continue;
    const kindLabel = entry.id === 'roleplay' && ['persona', 'character'].includes(entry.kind)
      ? translate(entry.kind === 'persona' ? 'ペルソナ' : 'キャラクター') : '';
    const button = createUiButton(document, entry.name + '（' + [translate(category.label), kindLabel].filter(Boolean).join('、') + '）');
    addLibraryGuidance(button, entry.id);
    button.dataset.libraryEntryCategory = entry.id;
    if (entry.identity) button.dataset.libraryEntryIdentity = entry.identity.value;
    button.addEventListener('click', () => {
      libraryDialog.close('selected');
      if (entry.id === 'roleplay' && entry.identity?.key === 'id') {
        void roleplayUi.openProfile(entry.kind, entry.identity.value).then(opened => {
          if (!opened) reportProjectOperationFailure(translate('操作を完了できませんでした。'));
        }).catch(() => { reportProjectOperationFailure(translate('操作を完了できませんでした。')); });
        return;
      }
      runLibraryItem(entry.id);
      void focusLibraryEntry(document, { category: entry.id, identity: entry.identity });
    });
    libraryList.append(button);
    if (entry.id === 'roleplay' && entry.identity?.key === 'id' && ['persona', 'character'].includes(entry.kind)) {
      const duplicate = createUiButton(document, entry.name + '：' + translate('複製') + '（' + kindLabel + '）');
      duplicate.dataset.libraryDuplicate = entry.identity.value;
      duplicate.addEventListener('click', () => {
        libraryDialog.close('selected');
        void roleplayUi.openProfile(entry.kind, entry.identity.value, { duplicate: true }).then(opened => {
          if (!opened) reportProjectOperationFailure(translate('操作を完了できませんでした。'));
        }).catch(() => { reportProjectOperationFailure(translate('操作を完了できませんでした。')); });
      });
      libraryList.append(duplicate);
    }
    if (['edit-prompt', 'knowledge', 'quick', 'refinement', 'memory', 'profile'].includes(entry.id) && entry.identity?.key === 'id') {
      const duplicate = createUiButton(document, entry.name + '：' + translate('複製') + '（' + translate(category.label) + '）');
      duplicate.dataset.libraryDuplicate = entry.identity.value;
      duplicate.addEventListener('click', () => {
        const project = libraryProject.value;
        libraryDialog.close('selected');
        void openLibraryDuplicate(entry.id, entry.identity.value, project)
          .catch(() => { reportProjectOperationFailure(translate('操作を完了できませんでした。')); });
      });
      libraryList.append(duplicate);
    }
  }
}
librarySearch.addEventListener('input', renderLibrary);
libraryProject.addEventListener('change', () => {
  clearLibraryImport(); libraryStatus.textContent = '';
  libraryEntries = [];
  const revision = ++libraryRevision;
  renderLibrary();
  void loadLibraryEntries(revision);
});
document.querySelector('#workspace-library-close').addEventListener('click', () => libraryDialog.close('cancel'));
function openWorkspaceLibrary() {
  librarySearch.value = ''; libraryEntries = []; const revision = ++libraryRevision;
  document.querySelector('#workspace-library-status').textContent = '';
  libraryProject.replaceChildren();
  const empty = document.createElement('option');
  empty.value = ''; empty.textContent = translate('プロジェクトを選択'); libraryProject.append(empty);
  for (const row of document.querySelectorAll('#project-list > li[data-project-name]')) {
    const option = document.createElement('option');
    option.value = row.dataset.projectName; option.textContent = row.dataset.projectName; libraryProject.append(option);
  }
  libraryProject.value = selectedSession?.projectName ?? '';
  renderLibrary(); libraryDialog.showModal(); librarySearch.focus(); void loadLibraryEntries(revision);
}
libraryDialog.addEventListener('close', () => {
  // 閉じる通知の配送前に再度開かれた場合は、新しい一覧の読込を無効にしない。
  if (libraryDialog.open) return;
  libraryRevision++; libraryEntries = []; clearLibraryImport();
});
const commandList = [
  { id: 'library', label: translate('ライブラリ'), keywords: ['ライブラリ', 'library'], available: () => true, run: openWorkspaceLibrary },
  { id: 'goal', label: translate('セッション目標'), keywords: ['目標', 'goal'], available: sessionAvailable,
    run: () => sessionGoalUi.open(selectedSession.projectName, selectedSession.id, commandTrigger) },
  { id: 'permissions', label: translate('エージェント権限'), keywords: ['権限', 'permission'], available: sessionAvailable,
    run: () => agentPermissionUi.open({ level: 'session', project: selectedSession.projectName, session: selectedSession.id }, commandTrigger) },
  { id: 'model', label: translate('モデル'), keywords: ['モデル', 'model'], available: () => true,
    run: () => document.querySelector('#composer-model-settings').click() },
  { id: 'memory', label: translate('個人メモリを管理'), keywords: ['メモリ', 'memory'], available: sessionAvailable,
    run: () => openPersonalMemoryManagement(commandTrigger) },
  { id: 'summary', label: translate('セッション要約'), keywords: ['要約', 'summary'], available: sessionAvailable,
    run: () => openSessionSummary(selectedSession.projectName, selectedSession, commandTrigger) },
  { id: 'export', label: translate('会話を書き出す'), keywords: ['書き出し', 'export'], available: sessionAvailable,
    run: () => { workspacePanels.revealSidebar();
      [...document.querySelectorAll('[data-session-actions-trigger]')].find(button => button.dataset.sessionActionsTrigger === selectedSession.id)?.click(); } },
  { id: 'settings', label: translate('設定'), keywords: ['設定', 'settings'], available: () => true,
    run: () => setPrimaryView('settings') },
];
const workspacePalette = connectWorkspaceCommandPalette({ document, commands: commandList,
  shortcut: (await window.ataraxia.configuration.get()).gui.palette_shortcut,
  saveShortcut: value => window.ataraxia.configuration.set('gui.palette_shortcut', value) });
const structuredStateUi = createStructuredStateUi({ document, api: window.ataraxia.structuredState, translate });
void structuredStateUi.mountCatalog(document.querySelector('#structured-state-editor'))
  .catch(() => reportProjectOperationFailure(translate('操作を完了できませんでした。')));
const roleplayUi = connectRoleplayUi({ document, api: window.ataraxia.roleplay, translate, reactRuntime,
  onProfilesChanged: () => { if (selectedSession) void refreshConversationRoleplayIcons(selectedSession.projectName, selectedSession.id); },
  onSelectionChanged: (project, session) => {
    if (selectedSession?.projectName === project && selectedSession?.id === session) void refreshConversationRoleplayIcons(project, session);
  } });
window.addEventListener('pagehide', () => roleplayUi.dispose(), { once: true });
const disposeGuiBackground = await connectGuiBackground({ document, api: window.ataraxia.guiBackground, translate, reactRuntime,
  openDirectory: openRelatedDirectory,
  getContext: () => selectedSession ? { project: selectedSession.projectName, session: selectedSession.id } : {} });
const stopVisualAssetRefresh = window.ataraxia.conversationMedia.onChanged(() => {
  document.dispatchEvent(new Event('gui-background-context-changed'));
  void roleplayUi.refresh().catch(() => {});
  if (selectedSession) void refreshConversationRoleplayIcons(selectedSession.projectName, selectedSession.id);
});
window.addEventListener('pagehide', stopVisualAssetRefresh, { once: true });
window.addEventListener('pagehide', disposeGuiBackground, { once: true });
await refreshProjects();
await loadCommandPolicy();
await loadModelSettings();
const mcpSettingsEditor = connectTextCatalogEditor({
  json: document.querySelector('#mcp-settings-json'), kind: 'mcp', translate,
});
const openApiSettingsEditor = connectTextCatalogEditor({
  json: document.querySelector('#openapi-settings-json'), kind: 'openapi', translate,
});
const disposeMcpUi = await initializeMcpSettingsUi(document, window.ataraxia, localizedUi.translate, reactRuntime, mcpSettingsEditor);
const disposeOpenApiUi = await initializeOpenApiUi(document, window.ataraxia, localizedUi.translate, reactRuntime, openApiSettingsEditor);
initializeLanWebUi(document, window.ataraxia.lanWeb, localizedUi.translate, message => operationToast.notify(message),
  key => formatUiTranslation(localeData.targetLocale, key));
const capacityNumberFormat = new Intl.NumberFormat(localeData.language, { maximumFractionDigits: 2 });
const mediaCapacityCheck = document.querySelector('#media-capacity-check');
const mediaCapacityUi = connectMediaCapacityDiagnostics({
  button: mediaCapacityCheck, list: document.querySelector('#media-capacity-results'), document,
  getIdentity: () => selectedSession ? { projectName: selectedSession.projectName, sessionId: selectedSession.id } : null,
  read: identity => identity ? window.ataraxia.diagnostics.getSessionMediaCapacity(identity.projectName, identity.sessionId)
    : window.ataraxia.diagnostics.getMediaCapacity(),
  format: (key, ...args) => formatUiTranslation(localeData.targetLocale, key, ...args),
  formatBytes: value => capacityNumberFormat.format(value / 1024 ** 3) + ' GiB'
});
mediaCapacityCheck.addEventListener('click', () => { void mediaCapacityUi.refresh(); });
window.addEventListener('pagehide', mediaCapacityUi.dispose, { once: true });
const managedMediaUi = connectManagedMediaAssets({
  document, api: window.ataraxia.managedMediaAssets,
  format: (key, ...args) => formatUiTranslation(localeData.targetLocale, key, ...args)
});
window.addEventListener('pagehide', managedMediaUi.dispose, { once: true });
const mediaCatalogUi = connectMediaModelCatalog({ document, api: window.ataraxia.mediaModels, assets: window.ataraxia.managedMediaAssets,
  format: (key, ...args) => formatUiTranslation(localeData.targetLocale, key, ...args) });
const disposeLocalModelImport = connectLocalModelImport({ document, api: window.ataraxia.localModelImport, translate,
  async onImported() {
    const settings = await window.ataraxia.models.getSettings();
    modelSettingsSnapshot = settings;
    renderModelDirectories(settings);
    await refreshKoboldCppModelInventory(settings);
    document.querySelector('#media-model-refresh')?.click();
  } });
window.addEventListener('pagehide', disposeLocalModelImport, { once: true });
const initialSetupUi = connectInitialSetup({ document, api: window.ataraxia,
  notify: message => operationToast.notify(message),
  translate: key => formatUiTranslation(localeData.targetLocale, key),
  onConfigured: async mode => {
    const settings = await window.ataraxia.models.getSettings();
    if (mode === 'features') {
      modelSettingsSnapshot = settings;
      renderModelDirectories(settings);
      renderModelSelectionStatuses(settings);
    } else renderModelSettings(settings);
    await refreshKoboldCppModelInventory(settings);
  } });
window.addEventListener('pagehide', initialSetupUi.dispose, { once: true });
const textModelUi = connectTextModelAcquisition({ document, api: window.ataraxia.textModels,
  format: key => formatUiTranslation(localeData.targetLocale, key),
  onInstalled: () => refreshKoboldCppModelInventory(modelSettingsSnapshot, 'main') });
const mediaModelAcquisitionUi = connectMediaModelAcquisition({ document, api: window.ataraxia.managedMediaAssets,
  format: (key, ...args) => formatUiTranslation(localeData.targetLocale, key, ...args),
  onInstalled: async () => {
    const settings = await window.ataraxia.models.getSettings();
    modelSettingsSnapshot = settings; renderModelDirectories(settings); renderModelSelectionStatuses(settings);
    await refreshKoboldCppModelInventory(settings);
  } });
window.addEventListener('pagehide', mediaModelAcquisitionUi.dispose, { once: true });
window.addEventListener('pagehide', textModelUi.dispose, { once: true });
window.addEventListener('pagehide', mediaCatalogUi.dispose, { once: true });
const generatedImagesUi = connectGeneratedImages({ document, api: window.ataraxia.generatedImages, models: window.ataraxia.mediaModels,
  getCommonPrompts: async kind => (await window.ataraxia.configuration.get()).media_common_prompts?.[kind] ?? {},
  onRevoke: () => mediaGalleryUi.invalidate(),
  getOriginSession: scopedContext,
  attachToConversation: async imageId => {
    if (!selectedSession || attachmentSelectionBusy) throw new Error('会話を選択してください。');
    if (!await pickConversationAttachments(imageId)) throw new Error('画像を添付できませんでした。');
    setPrimaryView('conversation');
  },
  format: (key, ...args) => formatUiTranslation(localeData.targetLocale, key, ...args) });
window.addEventListener('pagehide', generatedImagesUi.dispose, { once: true });
const speechUi = connectSpeechGeneration({ document, api: window.ataraxia.speech, getOriginSession: scopedContext,
  format: key => formatUiTranslation(localeData.targetLocale, key) });
const audioMixUi = connectAudioMixing({ document, api: window.ataraxia.audioMix, getOriginSession: scopedContext,
  format: key => formatUiTranslation(localeData.targetLocale, key) });
const audioGalleryUi = connectAudioGallery({ document, api: window.ataraxia.audioGallery,
  onRevoke: () => mediaGalleryUi.invalidate(),
  addToMix: audioMixUi.addGallery, forgetFromMix: audioMixUi.forgetGallery,
  reuseRecipe: recipe => recipe.kind === 'music' ? musicUi.restoreRecipe(recipe)
    : recipe.kind === 'speech' ? speechUi.restoreRecipe(recipe)
    : recipe.kind === 'effect' ? soundEffectUi.restoreRecipe(recipe.settings) : audioMixUi.restoreRecipe(recipe),
  format: key => formatUiTranslation(localeData.targetLocale, key) });
window.addEventListener('pagehide', audioGalleryUi.dispose, { once: true });
const musicUi = connectMusic({ document, api: window.ataraxia.music, getOriginSession: scopedContext,
  format: (key, ...args) => formatUiTranslation(localeData.targetLocale, key, ...args) });
window.addEventListener('pagehide', musicUi, { once: true });
const soundEffectUi = connectSoundEffect({ document, api: window.ataraxia.audioMix, getOriginSession: scopedContext,
  format: (key, ...args) => formatUiTranslation(localeData.targetLocale, key, ...args) });
window.addEventListener('pagehide', soundEffectUi.dispose, { once: true });
const videoEditUi = connectVideoEditing({ document, api: window.ataraxia.videoEdit,
  getOriginSession: scopedContext,
  onRevoke: () => mediaGalleryUi.invalidate(),
  format: key => formatUiTranslation(localeData.targetLocale, key) });
const disposeMixedMediaGoal = connectMixedMediaGoal({ document, api: window.ataraxia.mixedMediaGoal,
  format: key => formatUiTranslation(localeData.targetLocale, key) });
window.addEventListener('pagehide', disposeMixedMediaGoal, { once: true });
const disposeAgentMedia = connectAgentMedia({ document, api: window.ataraxia.agentMedia,
  getOriginSession: scopedContext,
  listModels: window.ataraxia.mediaModels.list,
  format: key => formatUiTranslation(localeData.targetLocale, key) });
window.addEventListener('pagehide', disposeAgentMedia, { once: true });
const disposeConversationMedia = connectConversationGeneratedMedia({ document, getContext: scopedContext,
  changes: window.ataraxia.conversationMedia, images: window.ataraxia.generatedImages,
  videos: { ...window.ataraxia.videoEdit, list: window.ataraxia.conversationMedia.listVideos },
  audio: { ...window.ataraxia.audioGallery, list: window.ataraxia.conversationMedia.listAudio },
  format: key => formatUiTranslation(localeData.targetLocale, key) });
window.addEventListener('pagehide', disposeConversationMedia, { once: true });
const disposeRemoteMedia = connectRemoteMedia({ document, api: window.ataraxia.remoteMedia,
  format: key => formatUiTranslation(localeData.targetLocale, key) });
window.addEventListener('pagehide', disposeRemoteMedia, { once: true });
const disposeMediaComposition = connectMediaComposition({ document, api: window.ataraxia.mediaComposition,
  getSceneRequest: generatedImagesUi.sceneRequest, generateScene: window.ataraxia.generatedImages.generateScene,
  cancelScene: window.ataraxia.generatedImages.cancelScene,
  getOriginSession: scopedContext, format: key => formatUiTranslation(localeData.targetLocale, key) });
window.addEventListener('pagehide', disposeMediaComposition, { once: true });
const disposeVideoGeneration = connectVideoGeneration({ document, api: window.ataraxia.videoGeneration,
  getCommonPrompts: async kind => (await window.ataraxia.configuration.get()).media_common_prompts?.[kind] ?? {},
  listModels: window.ataraxia.mediaModels.list,
  getOriginSession: scopedContext, format: key => formatUiTranslation(localeData.targetLocale, key) });
window.addEventListener('pagehide', disposeVideoGeneration, { once: true });
const mediaGalleryUi = connectMediaGallery({ document, exportApi: window.ataraxia.mediaComposition, apis: {
  images: { list: window.ataraxia.generatedImages.list, favorite: window.ataraxia.generatedImages.setFavorite,
    thumbnail: window.ataraxia.generatedImages.thumbnail },
  videos: window.ataraxia.videoEdit, audio: window.ataraxia.audioGallery
}, open: entry => entry.type === 'image' ? generatedImagesUi.focusRecord(entry.id)
  : entry.type === 'video' ? videoEditUi.focusRecord(entry.id) : audioGalleryUi.focusRecord(entry.id),
  format: key => formatUiTranslation(localeData.targetLocale, key) });
window.addEventListener('pagehide', mediaGalleryUi.dispose, { once: true });
window.addEventListener('pagehide', videoEditUi.dispose, { once: true });
window.addEventListener('pagehide', audioMixUi.dispose, { once: true });
window.addEventListener('pagehide', speechUi.dispose, { once: true });
const workflowCatalogUi = connectImageWorkflowCatalog({ document,
  api: { list: window.ataraxia.generatedImages.workflows, save: window.ataraxia.generatedImages.saveWorkflow,
    inspect: window.ataraxia.generatedImages.inspectWorkflow, loadFile: window.ataraxia.generatedImages.importWorkflow },
  format: (key, ...args) => formatUiTranslation(localeData.targetLocale, key, ...args) });
window.addEventListener('pagehide', workflowCatalogUi.dispose, { once: true });
window.addEventListener('pagehide', () => { disposeMcpUi(); disposeOpenApiUi(); }, { once: true });
const modelAvailabilityMonitor = createModelAvailabilityMonitor({
  check: () => window.ataraxia.models.isAvailable(),
  onChecked: () => { modelAvailabilityChecked = true; updateRequestQueuePresentation(); },
  onChange: (available) => {
    modelAvailable = available;
    updateRequestQueuePresentation();
    temporarySessionView?.refreshAvailability();
    void refreshReporterContinuationAvailability();
  },
});
refreshModelAvailability = (invalidate = false) => modelAvailabilityMonitor.refresh(invalidate);
window.addEventListener('pagehide', () => modelAvailabilityMonitor.dispose(), { once: true });
await refreshModelAvailability();
markRendererUiReady();
