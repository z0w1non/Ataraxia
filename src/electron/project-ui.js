import { applyGuiTheme } from './gui-theme-renderer.js';
import { convertNarrationText } from '../domain/narration.js';
import { connectGuiThemeSelection } from './gui-theme-selection.js';
import { applyGuiPanelSurface } from './gui-panel-surface.js';
import { connectGuiBackground } from './gui-background-ui.js';
import { connectFirstUseGuide } from './first-use-guide.js';
import { connectSettingsChangeReview } from './settings-change-review.js';
import { connectRoleplayUi } from './roleplay-ui.js';
import { createUiControlElement } from './ui-control-catalog.js';
import { openRagSettingsDialog } from './rag-settings-dialog.js';
import { getSessionBranchTree } from '../domain/session-branch-navigation.js';
import { getConversationReadingLayout } from './conversation-layout.js';
import { createChromiumNarrationAdapter } from './narration-renderer.js';
import { connectSearchableLanguageSelect, initializeLanguageSelection } from './language-selection.js';
import { createTemporaryChatState, createTemporaryChatStateFromConversation } from '../domain/temporary-chat.js';
import { initializeMcpSettingsUi } from './mcp-ui.js';
import { initializeOpenApiUi } from './openapi-ui.js';
import { formatWebPageContext, formatWebSearchContext } from '../domain/web-research-context.js';
import { createChromiumMicrophoneAdapter } from './chromium-microphone-adapter.js';
import { connectSettingsSearch, connectSettingsSearchInset, scheduleSettingsFrame } from './settings-search.js';
import { connectSessionSearchInput } from './session-search-input.js';
import { connectExpandedComposer } from './expanded-composer.js';
import { createConversationQuoteInsertion, resolveConversationQuoteSelection } from '../domain/conversation-quote.js';
import { connectDialogFocusReturn, DIALOG_FOCUS_RELEASE_DELAY_MS } from './dialog-focus-return.js';
import { inspectDialogTextLayout } from './gui-smoke-dialog-text-layout.js';
import { createSessionHistoryLoader } from './session-history-loader.js';
import { renderSessionBranchMapList } from './session-branch-map-renderer.js';
import { setSessionWorkflowIndicator } from './session-workflow-indicator.js';
import { completePromptAutocompleteReview } from '../domain/prompt-autocomplete.js';
import { formatSnapshotCapacityFailure, formatSnapshotManagementFailure } from '../presentation/snapshot-capacity-status.js';
import { extractMarkdownCodeBlocks } from '../domain/markdown-code-copy.js';
import { resolveWindowShortcut, shouldSuppressWindowShortcut } from '../domain/keyboard-shortcuts.js';
import { executeWindowShortcut } from '../application/window-shortcut-application.js';
import { handleComposerKeyboardShortcut } from './composer-keyboard-shortcut.js';
import { getSavedResponseComparison } from './saved-response-comparison.js';
import { getEmojiCategories, insertCatalogEmoji } from '../domain/emoji-picker.js';
import { connectEmojiPickerDialog } from './emoji-picker-dialog.js';
import { createLocalizedTemplateTag, localizeStaticDocument, resolveUiTranslationKeys, formatUiTranslation } from './ui-localization.js';
import { formatSessionSearchStatus } from './session-search-status.js';
import { setSessionSearchResultsBusy } from './session-search-results-state.js';
import { createSessionDraftStore } from './session-draft-store.js';
import { createRequestQueueApplication } from '../application/request-queue-application.js';
import { connectTextComparisonDialog } from './text-comparison-dialog.js';
import { connectSessionHoverPreview } from './session-hover-preview.js';
import { connectProjectAccordion } from './project-accordion.js';
import { connectSessionSelectionMenu } from './session-selection-menu.js';
import { resolveSessionSubmenuPosition, resolveContextMenuPosition, resolveAnchoredContextMenuPosition } from './session-submenu-position.js';
import { appendPendingConversationRequest, appendPendingWorkflowDetails, getConversationDisplayPage, renderConversationEntries, renderPendingWorkflowProgress, setConversationNarrationState } from './conversation-entry-renderer.js';
import { connectConversationLatestAction } from './conversation-latest-action.js';
import { createModelParameterFields } from './model-parameter-fields.js';
import { createModelParameterEditorState } from './model-parameter-editor-state.js';
import { renderMarkdown } from './markdown-renderer.js';
import { createTooltipOwnership, initializeTooltipLayer } from './tooltip-layer.js';
import { initializeControlAccessibility } from './control-accessibility.js';
import { initializeOperationToast } from './operation-toast.js';

if (window.ataraxiaGuiSmoke) {
  window.__ataraxiaGuiSmokeRenderMarkdown = (source) => {
    const container = document.createElement('div');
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
const tooltipOwnership = createTooltipOwnership();
initializeTooltipLayer(document, window, tooltipOwnership);
initializeControlAccessibility(document, window, localeData.language);
const modelParameterFields = createModelParameterFields({ document,
  grid: document.querySelector('#model-parameter-grid'),
  stopInput: document.querySelector('#model-parameter-stop'), translate, messages: localeData.sourceLocale });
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
const projectSidebar = document.querySelector('#project-sidebar');
const guiThemeSelect = document.querySelector('#gui-theme-select');
const projectNameInput = document.querySelector('#project-name');
const projectStatus = document.querySelector('#project-status');
initializeOperationToast(projectStatus, window, {
  container: document.querySelector('#operation-toast-container'), copyButton: document.querySelector('#operation-toast-copy'),
  writeClipboard: (text) => window.ataraxia.ui.copyStatus(text),
  onCopyError: () => { projectStatus.textContent = translate('ステータスをコピーできませんでした。'); },
});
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
const agentProfileImportSummary = document.querySelector('#agent-profile-import-summary');
const agentProfileImportStatus = document.querySelector('#agent-profile-import-status');
const agentProfileImportCancel = document.querySelector('#agent-profile-import-cancel');
const agentProfileImportSave = document.querySelector('#agent-profile-import-save');
const projectSessionSearch = document.querySelector('#project-session-search');
const projectSessionSearchStatus = document.querySelector('#project-session-search-status');
const guiFontScale = document.querySelector('#gui-font-scale');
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
  refreshScrollInset: settingsSearchInset.refresh,
  input: document.querySelector('#settings-search'),
  status: document.querySelector('#settings-search-status'),
  groups: {
    general: document.querySelector('#display-settings-details'),
    background: document.querySelector('#background-settings-details'),
    application: document.querySelector('#settings-page-application'),
    model: document.querySelector('#model-settings-details'),
    generation: document.querySelector('#model-generation-settings-details'),
    'model-profile': document.querySelector('#model-profile-manager'),
    tools: document.querySelector('#mcp-settings-details'),
    command: document.querySelector('#command-policy-details'),
    openapi: document.querySelector('#openapi-settings-details'),
    'web-search': document.querySelector('#web-search-settings-details'),
  },
  targets: Object.fromEntries([...['gui-background-add-folder', 'gui-theme-select', 'gui-font-scale', 'gui-conversation-width', 'koboldcpp-build-request', 'model-profile-select',
    'model-profile-host', 'model-profile-port', 'model-profile-protocol', 'model-profile-name', 'model-profile-model-id',
    'model-profile-generate-path', 'model-profile-token-path', 'model-profile-embedding-id', 'model-profile-embedding-path',
    'model-profile-test-connection', 'mcp-prompts-open', 'mcp-resources-open', 'command-policy-json',
    'openapi-server-select', 'openapi-credential-scheme', 'openapi-credential-secret', 'openapi-operation-arguments']
    .map((id) => [id, document.getElementById(id)]),
    ...[...document.querySelectorAll('[data-config-path]')].map((control) => [control.id, control])]),
  scrollContainer: document.scrollingElement,
  getNavigationState: () => document.querySelector('#settings-navigation [aria-selected="true"]')?.dataset.settingsPage ?? null,
  restoreNavigationState: (page) => { if (page) selectSettingsPage(page); },
  requestFrame: (callback) => scheduleSettingsFrame(callback, {
    requestFrame: (run) => window.requestAnimationFrame(run),
    schedule: (run, delay) => window.setTimeout(run, delay),
    cancel: (timer) => window.clearTimeout(timer),
  }),
  translate: localizedUi.translate,
  reduceMotion: () => guiDisplaySettings.reduceMotion,
  onGroupSelected: (group) => {
    if (group === 'application') document.querySelectorAll('#settings-page-application details').forEach((details) => { details.open = true; });
    selectSettingsPage(({ general: 'display', background: 'background', application: 'application', model: 'model-connection', generation: 'generation', 'model-profile': 'model-connection',
    tools: 'mcp', command: 'command-policy', openapi: 'openapi', 'web-search': 'web-search' })[group] ?? 'display');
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
const conversationImportChoiceOptions = document.querySelector('#conversation-import-choice-options');
const conversationImportChoiceStatus = document.querySelector('#conversation-import-choice-status');
const conversationImportChoiceCancel = document.querySelector('#conversation-import-choice-cancel');
const promptComponentImportDialog = document.querySelector('#prompt-component-import-dialog');
const promptComponentImportForm = document.querySelector('#prompt-component-import-form');
const promptComponentImportJson = document.querySelector('#prompt-component-import-json');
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
const modelProfileManageSelect = document.querySelector('#model-profile-manage-select');
const modelProfileName = document.querySelector('#model-profile-name');
const modelProfileHost = document.querySelector('#model-profile-host');
const modelProfilePort = document.querySelector('#model-profile-port');
const modelProfileProtocol = document.querySelector('#model-profile-protocol');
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
for (const category of getEmojiCategories()) {
  const group = document.createElement('section');
  group.className = 'emoji-picker-category';
  const heading = document.createElement('h4');
  heading.textContent = emojiCategoryLabels[category.label_key] ?? category.label_key;
  const options = document.createElement('div');
  options.className = 'emoji-picker-options';
  for (const emoji of category.emojis) {
    const option = createUiControlElement(document, 'button');
    option.type = 'button';
    option.dataset.emoji = emoji;
    option.textContent = emoji;
    option.setAttribute('aria-label', emoji);
    option.addEventListener('click', () => {
      try {
        const insertion = insertCatalogEmoji(conversationRequest.value, emoji,
          conversationRequest.selectionStart, conversationRequest.selectionEnd - conversationRequest.selectionStart);
        conversationRequest.value = insertion.text;
        conversationRequest.dispatchEvent(new Event('input', { bubbles: true }));
        emojiPickerDialog.close('inserted');
        conversationRequest.focus();
        conversationRequest.setSelectionRange(insertion.selection_start, insertion.selection_start + insertion.selection_length);
      } catch {
        projectStatus.textContent = translate('絵文字を依頼欄へ挿入できませんでした。');
      }
    });
    options.append(option);
  }
  group.append(heading, options);
  emojiPickerCategories.append(group);
}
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
connectTextComparisonDialog({ document, draft: conversationRequest, openButton: textComparisonButton,
  dialog: textComparisonDialog, proposalEditor: document.querySelector('#text-comparison-proposal'),
  compareButton: document.querySelector('#text-comparison-run'), applyButton: document.querySelector('#text-comparison-apply'),
  closeButton: document.querySelector('#text-comparison-close'), status: document.querySelector('#text-comparison-status'),
  originalResult: document.querySelector('#text-comparison-original-result'),
  proposedResult: document.querySelector('#text-comparison-proposed-result'), translate });
const conversationSubmit = document.querySelector('#conversation-submit');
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
document.querySelector('#media-tools-close').addEventListener('click', () => {
  invalidateWorkspaceMediaOperation(); mediaToolsDialog.close();
});
mediaToolsDialog.addEventListener('cancel', invalidateWorkspaceMediaOperation);
mediaToolsDialog.addEventListener('close', () => {
  if (!mediaToolsDialog.open) invalidateWorkspaceMediaOperation();
  if (!mediaToolsOpen.disabled && mediaToolsOpen.isConnected) mediaToolsOpen.focus();
});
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
    connectSearchableLanguageSelect(select, translate('一覧から言語を選択してください。'))]),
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
const temporaryChatDialog = document.querySelector('#temporary-chat-dialog');
const temporaryChatTitle = document.querySelector('#temporary-chat-title');
const temporaryChatNotice = document.querySelector('#temporary-chat-notice');
const temporaryChatMessages = document.querySelector('#temporary-chat-messages');
const temporaryChatForm = document.querySelector('#temporary-chat-form');
const temporaryChatRequest = document.querySelector('#temporary-chat-request');
const temporaryChatStatus = document.querySelector('#temporary-chat-status');
const temporaryChatSend = document.querySelector('#temporary-chat-send');
const temporaryChatClose = document.querySelector('#temporary-chat-close');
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
  relatedConversationSearchResults.replaceChildren();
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
    projectStatus.textContent = translate('セッション要約を読み込めませんでした。');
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
    if (sessionSummaryDialog.open && revision === sessionSummaryRevision) sessionSummaryStatus.textContent = translate('セッション要約を生成できませんでした。');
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
  } catch { sessionSummaryStatus.textContent = translate('セッション要約を保存できませんでした。'); }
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
    projectStatus.textContent = translate('セッション要約を復元できませんでした。');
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
  relatedConversationSearchResults.replaceChildren();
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
    for (const entry of result.results) {
      const item = document.createElement('li');
      const time = document.createElement('small');
      const parsed = Date.parse(entry.timestamp);
      time.textContent = formatUi`${Number.isFinite(parsed) ? new Date(parsed).toLocaleString() : translate('日時不明')} · ${(entry.similarity * 100).toFixed(0)}%`;
      const body = document.createElement('p');
      body.textContent = entry.body;
      item.append(time, body);
      relatedConversationSearchResults.append(item);
    }
    relatedConversationSearchStatus.textContent = formatUi`関連する会話 ${result.results.length} 件。結果は依頼や会話履歴に追加・保存されません。`;
  } catch {
    if (relatedConversationSearchDialog.open && revision === relatedConversationSearchRevision) {
      relatedConversationSearchStatus.textContent = translate('関連する会話を検索できませんでした。ローカルEmbedding接続を確認してください。');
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
  document.querySelector('#message-translation-languages'), localeData.language);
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
const commandApprovalSave = document.querySelector('#command-approval-save');
const commandApprovalStatus = document.querySelector('#command-approval-status');
const commandPolicyForm = document.querySelector('#command-policy-form');
const commandPolicyJson = document.querySelector('#command-policy-json');
const commandPolicySave = document.querySelector('#command-policy-save');
const commandPolicyStatus = document.querySelector('#command-policy-status');
let selectedSession;
let firstUseGuide;
let guideProjectCount;
function syncFirstUseGuide() {
  if (guideProjectCount !== undefined) firstUseGuide?.update({ projectCount: guideProjectCount, hasSession: Boolean(selectedSession) });
}
let sessionSelectionRevision = 0;
let commandApprovalRefreshRevision = 0;
let commandApprovalTarget;
const activeWorkflowSessionKeys = new Set();
const activeWorkflowOperations = new Map();
const activeWorkflowSubmittedBodies = new Map();
window.ataraxia.conversation.onWorkflowProgress((progress) => {
  const match = [...activeWorkflowOperations.entries()].find(([, operation]) => operation.id === progress.operationId);
  if (!match || !['running', 'complete', 'failed', 'cancelled'].includes(progress.status)) return;
  const [key, operation] = match;
  if (progress.phase === 'DirectReport') operation.direct = true;
  const previous = operation.progress.at(-1);
  if (previous?.status === 'running' && previous.phase === progress.phase) {
    operation.progress[operation.progress.length - 1] = progress;
  } else {
    operation.progress.push(progress);
  }
  if (selectedSession && key === sessionKey(selectedSession)) {
    renderStreamPreview(progress);
    if (operation.direct) conversationList.querySelector('.conversation-pending-workflow')?.remove();
    const roles = conversationList.querySelector('.conversation-pending-workflow-roles');
    if (roles) renderPendingWorkflowProgress(document, roles, operation.progress, translate, createUiControlElement);
  }
});
function renderStreamPreview(progress) {
  let preview = conversationList.querySelector('[data-stream-preview]');
  if (progress?.status !== 'running' || !['reporter', 'charactor'].includes(progress.role) || !progress.preview) {
    preview?.remove();
    return;
  }
  if (!preview) {
    preview = document.createElement('li');
    preview.dataset.streamPreview = 'true';
    preview.className = 'conversation-stream-preview';
    preview.setAttribute('aria-label', translate('回答'));
    conversationList.append(preview);
  }
  preview.textContent = progress.preview;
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
  const session = selectedSession;
  const operation = session ? activeWorkflowOperations.get(sessionKey(session)) : undefined;
  conversationStop.hidden = !operation;
  conversationStop.disabled = !operation || operation.stopping;
  if (!session) {
    requestQueuePanel.hidden = true;
    requestQueueList.replaceChildren();
    return;
  }
  const workflowRunning = isSessionWorkflowActive(session.projectName, session.id);
  const items = requestQueueApplication.list({ projectName: session.projectName, sessionId: session.id });
  const action = requestQueueApplication.actionState({ projectName: session.projectName, sessionId: session.id,
    workflowRunning, draft: conversationRequest.value });
  requestQueuePanel.hidden = !workflowRunning && items.length === 0;
  requestQueueList.replaceChildren();
  for (const [index, queued] of items.entries()) {
    const row = document.createElement('li');
    row.className = 'request-queue-entry';
    row.dataset.queuedRequestId = queued.id;
    const summary = document.createElement('span');
    summary.textContent = formatUi`${index + 1}. ${queued.request || translate('空の依頼')}`;
    const edit = createUiControlElement(document, 'button');
    edit.type = 'button'; edit.dataset.requestQueueAction = 'edit'; edit.dataset.queuedRequestId = queued.id;
    edit.textContent = translate('順番待ちを編集');
    edit.setAttribute('aria-label', formatUi`順番待ちの依頼を編集: ${queued.request.slice(0, 80)}`);
    const remove = createUiControlElement(document, 'button');
    remove.type = 'button'; remove.dataset.requestQueueAction = 'remove'; remove.dataset.queuedRequestId = queued.id;
    remove.textContent = translate('順番待ちから削除');
    remove.setAttribute('aria-label', formatUi`順番待ちの依頼を削除: ${queued.request.slice(0, 80)}`);
    row.append(summary, edit, remove);
    requestQueueList.append(row);
  }
  conversationSubmit.disabled = sessionHistoryLoader.isLoading() || (workflowRunning && !action.enabled);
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
    if (isSelectedSession(session)) workflowStatus.textContent = translate('実行を停止できませんでした。');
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

async function openCommonPromptEditor(target, trigger) {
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
    text.value = await window.ataraxia.promptVersions.getCommon(target);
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
  } catch { projectStatus.textContent = translate('共通プロンプトを読み込めませんでした。'); }
  finally { trigger.disabled = false; if (trigger.isConnected) trigger.focus(); }
}

function createCommonPromptButton(target) {
  const button = createUiControlElement(document, 'button');
  button.type = 'button';
  button.dataset.icon = 'dialog-text';
  button.dataset.editCommonPrompt = target.scope;
  button.dataset.promptProject = target.projectName;
  if (target.scope === 'session') button.dataset.promptSession = target.sessionId;
  button.textContent = translate('共通プロンプトを編集');
  button.addEventListener('click', () => { void openCommonPromptEditor(target, button); });
  return button;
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
    requestQueueEditStatus.textContent = translate('依頼を更新できませんでした。本文とセッションを確認してください。');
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
    return projectAccordion;
  }
  return document.querySelector('#project-list [data-project-accordion]');
});
let pendingSessionManagement;

function setPrimaryView(view) {
  const settingsVisible = view === 'settings';
  document.querySelector('#app-workspace').classList.toggle('settings-open', settingsVisible);
  settingsPanel.hidden = !settingsVisible;
  secondaryView.hidden = settingsVisible;
  conversationPanel.hidden = settingsVisible;
  conversationLatestAction.refresh();
  projectSidebar.hidden = settingsVisible;
  settingsViewToggle.hidden = settingsVisible;
  settingsClose.hidden = !settingsVisible;
  settingsViewToggle.setAttribute('aria-expanded', String(settingsVisible));
  if (settingsVisible) settingsSearch.focus();
  else if (!conversationRequest.disabled) conversationRequest.focus();
  else projectSessionSearch.focus();
}

const settingsTabs = [...document.querySelectorAll('#settings-navigation [role="tab"]')];
const settingsPages = [...document.querySelectorAll('[data-settings-content]')];
function selectSettingsPage(pageId, focus = false) {
  for (const tab of settingsTabs) {
    const selected = tab.dataset.settingsPage === pageId;
    tab.setAttribute('aria-selected', String(selected));
    tab.tabIndex = selected ? 0 : -1;
  }
  for (const page of settingsPages) page.hidden = page.dataset.settingsContent !== pageId;
  if (focus) settingsTabs.find((tab) => tab.dataset.settingsPage === pageId)?.focus();
}
for (const [index, tab] of settingsTabs.entries()) {
  tab.addEventListener('click', () => selectSettingsPage(tab.dataset.settingsPage));
  tab.addEventListener('keydown', (event) => {
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const target = event.key === 'Home' ? 0 : event.key === 'End' ? settingsTabs.length - 1
      : (index + (event.key === 'ArrowDown' ? 1 : -1) + settingsTabs.length) % settingsTabs.length;
    selectSettingsPage(settingsTabs[target].dataset.settingsPage, true);
  });
}
projectCreateOpen.addEventListener('click', () => {
  projectForm.reset();
  document.querySelector('#project-create-status').textContent = '';
  projectCreateDialog.showModal();
  projectNameInput.focus();
});
projectCreateCancel.addEventListener('click', () => projectCreateDialog.close('cancel'));
projectCreateDialog.addEventListener('close', () => {
  requestAnimationFrame(() => projectCreateOpen.focus());
});
keyboardShortcutsClose.addEventListener('click', () => keyboardShortcutsDialog.close());
window.ataraxia.ui.onMenuKeyboardShortcuts(() => keyboardShortcutsDialog.showModal());
const coreWorkflowEnabled = document.querySelector('#core-workflow-enabled');
const roleplayCoreWorkflowEnabled = document.querySelector('#roleplay-core-workflow-enabled');
const coreWorkflowStatus = document.querySelector('#core-workflow-status');
const roleplayCoreWorkflowStatus = document.querySelector('#roleplay-core-workflow-status');
const coreWorkflowStatuses = [coreWorkflowStatus, roleplayCoreWorkflowStatus];
const coreWorkflowControls = [coreWorkflowEnabled, roleplayCoreWorkflowEnabled];
try {
  const enabled = await window.ataraxia.ui.getCoreWorkflowEnabled();
  for (const control of coreWorkflowControls) control.checked = enabled;
} catch {
  for (const control of coreWorkflowControls) control.disabled = true;
  for (const status of coreWorkflowStatuses) status.textContent = translate('設定を読み込めませんでした。');
}
async function updateCoreWorkflow(event) {
  const requested = event.currentTarget.checked;
  for (const item of coreWorkflowControls) item.disabled = true;
  try {
    const enabled = await window.ataraxia.ui.setCoreWorkflowEnabled(requested);
    for (const item of coreWorkflowControls) item.checked = enabled;
    for (const status of coreWorkflowStatuses) status.textContent = '';
  } catch {
    for (const item of coreWorkflowControls) item.checked = !requested;
    for (const status of coreWorkflowStatuses) status.textContent = translate('設定を保存できませんでした。');
  } finally { for (const item of coreWorkflowControls) item.disabled = false; }
}
coreWorkflowEnabled.addEventListener('change', updateCoreWorkflow);
roleplayCoreWorkflowEnabled.addEventListener('change', updateCoreWorkflow);

const applicationConfigControls = [...document.querySelectorAll('[data-config-path]')];
const applicationConfigStatus = document.querySelector('#application-config-status');
const reviewApplicationConfigChange = connectSettingsChangeReview({
  dialog: document.querySelector('#settings-change-review'),
  getDefault: (path) => window.ataraxia.configuration.getDefault(path),
  translateKey: (key) => formatUiTranslation(localeData.targetLocale, key),
});
function setApplicationConfigControlValue(control, value) {
  if (control.type === 'checkbox') control.checked = value === true;
  else if (control.dataset.configFormat === 'json') control.value = JSON.stringify(value ?? [], null, 2);
  else control.value = value == null ? '' : String(value);
  languageSelectControllers.get(control)?.sync();
}
function getApplicationConfigControlValue(control) {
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
  applicationConfigStatus.textContent = translate('設定を読み込めませんでした。');
}
for (const control of applicationConfigControls) control.addEventListener('change', async () => {
  const path = control.dataset.configPath;
  control.disabled = true;
  try {
    const current = path.split('.').reduce((value, key) => value?.[key], applicationConfig);
    const label = control.labels?.[0]?.textContent.trim();
    const review = await reviewApplicationConfigChange(path, current, getApplicationConfigControlValue(control), label);
    if (!review.accepted) {
      setApplicationConfigControlValue(control, current);
      return;
    }
    applicationConfig = await window.ataraxia.configuration.set(path, review.value);
    setApplicationConfigControlValue(control, path.split('.').reduce((value, key) => value?.[key], applicationConfig));
    applicationConfigStatus.textContent = path === 'interface_language' || path.startsWith('koboldcpp.')
      ? translate('保存しました。設定は再起動後に反映されます。') : '';
    for (const peer of applicationConfigControls.filter((item) => item !== control && item.dataset.configPath === path)) {
      setApplicationConfigControlValue(peer, path.split('.').reduce((current, key) => current?.[key], applicationConfig));
    }
    if (path === 'gui.recent_sessions_max') await refreshRecentSessions();
    if (['gui.show_request_time', 'gui.show_answer_time', 'gui.show_generation_duration', 'gui.time_on_hover',
      'gui.show_workflow_details'].includes(path)) renderConversation(currentConversation, false);
  } catch {
    setApplicationConfigControlValue(control, path.split('.').reduce((current, key) => current?.[key], applicationConfig));
    applicationConfigStatus.textContent = translate('設定を保存できませんでした。');
  } finally { control.disabled = false; }
});
const configResetDialog = document.querySelector('#config-reset-dialog');
document.querySelector('#data-directory-open').addEventListener('click', async () => {
  const status = document.querySelector('#data-directory-status');
  status.textContent = '';
  try {
    if (await window.ataraxia.configuration.openDataDirectory()) throw new Error('Unable to open data directory.');
  } catch { status.textContent = translate('利用者データフォルダを開けませんでした。'); }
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
      syncFirstUseGuide();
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
      selectedSessionStatus.textContent = translate('セッションが選択されていません。');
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
      selectedSessionStatus.textContent = formatUi`${projectName} / ${renamed.title}`;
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
    else projectStatus.textContent = message;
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
      syncFirstUseGuide();
      sessionHistoryLoader.cancel();
      conversationSessionControls.hidden = true;
      conversationRequest.value = '';
      conversationRequest.disabled = true;
      conversationSubmit.disabled = true;
      selectedSessionStatus.textContent = translate('セッションが選択されていません。');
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
    projectStatus.textContent = translate('文章を補完できませんでした。ローカルモデルの接続を確認してください。');
  }
}

conversationRequest.addEventListener('input', () => {
  if (selectedSession) sessionDraftStore.set(selectedSession.projectName, selectedSession.id, conversationRequest.value);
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
    translate('JSONを修復しました。修復前のファイルはバックアップとして保存されています。');
});

function chooseConversationImport(choices) {
  conversationImportChoiceOptions.replaceChildren();
  conversationImportChoiceStatus.textContent = '';
  choices.forEach((choice, index) => {
    const label = createUiControlElement(document, 'label');
    const radio = createUiControlElement(document, 'input');
    radio.type = 'radio';
    radio.name = 'conversation-import-choice';
    radio.value = choice.id;
    radio.dataset.conversationImportChoice = '';
    radio.checked = index === 0;
    const text = document.createElement('span');
    text.textContent = choice.title || translate('無題の会話');
    label.append(radio, text);
    conversationImportChoiceOptions.append(label);
  });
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
let temporaryChatState = createTemporaryChatState();
let pendingTemporaryChatTurn;
let temporaryChatReturnFocusTarget;
connectDialogFocusReturn(temporaryChatDialog, () => temporaryChatReturnFocusTarget);
let quickRequestCatalogs = new Map();
let pendingQuickRequest;
let pendingResponseRefinement;
let personalMemorySearchRevision = 0;

async function openPromptVersionManager(scope, target, trigger) {
  const request = { scope, ...(scope === 'project' ? { projectName: target } : target) };
  trigger.disabled = true;
  try {
    const versions = await window.ataraxia.promptVersions.list(request);
    promptVersionTarget.textContent = scope === 'project'
      ? formatUi`保存先: プロジェクト「${target}」`
      : formatUi`保存先: セッション「${target.sessionTitle}」`;
    promptVersionStatus.textContent = versions.length === 0 ? translate('履歴はありません。現在の内容に版名を付けて保存できます。') : '';
    promptVersionSelect.replaceChildren();
    for (const version of versions) {
      const option = createUiControlElement(document, 'option');
      option.value = version.name;
      option.textContent = formatUi`${version.name}  [${version.created_at}]`;
      promptVersionSelect.append(option);
    }
    promptVersionName.value = '';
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
          const option = createUiControlElement(document, 'option'); option.value = saved.name;
          option.textContent = formatUi`${saved.name}  [${saved.created_at}]`;
          promptVersionSelect.append(option); promptVersionSelect.value = saved.name;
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
          promptVersionStatus.textContent = translate('プロンプト履歴を復元できませんでした。保存先と履歴を確認してください。');
        } finally { setOperationPending(false); }
      };
      promptVersionSave.addEventListener('click', save);
      promptVersionRestore.addEventListener('click', restore);
      promptVersionClose.addEventListener('click', close);
      promptVersionSelect.addEventListener('change', updateRestoreState);
      promptVersionConfirmOverwrite.addEventListener('change', updateRestoreState);
      promptVersionForm.addEventListener('submit', preventSubmit);
      promptVersionDialog.addEventListener('cancel', cancelEvent);
      promptVersionDialog.addEventListener('close', restoreFocus, { once: true });
      updateRestoreState();
    });
  } catch {
    projectStatus.textContent = translate('プロンプト履歴を読み込めませんでした。保存先を確認してください。');
  } finally { trigger.disabled = false; }
}

async function loadGuiTheme() {
  const theme = await window.ataraxia.guiTheme.get();
  applyGuiTheme(document, theme);
  guiThemeSelection.setCommittedSelection(theme.selection);
  guiThemeStatus.textContent = '';
  guiDisplaySettings = await window.ataraxia.guiTheme.getDisplaySettings();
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

function applyGuiDisplaySettings() {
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
}

async function saveGuiDisplaySettings() {
  const candidate = { fontScalePercent: Number(guiFontScale.value), conversationWidthPercent: Number(guiConversationWidth.value),
    roleplayIconSize: Number(guiRoleplayIconSize.value),
    reduceMotion: guiReduceMotion.checked, autoScroll: guiAutoScroll.checked, panelSurface: readGuiPanelSurface() };
  try {
    guiDisplaySettings = await window.ataraxia.guiTheme.setDisplaySettings(candidate);
    applyGuiDisplaySettings();
    guiDisplayStatus.textContent = translate('表示設定を保存しました。');
  } catch {
    guiDisplayStatus.textContent = translate('表示設定を保存できませんでした。');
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
    [guiThemeStatus.textContent] = resolveUiTranslationKeys(localeData.targetLocale,
      [status === 'saved' ? 'gui_theme_saved' : 'gui_theme_save_failed']);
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
    if (revision === searchRevision) projectSessionSearchStatus.textContent = translate('検索できませんでした。');
  } finally {
    if (revision === searchRevision) setSessionSearchResultsBusy({ projectList, recentSessionList }, false);
  }
}

function createConversationQuoteSource(text, sourceId, primaryBody = false) {
  const wrapper = document.createElement('div');
  wrapper.className = 'conversation-quote-source';
  const body = document.createElement('div');
  body.className = 'conversation-markdown-body';
  body.dataset.quoteSourceId = sourceId;
  if (primaryBody) body.dataset.quotePrimaryBody = 'true';
  renderMarkdown(document, body, text);
  const action = createUiControlElement(document, 'button');
  action.type = 'button';
  action.id = `conversation-quote-${sourceId}`;
  action.dataset.action = 'conversation-quote';
  action.dataset.quoteSelection = 'true';
  action.hidden = true;
  action.disabled = true;
  action.textContent = translate('選択箇所を引用');
  action.addEventListener('mousedown', (event) => {
    event.preventDefault();
    const selection = window.getSelection();
    const range = selection?.rangeCount ? selection.getRangeAt(0) : undefined;
    const selectedNode = range?.commonAncestorContainer;
    if (range && selectedNode && body.contains(selectedNode) && !selection.isCollapsed) {
      pendingConversationQuoteSelection = { sourceId: body.dataset.quoteSourceId, excerpt: selection.toString(), action,
        ...resolveConversationQuoteSelection(savedComposerQuoteSelection, conversationRequest.value,
          conversationRequest.selectionStart, conversationRequest.selectionEnd) };
    }
  });
  wrapper.append(body, action);
  return wrapper;
}

function renderConversation(conversation, scrollToLatest = guiDisplaySettings.autoScroll) {
  if (activeNarration && activeNarration.session !== (selectedSession && sessionKey(selectedSession))) {
    narrationAdapter?.stop();
  }
  currentConversation = conversation;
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
    documentRef: document, listElement: conversationList, conversation, translate, formatUi, createUiControlElement,
    createConversationQuoteSource, appendCodeCopyAction, visibleCount: page.visibleCount, autoScroll: scrollToLatest,
    narratingEntryIndex: activeNarration && activeNarration.session === (selectedSession && sessionKey(selectedSession)) ? activeNarration.index : undefined,
    reduceMotion: guiDisplaySettings.reduceMotion,
    roleplayIcons: conversationRoleplayIcons,
    workflowActive: Boolean(selectedSession && isSessionWorkflowActive(selectedSession.projectName, selectedSession.id)),
    displayOptions: {
      showRequestTime: applicationConfig.gui?.show_request_time,
      showAnswerTime: applicationConfig.gui?.show_answer_time,
      showDuration: applicationConfig.gui?.show_generation_duration,
      showWorkflow: applicationConfig.gui?.show_workflow_details,
      timeOnHover: applicationConfig.gui?.time_on_hover,
    },
  });
  const pendingOperation = selectedSession && activeWorkflowOperations.get(sessionKey(selectedSession));
  if (pendingOperation?.presentationPending && pendingOperation.request
      && !conversation.entries.slice(pendingOperation.request.baseEntryCount)
        .some((entry) => entry.kind === 'user_query' && entry.body === pendingOperation.request.body)) {
    appendPendingConversationRequest(document, conversationList, pendingOperation.request, translate, createConversationQuoteSource);
  }
  if (applicationConfig.gui?.show_workflow_details !== false && pendingOperation?.presentationPending && !pendingOperation.direct) {
    appendPendingWorkflowDetails(document, conversationList, translate, createUiControlElement,
      activeWorkflowOperations.get(sessionKey(selectedSession)).progress);
  }
  if (pendingOperation?.presentationPending) renderStreamPreview(pendingOperation.progress.at(-1));
  conversationLatestAction.refresh();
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
  if (!session || conversationRequest.value.trim() || selectedReferenceAttachments.length > 0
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
    followUpOptions.replaceChildren();
    followUpStatus.textContent = '';
    followUpInsert.disabled = true;
    for (const text of result.suggestions) {
      const option = createUiControlElement(document, 'button');
      option.type = 'button';
      option.textContent = text;
      option.setAttribute('aria-pressed', 'false');
      option.addEventListener('click', () => {
        selectedFollowUpText = text;
        for (const item of followUpOptions.querySelectorAll('button')) item.setAttribute('aria-pressed', String(item === option));
        followUpInsert.disabled = false;
        followUpInsert.focus();
      });
      followUpOptions.append(option);
    }
    followUpDialog.showModal();
    followUpOptions.querySelector('button')?.focus();
  } catch {
    if (followUpOperationId !== operationId) return;
    followUpOperationId = undefined;
    projectStatus.textContent = translate('追加候補を作成できませんでした。ローカルモデルの接続を確認してください。');
  } finally { button.disabled = false; }
}

async function cancelFollowUpSuggestionsForSessionChange() {
  const operationId = followUpOperationId;
  followUpOperationId = undefined;
  pendingFollowUp = undefined;
  selectedFollowUpText = undefined;
  if (followUpDialog.open) followUpDialog.close('session-changed');
  else {
    followUpOptions.replaceChildren();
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
  followUpOptions.replaceChildren();
  followUpInsert.disabled = true;
  if (origin?.isConnected) origin.focus();
});
window.addEventListener('beforeunload', () => {
  if (followUpOperationId) window.ataraxia.followUpSuggestions.cancel(followUpOperationId).catch(() => {});
  if (followUpDialog.open) followUpDialog.close('cancel');
});

function appendCodeCopyAction(container, text, entryIndex, candidateId = '') {
  try {
    if (extractMarkdownCodeBlocks(text).length === 0) return;
  } catch { return; }
  const button = createUiControlElement(document, 'button');
  button.type = 'button';
  button.dataset.icon = 'copy';
  button.classList.add('icon-button');
  button.dataset.copyCodeBlocks = 'true';
  button.dataset.copyCodeEntryIndex = String(entryIndex);
  if (candidateId) button.dataset.copyCodeCandidateId = candidateId;
  const label = translate('回答の完全なコードブロックをコピー');
  button.setAttribute('aria-label', label);
  button.dataset.tooltip = label;
  container.append(button);
}

function createQuickRequestManager(projectName, openButton, returnFocus) {
  const dialog = createUiControlElement(document, 'dialog');
  dialogLayer.append(dialog);
  dialog.classList.add('quick-request-manager');
  dialog.id = `quick-request-manager-${projectName}`;
  const titleId = `quick-request-manager-title-${projectName}`;
  dialog.setAttribute('aria-labelledby', titleId);
  const heading = document.createElement('h2');
  heading.id = titleId;
  heading.textContent = translate('クイックリクエストを管理');
  const form = document.createElement('form');
  const catalogLabel = createUiControlElement(document, 'label');
  const catalogInput = createUiControlElement(document, 'textarea');
  catalogInput.dataset.quickRequestCatalog = '';
  catalogInput.required = true;
  catalogInput.maxLength = 1_048_576;
  catalogInput.rows = 6;
  catalogInput.spellcheck = false;
  catalogLabel.textContent = translate('保存するテンプレートのJSON配列');
  catalogLabel.append(catalogInput);
  const save = createUiControlElement(document, 'button');
  save.type = 'submit';
  save.textContent = translate('クイックリクエストを保存');
  const status = document.createElement('p');
  status.setAttribute('role', 'status');
  status.setAttribute('aria-live', 'polite');
  form.append(catalogLabel, save, status);

  const importLabel = createUiControlElement(document, 'label');
  const importInput = createUiControlElement(document, 'textarea');
  importInput.dataset.quickRequestImport = '';
  importInput.maxLength = 4_194_304;
  importInput.rows = 4;
  importInput.spellcheck = false;
  importLabel.textContent = translate('Open WebUI Prompt JSONを取り込む');
  importLabel.append(importInput);
  const importActions = document.createElement('div');
  importActions.className = 'quick-request-actions';
  const preview = createUiControlElement(document, 'button');
  preview.type = 'button';
  preview.textContent = translate('取込内容を統合して確認');
  const cancelPreview = createUiControlElement(document, 'button');
  cancelPreview.type = 'button';
  cancelPreview.textContent = translate('取込プレビューを取消');
  importActions.append(preview, cancelPreview);
  const closeButton = createUiControlElement(document, 'button');
  closeButton.type = 'button';
  closeButton.textContent = translate('閉じる');
  const dialogActions = document.createElement('div');
  dialogActions.className = 'quick-request-actions';
  dialogActions.append(closeButton);
  dialog.append(heading, form, importLabel, importActions, dialogActions);

  const restoreSavedCatalog = () => {
    catalogInput.value = JSON.stringify(quickRequestCatalogs.get(projectName) ?? [], null, 2);
    importInput.value = '';
  };
  openButton?.addEventListener('click', () => {
    restoreSavedCatalog();
    dialog.showModal();
    catalogInput.focus();
  });
  closeButton.addEventListener('click', () => dialog.close('cancel'));
  dialog.addEventListener('close', () => {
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
  const loaded = window.ataraxia.quickRequests.get(projectName).then((templates) => {
    quickRequestCatalogs.set(projectName, templates);
    catalogInput.value = JSON.stringify(templates, null, 2);
  }).catch(() => {
    quickRequestCatalogs.delete(projectName);
    catalogInput.value = '[]';
    catalogInput.disabled = true;
    importInput.disabled = true;
    save.disabled = true;
    preview.disabled = true;
    cancelPreview.disabled = true;
    status.textContent = translate('保存済みQuick Requestが不正なため、この一覧を読み込めません。既存データを保持しています。');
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
  quickRequestVariableFields.replaceChildren();
  for (const field of pendingQuickRequest?.fields ?? []) {
    const label = createUiControlElement(document, 'label');
    const control = field.type === 'textarea' ? createUiControlElement(document, 'textarea')
      : field.type === 'select' ? createUiControlElement(document, 'select') : createUiControlElement(document, 'input');
    if (control.tagName === 'INPUT') control.type = field.type;
    control.dataset.variableName = field.name;
    control.required = field.required;
    if (field.placeholder && control.tagName !== 'SELECT') control.placeholder = field.placeholder;
    if (field.type === 'select') {
      const empty = createUiControlElement(document, 'option');
      empty.value = '';
      empty.textContent = translate('選択してください');
      control.append(empty);
      for (const value of field.options) {
        const option = createUiControlElement(document, 'option');
        option.value = value;
        option.textContent = value;
        control.append(option);
      }
    } else if (field.type === 'checkbox') {
      control.checked = field.default === true;
    } else {
      if (field.minimum !== null) control.min = String(field.minimum);
      if (field.maximum !== null) control.max = String(field.maximum);
      if (field.step !== null) control.step = String(field.step);
      if (field.default !== '' && field.default !== null) control.value = String(field.default);
    }
    label.textContent = field.label;
    label.append(control);
    quickRequestVariableFields.append(label);
  }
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
  quickRequestPicker.replaceChildren();
  const placeholder = createUiControlElement(document, 'option');
  placeholder.value = '';
  placeholder.textContent = translate('クイックリクエストを選択');
  quickRequestPicker.append(placeholder);
  for (const template of templates) {
    const option = createUiControlElement(document, 'option');
    option.value = template.id;
    option.textContent = template.name;
    quickRequestPicker.append(option);
  }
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
      projectStatus.textContent = translate('Quick Requestの変数定義を確認できませんでした。下書きは変更していません。');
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
        projectStatus.textContent = translate('変数の値を確認できませんでした。依頼の下書きは変更していません。');
      }
  }
});

function createRefinementTemplateOption(label, value) {
  const option = createUiControlElement(document, 'option');
  option.textContent = label;
  option.value = value;
  return option;
}

function resetResponseRefinementDialog() {
  refinementTemplates = [];
  responseRefinementTemplate.replaceChildren(createRefinementTemplateOption(translate('独自の指示'), ''));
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
    for (const template of templates) responseRefinementTemplate.append(createRefinementTemplateOption(template.name, template.id));
  } catch {
    if (pendingResponseRefinement === pending) responseRefinementStatus.textContent = translate('改訂テンプレートを読み込めませんでした。');
  }
}

async function openRefinementManager(projectName, returnFocus) {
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
    refinementCatalog.value = JSON.stringify(templates, null, 2);
    refinementCatalog.disabled = false;
    refinementManagerSave.disabled = false;
    refinementCatalog.focus();
  } catch {
    if (refinementManagerTarget === target) refinementManagerStatus.textContent = translate('改訂テンプレートを読み込めませんでした。');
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
    if (refinementManagerTarget === target) refinementManagerStatus.textContent = translate('保存できませんでした。ID、名前、指示、JSON形式とサイズを確認してください。');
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
  modelComparisonProfiles.replaceChildren();
  modelComparisonStatus.textContent = '';
  try {
    const settings = await window.ataraxia.models.getSettings();
    if (!isCurrent()) return;
    for (const profile of settings.connection_profiles ?? []) {
      const label = createUiControlElement(document, 'label');
      const checkbox = createUiControlElement(document, 'input');
      checkbox.type = 'checkbox';
      checkbox.value = profile.id;
      checkbox.dataset.modelComparisonProfileId = profile.id;
      const text = document.createElement('span');
      text.textContent = formatUi`${profile.name} · ${profile.protocol} · ${profile.host}:${profile.port}${profile.model_id ? ` · ${profile.model_id}` : ''}`;
      label.append(checkbox, text);
      modelComparisonProfiles.append(label);
    }
    modelComparisonProfiles.addEventListener('change', updateModelComparisonSelection);
    pendingModelComparison = { projectName: selection.projectName, sessionId: selection.id,
      entryIndex, requestId: entry.entry_id, requestText: entry.body, sourceCandidateId: candidate.id, origin: button };
    updateModelComparisonSelection();
    modelComparisonDialog.showModal();
    modelComparisonCancel.focus();
  } catch {
    if (isCurrent()) modelComparisonStatus.textContent = translate('接続profileを読み込めませんでした。');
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
    const origin = pending.origin?.isConnected ? pending.origin
      : conversationList.querySelector(`[data-compare-models-request-id="${CSS.escape(pending.requestId)}"]`);
    origin?.focus();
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
    modelComparisonStatus.textContent = translate('比較profileを2〜4件選択してください。');
    return;
  }
  pending.running = true;
  pending.operationId = crypto.randomUUID();
  modelComparisonCancel.textContent = translate('比較を中止');
  modelComparisonRun.textContent = translate('比較中…');
  modelComparisonStatus.textContent = translate('選択したprofileへ同じ依頼と検証済み回答を送信しています。');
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
      modelComparisonStatus.textContent = translate('モデル比較を完了できませんでした。接続状態と対象セッションを確認してください。');
      pending.running = false;
      pending.operationId = undefined;
      modelComparisonCancel.textContent = translate('キャンセル');
      modelComparisonRun.textContent = translate('選択したprofileで比較を実行');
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
      responseRefinementStatus.textContent = translate('回答候補を保存できませんでした。対象回答の状態を確認してください。');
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
      workspaceArtifactPreviewStatus.textContent = translate('成果物を読み込めませんでした。snapshotと対象ファイルを確認してください。');
    }
  } finally { button.disabled = false; }
}

workspaceArtifactPreviewList.addEventListener('click', async (event) => {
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
  savedResponseChoice.replaceChildren(...comparison.alternatives.map((candidate, index) => {
    const option = createUiControlElement(document, 'option');
    option.value = candidate.id;
    option.textContent = [String(index + 1), candidate.text.replace(/\s+/gu, ' ').slice(0, 80)].join(' · ');
    return option;
  }));
  document.querySelector('#saved-response-active').textContent = comparison.active.text;
  savedResponseStatus.textContent = '';
  const update = () => {
    const candidate = comparison.alternatives.find(({ id }) => id === savedResponseChoice.value);
    document.querySelector('#saved-response-alternative').textContent = candidate?.text ?? '';
    savedResponseConfirm.disabled = !candidate;
  };
  savedResponseChoice.onchange = update;
  update();
  document.querySelectorAll('[data-conversation-entry-context-menu="true"]').forEach((menu) => menu.remove());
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
      projectStatus.textContent = translate('回答を選択できませんでした。最新の会話状態とsnapshotを確認してください。');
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
        if (isSelectedSession(session)) projectStatus.textContent = translate('メッセージを削除できませんでした。会話を再読み込みしてください。');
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
        renderConversation(conversation);
        conversationList.querySelector(`button[data-set-context-visibility-index="${entryIndex}"]`)?.focus();
        projectStatus.textContent = translate(includedInContext
          ? '会話項目をエージェント文脈に含めました。' : '会話項目をエージェント文脈から除外しました。');
      }
    } catch (error) {
      if (selectedSession?.projectName === session.projectName && selectedSession?.id === session.id) {
        projectStatus.textContent = error?.code === 'WORKFLOW_ALREADY_RUNNING'
          ? translate('ワークフロー実行中はエージェント文脈を変更できません。')
          : translate('エージェント文脈の設定を保存できませんでした。会話を再読み込みしてください。');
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
    workspaceArtifactPreviewList.replaceChildren();
    workspaceArtifactPreviewContent.hidden = true;
    workspaceArtifactPreviewText.textContent = '';
    workspaceArtifactPreviewStatus.textContent = '';
    try {
      const items = await window.ataraxia.conversation.listWorkspaceArtifacts(
        session.projectName, session.id, entryIndex, candidateId);
      if (selectedSession?.projectName !== session.projectName || selectedSession.id !== session.id
          || currentConversation?.entries?.[entryIndex]?.response_candidates?.every((candidate) => candidate.id !== candidateId)) return;
      for (const item of items) {
        const row = document.createElement('li');
        const name = document.createElement('span');
        name.textContent = item.relative_path;
        row.append(name);
        if (item.previewable) {
          const open = createUiControlElement(document, 'button');
          open.type = 'button';
          open.dataset.readWorkspaceArtifactPath = item.relative_path;
          open.textContent = translate('成果物を読み取り専用で開く');
          row.append(open);
        } else {
          const unavailable = document.createElement('span');
          unavailable.textContent = translate(item.unavailable_reason === 'too_large'
            ? 'サイズ上限を超えています。' : '対応していないファイル形式です。');
          row.append(unavailable);
        }
        workspaceArtifactPreviewList.append(row);
      }
      if (items.length === 0) workspaceArtifactPreviewStatus.textContent = translate('プレビュー可能なテキスト成果物がありません。');
      workspaceArtifactPreviewDialog.showModal();
    } catch {
      if (selectedSession?.projectName === session.projectName && selectedSession.id === session.id
          && currentConversation?.entries?.[entryIndex]?.response_candidates?.some((candidate) => candidate.id === candidateId)) {
        workspaceArtifactPreviewStatus.textContent = translate('成果物を読み込めませんでした。snapshotと対象ファイルを確認してください。');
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
      projectStatus.textContent = translate('コードブロックをコピーできませんでした。');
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
    selectionButton.closest('[data-conversation-entry-context-menu="true"]')?.remove();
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
      } catch { projectStatus.textContent = translate('読み上げを停止できませんでした。'); }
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
      projectStatus.textContent = error instanceof RangeError
        ? translate('読み上げ本文が上限の32,768文字を超えています。')
        : translate('読み上げを利用できません。');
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
        projectStatus.textContent = translate('分岐を作成できませんでした。会話の状態と選択したターンのsnapshotを確認してください。');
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
      renderConversation(conversation);
      const replacement = [...conversationList.querySelectorAll('button[data-favorite-request-id]')]
        .find((candidate) => candidate.dataset.favoriteRequestId === button.dataset.favoriteRequestId
          && candidate.dataset.favoriteCandidateId === button.dataset.favoriteCandidateId);
      replacement?.focus();
    }
  } catch {
    if (selectedSession?.projectName === session.projectName && selectedSession.id === session.id) {
      projectStatus.textContent = translate('回答候補のお気に入り状態を保存できませんでした。');
    }
  } finally {
    button.disabled = false;
  }
});

function openConversationEntryContextMenu(event, item) {
  const entryKind = item?.dataset.entryKind;
  if (!item || !['user_query', 'assistant_report'].includes(entryKind)) return false;
  event.preventDefault();
  document.querySelectorAll('[data-conversation-entry-context-menu="true"]').forEach((menu) => menu.remove());
  const index = Number(item.dataset.entryIndex);
  const toggle = item.querySelector(`button[data-set-context-visibility-index="${index}"]`);
  if (!toggle) return false;
  const menu = document.createElement('div');
  menu.dataset.conversationEntryContextMenu = 'true';
  menu.className = 'conversation-entry-context-menu';
  menu.setAttribute('role', 'menu');
  menu.setAttribute('aria-label', translate('会話項目の操作'));
  const entry = currentConversation?.entries?.[index];
  if (selectedSession && getSavedResponseComparison(currentConversation, index)) {
    const compare = createUiControlElement(document, 'button');
    compare.type = 'button';
    compare.setAttribute('role', 'menuitem');
    compare.dataset.icon = 'dialog-text';
    compare.dataset.compareSavedResponses = 'true';
    compare.textContent = translate('保存済み回答を比較');
    compare.addEventListener('click', () => openSavedResponseComparison(index, item));
    menu.append(compare);
  }
  if (entryKind === 'assistant_report' && entry?.imported === true && Array.isArray(entry.response_candidates)) {
    for (const [candidateIndex, candidate] of entry.response_candidates.entries()) {
      if (typeof candidate.response_text !== 'string' || !candidate.response_text.trim()) continue;
      const choice = createUiControlElement(document, 'button');
      choice.type = 'button';
      choice.setAttribute('role', 'menuitem');
      choice.dataset.selectCandidateRequestId = entry.entry_id;
      choice.dataset.selectCandidateId = candidate.id;
      choice.dataset.selectCandidateEntryIndex = String(index);
      choice.disabled = candidate.id === entry.active_candidate_id;
      choice.setAttribute('aria-pressed', String(choice.disabled));
      const preview = candidate.response_text.replace(/\s+/gu, ' ').trim().slice(0, 80);
      choice.textContent = (choice.disabled ? translate('選択中の回答') : translate('この回答を選択'))
        + ' ' + (candidateIndex + 1) + ' · ' + preview;
      menu.append(choice);
    }
  }
  if (entryKind === 'user_query' && !currentConversation?.import_metadata && selectedSession) {
    const editQuery = createUiControlElement(document, 'button');
    editQuery.type = 'button';
    editQuery.setAttribute('role', 'menuitem');
    editQuery.dataset.icon = 'edit-last';
    editQuery.dataset.editConversationQuery = 'true';
    editQuery.textContent = translate('ユーザークエリを編集');
    editQuery.addEventListener('click', () => openConversationUserQueryEditor(item, index, item.dataset.tokenCountBody ?? '', editQuery));
    menu.append(editQuery);
    const entry = currentConversation.entries[index];
    const latestQueryIndex = currentConversation.entries.findLastIndex((candidate) => candidate?.kind === 'user_query');
    if (index === latestQueryIndex && ['failed', 'stopped', 'interrupted'].includes(entry.turn_status)) {
      const retry = createUiControlElement(document, 'button');
      retry.type = 'button';
      retry.setAttribute('role', 'menuitem');
      retry.dataset.icon = 'refresh';
      retry.dataset.retryConversationQuery = 'true';
      retry.textContent = translate('最新の依頼を再試行');
      retry.addEventListener('click', () => {
        if (!isSelectedSession(selectedSession) || isSessionWorkflowActive(selectedSession.projectName, selectedSession.id)) return;
        retry.closest('[data-conversation-entry-context-menu="true"]')?.remove();
        pendingConversationRetry = { entryIndex: index, requestId: entry.entry_id, expectedBody: entry.body,
          draft: conversationRequest.value, session: { projectName: selectedSession.projectName, id: selectedSession.id } };
        conversationRequest.value = entry.body;
        conversationRequest.dispatchEvent(new Event('input', { bubbles: true }));
        conversationForm.requestSubmit();
      });
      menu.append(retry);
    }
    const lastEntry = currentConversation.entries.at(-1);
    if (index === latestQueryIndex && lastEntry?.kind === 'assistant_report'
        && (lastEntry.parent_entry_id === entry.entry_id || !lastEntry.parent_entry_id)
        && (entry.turn_status === 'completed' || entry.turn_status === undefined)) {
      const regenerate = createUiControlElement(document, 'button');
      regenerate.type = 'button';
      regenerate.setAttribute('role', 'menuitem');
      regenerate.dataset.icon = 'refresh';
      regenerate.textContent = formatUiTranslation(localeData.targetLocale, 'gui_regenerate_latest_request');
      regenerate.addEventListener('click', () => {
        if (!isSelectedSession(selectedSession) || isSessionWorkflowActive(selectedSession.projectName, selectedSession.id)) return;
        regenerate.closest('[data-conversation-entry-context-menu="true"]')?.remove();
        pendingConversationRegeneration = { entryIndex: index, requestId: entry.entry_id ?? null,
          expectedBody: entry.body, draft: conversationRequest.value,
          session: { projectName: selectedSession.projectName, id: selectedSession.id } };
        conversationRequest.value = entry.body;
        conversationRequest.dispatchEvent(new Event('input', { bubbles: true }));
        conversationForm.requestSubmit();
      });
      menu.append(regenerate);
    }
  }
  const action = createUiControlElement(document, 'button');
  action.type = 'button';
  action.setAttribute('role', 'menuitem');
  for (const [name, value] of Object.entries(toggle.dataset)) action.dataset[name] = value;
  action.setAttribute('aria-pressed', toggle.getAttribute('aria-pressed'));
  action.textContent = toggle.textContent;
  menu.append(action);
  const tokenSource = event.target.closest('[data-token-count-body]') ?? item;
  const tokenBody = tokenSource.dataset.tokenCountBody;
  const sourceKind = tokenSource.dataset.tokenCountSourceKind;
  if (typeof tokenBody === 'string' && typeof sourceKind === 'string') {
    const count = createUiControlElement(document, 'button');
    count.type = 'button';
    count.setAttribute('role', 'menuitem');
    count.dataset.countConversationBodyTokens = 'true';
    count.dataset.tokenCountSourceKind = sourceKind;
    count.textContent = translate('本文のトークン数を計測');
    count.addEventListener('click', () => { void countConversationBodyTokens(count, tokenBody, sourceKind); });
    menu.append(count);
  }
  item.append(menu);
  const itemRect = item.getBoundingClientRect();
  const x = Number.isFinite(event.clientX) && event.clientX > 0 ? event.clientX - itemRect.left : 12;
  const y = Number.isFinite(event.clientY) && event.clientY > 0 ? event.clientY - itemRect.top : 12;
  menu.style.left = `${Math.max(0, Math.min(x, Math.max(0, item.clientWidth - menu.offsetWidth)))}px`;
  menu.style.top = `${Math.max(0, Math.min(y, Math.max(0, item.clientHeight - menu.offsetHeight)))}px`;
  action.focus();
  return true;
}

function confirmConversationDeletion() {
  return new Promise((resolve) => {
    const dialog = createUiControlElement(document, 'dialog');
    dialog.classList.add('confirmation-dialog');
    const title = document.createElement('h2');
    title.id = `conversation-delete-${window.crypto.randomUUID()}`;
    title.textContent = translate('会話を削除');
    dialog.setAttribute('aria-labelledby', title.id);
    const warning = document.createElement('p');
    warning.textContent = translate('このメッセージ以降の会話がすべて削除されます。削除しますか？');
    const actions = document.createElement('div');
    actions.className = 'conversation-query-edit-actions';
    const cancel = createUiControlElement(document, 'button');
    cancel.type = 'button';
    cancel.dataset.icon = 'dialog-close';
    cancel.textContent = translate('キャンセル');
    const remove = createUiControlElement(document, 'button');
    remove.type = 'button';
    remove.dataset.icon = 'trash';
    remove.textContent = translate('削除する');
    cancel.addEventListener('click', () => dialog.close('cancel'));
    remove.addEventListener('click', () => dialog.close('delete'));
    actions.append(cancel, remove);
    dialog.append(title, warning, actions);
    dialogLayer.append(dialog);
    dialog.addEventListener('close', () => { const confirmed = dialog.returnValue === 'delete'; dialog.remove(); resolve(confirmed); }, { once: true });
    dialog.showModal();
    cancel.focus();
  });
}

function openConversationUserQueryEditor(item, entryIndex, expectedBody, returnFocus, kind = 'user_query') {
  const session = selectedSession ? { id: selectedSession.id, projectName: selectedSession.projectName } : undefined;
  if (!session || !Number.isSafeInteger(entryIndex) || !currentConversation
      || currentConversation.entries?.[entryIndex]?.kind !== kind
      || currentConversation.entries[entryIndex].body !== expectedBody) return;
  document.querySelectorAll('.conversation-query-edit-dialog').forEach((dialog) => dialog.remove());
  document.querySelectorAll('[data-conversation-entry-context-menu="true"]').forEach((menu) => menu.remove());
  const dialog = createUiControlElement(document, 'dialog');
  dialog.classList.add('conversation-query-edit-dialog');
  const title = document.createElement('h2');
  title.id = `conversation-query-edit-title-${window.crypto.randomUUID()}`;
  title.textContent = translate(kind === 'user_query' ? 'ユーザークエリを編集' : '回答を編集');
  dialog.setAttribute('aria-labelledby', title.id);
  const description = document.createElement('p');
  description.textContent = translate('修正した内容を保存します。既存の回答履歴は変更されません。');
  const editor = createUiControlElement(document, 'textarea');
  editor.value = expectedBody;
  editor.rows = 8;
  editor.setAttribute('aria-label', title.textContent);
  const status = document.createElement('p');
  status.setAttribute('role', 'status');
  status.setAttribute('aria-live', 'polite');
  const actions = document.createElement('div');
  actions.className = 'conversation-query-edit-actions';
  const save = createUiControlElement(document, 'button');
  save.type = 'button';
  save.dataset.icon = 'save';
  save.textContent = translate('変更を保存');
  const cancel = createUiControlElement(document, 'button');
  cancel.type = 'button';
  cancel.dataset.icon = 'dialog-close';
  cancel.textContent = translate('キャンセル');
  actions.append(save, cancel);
  dialog.append(title, description, editor, status, actions);
  dialogLayer.append(dialog);
  const selectionRevision = sessionSelectionRevision;
  dialog.addEventListener('close', () => {
    dialog.remove();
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

let messageTokenCountBusy = false;
async function countConversationBodyTokens(button, text, sourceKind) {
  if (messageTokenCountBusy) {
    projectStatus.textContent = translate('別のメッセージを計測しています。完了後に再度実行してください。');
    return;
  }
  messageTokenCountBusy = true;
  button.disabled = true;
  const menu = button.closest('[data-conversation-entry-context-menu="true"]');
  const menuOwner = menu?.parentElement;
  menu?.remove();
  menuOwner?.focus();
  const session = selectedSession ? { id: selectedSession.id, projectName: selectedSession.projectName } : undefined;
  const selectionRevision = sessionSelectionRevision;
  projectStatus.textContent = translate('ローカルTokenizerでメッセージ本文を計測しています。');
  try {
    const result = await window.ataraxia.conversation.countBodyTokens({ text, sourceKind });
    if (!session || selectionRevision !== sessionSelectionRevision
        || selectedSession?.id !== session.id || selectedSession?.projectName !== session.projectName) return;
    projectStatus.textContent = translate('単独メッセージ: {0} トークン（履歴は含みません。Tokenizer書式分を含む場合があります）')
      .replace('{0}', String(result.token_count));
  } catch {
    if (session && selectionRevision === sessionSelectionRevision
        && selectedSession?.id === session.id && selectedSession?.projectName === session.projectName) {
      projectStatus.textContent = translate('このメッセージをローカルTokenizerで計測できませんでした。');
    }
  } finally {
    messageTokenCountBusy = false;
    button.disabled = false;
  }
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
      const item = menu.parentElement;
      menu.remove();
      item?.focus();
      event.preventDefault();
    }
  }
});

document.addEventListener('click', (event) => {
  if (event.target.closest('[data-conversation-entry-context-menu="true"]')) return;
  document.querySelectorAll('[data-conversation-entry-context-menu="true"]').forEach((menu) => menu.remove());
});

document.addEventListener('selectionchange', () => {
  const selection = window.getSelection();
  const range = selection?.rangeCount ? selection.getRangeAt(0) : undefined;
  const selectedNode = range?.commonAncestorContainer;
  const source = selectedNode
    ? (selectedNode.nodeType === Node.ELEMENT_NODE ? selectedNode : selectedNode.parentElement)?.closest?.('[data-quote-source-id]')
    : undefined;
  const excerpt = selection?.toString() ?? '';
  const eligible = Boolean(source && range && source.contains(selectedNode) && !selection.isCollapsed
    && excerpt.trim() && excerpt.length <= 1500);
  if (pendingConversationQuoteSelection && !excerpt) {
    for (const action of conversationList.querySelectorAll('button[data-quote-selection="true"]')) {
      const matches = action === pendingConversationQuoteSelection.action;
      action.hidden = !matches;
      action.disabled = !matches;
    }
    return;
  }
  for (const action of conversationList.querySelectorAll('button[data-quote-selection="true"]')) {
    const matches = eligible && action.parentElement?.querySelector('[data-quote-source-id]') === source;
    action.hidden = !matches;
    action.disabled = !matches;
  }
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
      messageTranslationStatus.textContent = translate('翻訳に失敗しました。ローカルモデルの接続と応答を確認してください。');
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

function renderTemporaryChatMessages(state) {
  temporaryChatMessages.replaceChildren();
  for (const message of state.messages) {
    const item = document.createElement('li');
    item.dataset.entryKind = message.role === 'user' ? 'user_query' : 'assistant_report';
    const body = document.createElement('p');
    body.textContent = message.content;
    item.append(body);
    temporaryChatMessages.append(item);
  }
}

function openTemporaryChat(mode, state = createTemporaryChatState(), returnFocusTarget = document.activeElement) {
  if (temporaryChatDialog.open) return;
  temporaryChatReturnFocusTarget = returnFocusTarget;
  temporaryChatState = Object.freeze({ schema_version: 1, messages: Object.freeze([...state.messages]) });
  renderTemporaryChatMessages(temporaryChatState);
  const side = mode === 'side';
  temporaryChatTitle.textContent = side ? translate('サイドチャット') : translate('一時チャット');
  temporaryChatNotice.textContent = side
    ? translate('選択中会話の表示対象となる完了ターンを初期文脈に使います。会話は保存されません。')
    : translate('この会話は保存されず、通常の作業ロールやツールを使いません。');
  temporaryChatRequest.value = '';
  temporaryChatRequest.disabled = false;
  temporaryChatSend.disabled = false;
  temporaryChatStatus.textContent = '';
  temporaryChatDialog.showModal();
  temporaryChatRequest.focus();
}

async function closeTemporaryChat() {
  const pending = pendingTemporaryChatTurn;
  pendingTemporaryChatTurn = undefined;
  if (temporaryChatDialog.open) temporaryChatDialog.close();
  const returnFocusTarget = temporaryChatReturnFocusTarget;
  if (returnFocusTarget?.isConnected && !returnFocusTarget.disabled) returnFocusTarget.focus();
  setTimeout(() => {
    if (temporaryChatReturnFocusTarget === returnFocusTarget) temporaryChatReturnFocusTarget = undefined;
  }, 75);
  temporaryChatState = createTemporaryChatState();
  temporaryChatRequest.value = '';
  temporaryChatRequest.disabled = false;
  temporaryChatSend.disabled = false;
  temporaryChatMessages.replaceChildren();
  temporaryChatStatus.textContent = '';
  if (pending?.operationId) {
    try { await window.ataraxia.temporaryChat.cancel(pending.operationId); } catch { /* volatile dialog already closed */ }
  }
}

temporaryChatOpen.addEventListener('click', () => openTemporaryChat('temporary', createTemporaryChatState(), temporaryChatOpen));
temporaryChatClose.addEventListener('click', () => { void closeTemporaryChat(); });
temporaryChatDialog.addEventListener('cancel', (event) => {
  event.preventDefault();
  void closeTemporaryChat();
});
temporaryChatForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!temporaryChatDialog.open || pendingTemporaryChatTurn || !temporaryChatForm.reportValidity()) return;
  const requestText = temporaryChatRequest.value;
  const pending = { operationId: crypto.randomUUID() };
  pendingTemporaryChatTurn = pending;
  temporaryChatRequest.disabled = true;
  temporaryChatSend.disabled = true;
  temporaryChatStatus.textContent = translate('選択したローカルモデルが応答しています。');
  try {
    const result = await window.ataraxia.temporaryChat.turn(pending.operationId, temporaryChatState, requestText);
    if (pendingTemporaryChatTurn !== pending) return;
    if (result?.status === 'complete' && Array.isArray(result.state?.messages)
        && result.state.messages.length <= 40 && typeof result.answer === 'string') {
      temporaryChatState = result.state;
      renderTemporaryChatMessages(temporaryChatState);
      temporaryChatRequest.value = '';
      temporaryChatStatus.textContent = translate('応答しました。この会話は一時メモリ内だけにあります。');
    } else if (result?.status === 'cancelled') {
      temporaryChatStatus.textContent = translate('通信を中断しました。');
    } else {
      temporaryChatStatus.textContent = translate('応答を完了できませんでした。依頼を編集して再試行できます。');
    }
  } catch {
    if (pendingTemporaryChatTurn === pending) {
      temporaryChatStatus.textContent = translate('ローカルモデルへ接続できませんでした。依頼は履歴へ追加していません。');
    }
  } finally {
    if (pendingTemporaryChatTurn === pending) {
      pendingTemporaryChatTurn = undefined;
      temporaryChatRequest.disabled = false;
      temporaryChatSend.disabled = false;
      temporaryChatRequest.focus();
    }
  }
});
temporaryChatRequest.addEventListener('keydown', (event) => {
  if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
    event.preventDefault();
    temporaryChatForm.requestSubmit();
  }
});

window.addEventListener('pagehide', () => {
  clearPromptInspection();
  try { narrationAdapter?.stop(); } catch { /* renderer shutdown */ }
  if (pendingMessageTranslation?.operationId) {
    void window.ataraxia.conversation.cancelTranslation(pendingMessageTranslation.operationId);
  }
  if (pendingTemporaryChatTurn?.operationId) {
    void window.ataraxia.temporaryChat.cancel(pendingTemporaryChatTurn.operationId);
  }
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
  if (temporaryChatDialog.open) {
    await closeTemporaryChat();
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
  syncFirstUseGuide();
  void refreshConversationRoleplayIcons(projectName, session.id);
  selectedSessionStatus.textContent = formatUi`${projectName} / ${session.title}`;
  conversationSessionControls.hidden = false;
  showCommandApprovalLoading();
  const sessionIsRunning = isSessionWorkflowActive(projectName, session.id);
  conversationForm.setAttribute('aria-busy', String(sessionIsRunning));
  workflowStatus.textContent = sessionIsRunning ? translate('Workflowを実行しています。依頼欄から順番待ちへ追加できます。') : '';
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
  renderSessionBranchMapList({ document, list: sessionBranchMapList, navigation,
    branchLabel: translate('会話の分岐'), currentLabel: (title) => formatUi`現在のセッション: ${title}` });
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
    projectStatus.textContent = translate('会話の分岐を読み込めませんでした。セッションの親子関係を確認してください。');
  } finally {
    sessionBranchMapOpen.disabled = false;
  }
});

sessionBranchMapList.addEventListener('click', (event) => {
  const choice = event.target.closest('button[data-session-branch-choice]');
  if (!choice || !pendingSessionBranchMap) return;
  pendingSessionBranchMap.selectedSessionId = choice.dataset.sessionBranchChoice;
  for (const button of sessionBranchMapList.querySelectorAll('[data-session-branch-choice]')) {
    const selected = button === choice;
    button.setAttribute('aria-pressed', String(selected));
  }
  sessionBranchMapSelect.disabled = pendingSessionBranchMap.selectedSessionId === pendingSessionBranchMap.currentSessionId;
});

function closeSessionBranchMap(reason) {
  const trigger = pendingSessionBranchMap?.trigger;
  if (sessionBranchMapDialog.open) sessionBranchMapDialog.close(reason);
  pendingSessionBranchMap = undefined;
  sessionBranchMapList.replaceChildren();
  if (trigger?.isConnected && !trigger.disabled && !trigger.hidden) trigger.focus();
}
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
    projectStatus.textContent = translate('選択したセッションへ切り替えられませんでした。セッション一覧を更新してください。');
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
      projectStatus.textContent = translate('セッションを作成できませんでした。プロジェクトと保存先を確認してください。');
      return false;
    }
    try {
      const selection = await selectSession(projectName, created);
      projectStatus.textContent = [translate('セッションを作成しました。'), ...(selection?.warnings ?? [])].join(' ');
    } catch {
      projectStatus.textContent = translate('セッションは作成されましたが、選択を完了できませんでした。');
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
    focusSearch: () => projectSessionSearch.focus(),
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

function renderWorkspaceReferenceAttachments() {
  workspaceReferenceList.replaceChildren();
  workspaceReferenceFieldset.hidden = selectedReferenceAttachments.length === 0;
  for (const attachment of selectedReferenceAttachments) {
    const item = document.createElement('li');
    const name = document.createElement('span');
    name.textContent = attachment.path;
    const remove = createUiControlElement(document, 'button');
    remove.type = 'button';
    remove.dataset.removeReferencePath = attachment.path;
    remove.classList.add('icon-button');
    remove.dataset.icon = 'trash';
    remove.setAttribute('aria-label', formatUi`参考文書を外す: ${attachment.path}`);
    remove.dataset.tooltip = formatUi`参考文書を外す: ${attachment.path}`;
    item.append(name, remove);
    workspaceReferenceList.append(item);
  }
  void refreshReporterContinuationAvailability();
}

function renderWorkspaceMediaAttachments() {
  workspaceMediaAttachmentList.replaceChildren();
  workspaceMediaAttachmentsFieldset.hidden = selectedWorkspaceMediaAttachments.length === 0;
  for (const attachment of selectedWorkspaceMediaAttachments) {
    const item = document.createElement('li');
    const name = document.createElement('span');
    name.textContent = attachment.path;
    const remove = createUiControlElement(document, 'button');
    remove.type = 'button';
    remove.dataset.removeWorkspaceMediaPath = attachment.path;
    remove.classList.add('icon-button');
    remove.dataset.icon = 'trash';
    remove.setAttribute('aria-label', formatUi`メディアを外す: ${attachment.path}`);
    remove.dataset.tooltip = formatUi`メディアを外す: ${attachment.path}`;
    item.append(name, remove);
    workspaceMediaAttachmentList.append(item);
  }
  void refreshReporterContinuationAvailability();
}

function updateWorkspaceMediaAttachmentControls() {
  workspaceMediaAttachmentsFieldset.disabled = !selectedSession;
  conversationAttachmentPick.disabled = !selectedSession || attachmentSelectionBusy;
}

let attachmentSelectionBusy = false;
async function pickConversationAttachments() {
  if (!selectedSession || attachmentSelectionBusy) return;
  const selectionRevision = sessionSelectionRevision;
  const source = { projectName: selectedSession.projectName, sessionId: selectedSession.id };
  attachmentSelectionBusy = true;
  updateWorkspaceMediaAttachmentControls();
  conversationAttachmentStatus.textContent = '';
  const stillSelected = () => selectionRevision === sessionSelectionRevision
    && selectedSession?.projectName === source.projectName && selectedSession.id === source.sessionId;
  let needsCompatibleModel = false;
  try {
    const files = await window.ataraxia.media.pickAttachments(source.projectName, source.sessionId);
    if (!stillSelected()) return;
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
          // 直接入力できない媒体は説明または文字起こしへ変換する。失敗時は添付を保持する。
          conversationAttachmentStatus.textContent = translate('メディアを処理しています。');
          try {
            const result = await window.ataraxia.media.processAttachment(file.kind, file.media);
            if (!stillSelected()) return;
            const text = result.text;
            if (typeof text !== 'string' || !text.trim()) throw new Error('媒体の処理結果が空です。');
            const addition = (conversationRequest.value ? '\n\n' : '') + file.path + '\n' + text.trim();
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
      ? translate('媒体を処理できませんでした。対応するモデルを選択するか、添付を削除してください。')
      : files.length ? translate('選択したファイルを依頼へ反映しました。') : '';
  } catch {
    if (stillSelected()) conversationAttachmentStatus.textContent =
      translate('添付または媒体の処理に失敗しました。形式、サイズ、モデルの入力能力を確認してください。');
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

async function refreshCommandApprovals(expectedSelectionRevision = sessionSelectionRevision, targetSession = selectedSession) {
  const session = targetSession;
  commandApprovalTarget = session ? { projectName: session.projectName, sessionId: session.id } : undefined;
  if (!session) {
    commandApprovalList.disabled = true;
    commandApprovalSave.disabled = true;
    commandApprovalList.setAttribute('aria-busy', 'false');
    commandApprovalStatus.textContent = '';
    const legend = commandApprovalList.querySelector('legend');
    if (legend) commandApprovalList.replaceChildren(legend);
    else commandApprovalList.replaceChildren();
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
    const legend = commandApprovalList.querySelector('legend');
    commandApprovalList.replaceChildren(legend);
    for (const command of current.commands) {
      const label = createUiControlElement(document, 'label');
      const checkbox = createUiControlElement(document, 'input');
      checkbox.type = 'checkbox';
      checkbox.value = command.id;
      checkbox.dataset.commandApproval = '';
      checkbox.checked = current.approved_ids.includes(command.id);
      const detail = document.createElement('span');
      detail.textContent = formatUi`${command.id} · ${command.executable} · ${command.arguments_regex}`;
      label.append(checkbox, detail);
      commandApprovalList.append(label);
    }
    commandApprovalStatus.textContent = current.approval_stale
      ? translate('コマンド許可規則が変わったため、承認を選び直して保存してください。')
      : current.commands.length ? translate('選択したコマンドだけをこのセッションで実行できます。') : translate('現在、許可されたコマンドはありません。');
    loaded = true;
  } catch {
    if (!isCurrentRequest()) return;
    commandApprovalStatus.textContent = translate('コマンド承認を読み込めませんでした。');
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
  commandApprovalList.disabled = true;
  commandApprovalSave.disabled = true;
  commandApprovalList.setAttribute('aria-busy', 'true');
  commandApprovalStatus.textContent = translate('コマンド承認を読み込んでいます。');
  const legend = commandApprovalList.querySelector('legend');
  if (legend) commandApprovalList.replaceChildren(legend);
  else commandApprovalList.replaceChildren();
}

async function loadCommandPolicy() {
  commandPolicySave.disabled = true;
  try {
    commandPolicyJson.value = JSON.stringify(await window.ataraxia.commands.getPolicy(), null, 2);
    commandPolicyStatus.textContent = '';
  } catch {
    commandPolicyStatus.textContent = translate('コマンド許可規則を読み込めませんでした。');
  } finally {
    commandPolicySave.disabled = false;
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
    catch { setKoboldCppProcessStatus('disconnected', translate('gui_kobold_disconnected')); }
    modelSettingsStatus.textContent = '';
  } catch {
    modelParameterEditor.failLoad();
    modelSettingsStatus.textContent = translate('モデル設定を読み込めませんでした。設定ファイルと接続プロファイルを確認してください。');
  } finally {
    updateModelParameterPresetActions();
    modelSettingsSave.disabled = false;
    modelConnectionSettingsSave.disabled = false;
  }
}

koboldcppBuildDetect.addEventListener('click', async () => {
  koboldcppBuildDetect.disabled = true;
  koboldcppBuildStatus.textContent = translate('GPU情報を調べています。');
  try {
    const selection = await window.ataraxia.models.selectKoboldCppBuild(koboldcppBuildRequest.value);
    const names = selection.video_controller_names.join('、') || '名称を取得できませんでした';
    const detection = selection.detection_succeeded ? '検出成功' : '情報取得に失敗したため既定fallback';
    koboldcppBuildStatus.textContent = formatUi`${selection.build}を選択候補にしました（${detection}。${names}）。取得や起動は行っていません。`;
  } catch {
    koboldcppBuildStatus.textContent = translate('ビルド選択を確認できませんでした。選択値を確認してください。');
  } finally { koboldcppBuildDetect.disabled = false; }
});

koboldcppInstall.addEventListener('click', async () => {
  koboldcppInstall.disabled = true;
  koboldcppBuildDetect.disabled = true;
  koboldcppBuildStatus.textContent = translate('公式リリースを取得し、サイズとSHA-256を検証しています。');
  try {
    const installation = await window.ataraxia.models.installKoboldCpp(koboldcppBuildRequest.value);
    koboldcppBuildStatus.textContent = installation.simulated
      ? formatUi`合成リリースの資産選択・検証・配置経路を確認しました。実ファイルは取得していません（${installation.assetName}）。`
      : formatUi`${installation.releaseTag} の ${installation.assetName} をSHA-256検証後に配置しました（${installation.sha256}）。`;
  } catch {
    koboldcppBuildStatus.textContent = translate('KoboldCppを取得・検証できませんでした。接続、対応OS/CPU、公式リリース資産を確認してください。');
  } finally {
    koboldcppInstall.disabled = false;
    koboldcppBuildDetect.disabled = false;
  }
});

let lastKoboldCppStartupFailure;

function showKoboldCppStartupFailure(failure) {
  const reasons = {
    out_of_memory: 'モデルの読み込みに必要なメモリが不足しています。',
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
  if (reasons[failure?.reason]) details.push(translate(reasons[failure.reason]));
  if (Number.isSafeInteger(failure?.exitCode)) details.push([translate('終了コード'), failure.exitCode].join(': '));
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
  setKoboldCppProcessStatus('disconnected', translate('gui_kobold_disconnected'));
  projectStatus.textContent = details.join(' ');
}

function applyKoboldCppProcessStatus(status) {
  const running = status.state === 'running';
  const starting = status.state === 'starting';
  if (running && koboldcppConnectionIndicator.dataset.state === 'starting') {
    projectStatus.textContent = translate('KoboldCppの起動が完了しました。');
  }
  if (running || starting) lastKoboldCppStartupFailure = undefined;
  if (!running && !starting && lastKoboldCppStartupFailure) {
    setKoboldCppProcessStatus('disconnected', translate('gui_kobold_disconnected'));
    return;
  }
  setKoboldCppProcessStatus(running ? 'connected' : starting ? 'starting' : 'disconnected',
    running ? formatUi`${translate('gui_kobold_connected')}（PID ${status.pid}）`
      : starting ? translate('gui_kobold_starting') : translate('gui_kobold_disconnected'));
}

function setKoboldCppProcessStatus(state, message) {
  koboldcppConnectionIndicator.dataset.state = state;
  koboldcppProcessStatusText.textContent = message;
  koboldcppAction = ['connected', 'starting', 'stop_unconfirmed'].includes(state) ? 'stop' : 'start';
  const label = translate(koboldcppAction === 'stop' ? 'ローカルKoboldCppを停止する' : 'ローカルKoboldCppを起動する');
  koboldcppToggle.dataset.icon = koboldcppAction === 'stop' ? 'kobold-stop' : 'kobold-start';
  koboldcppToggle.setAttribute('aria-label', label);
  koboldcppToggle.dataset.tooltip = label;
  koboldcppToggle.disabled = state === 'stopping';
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
  setKoboldCppProcessStatus('starting', translate('gui_kobold_starting'));
  try {
    const status = await window.ataraxia.models.startKoboldCpp();
    if (revision !== koboldcppActionRevision) return;
    if (status.state === 'failed') {
      lastKoboldCppStartupFailure = status.failure;
      setKoboldCppProcessStatus('disconnected', translate('gui_kobold_disconnected'));
      showKoboldCppStartupFailure(status.failure);
    } else applyKoboldCppProcessStatus(status);
  } catch {
    if (revision !== koboldcppActionRevision) return;
    try { applyKoboldCppProcessStatus(await window.ataraxia.models.getKoboldCppStatus()); }
    catch {
      setKoboldCppProcessStatus('disconnected', translate('gui_kobold_disconnected'));
      projectStatus.textContent = translate('起動できませんでした。Ataraxiaログを確認してください。');
    }
  }
}

koboldcppToggle.addEventListener('click', async () => {
  if (koboldcppToggle.disabled) return;
  if (koboldcppAction === 'start') { await startKoboldCppFromUi(); return; }
  ++koboldcppActionRevision;
  lastKoboldCppStartupFailure = undefined;
  setKoboldCppProcessStatus('stopping', translate('gui_kobold_stopping'));
  try {
    await window.ataraxia.models.stopKoboldCpp();
    setKoboldCppProcessStatus('disconnected', translate('gui_kobold_disconnected'));
    projectStatus.textContent = translate('KoboldCppの停止が完了しました。');
  } catch {
    setKoboldCppProcessStatus('stop_unconfirmed', translate('停止できませんでした。Ataraxiaログを確認してください。'));
  }
});

koboldcppOpenLogs.addEventListener('click', async () => {
  koboldcppOpenLogs.disabled = true;
  koboldcppLogsStatus.textContent = translate('ログフォルダを開いています。');
  try {
    const error = await window.ataraxia.diagnostics.openLogDirectory();
    if (error) throw new Error('LOG_DIRECTORY_OPEN_FAILED');
    koboldcppLogsStatus.textContent = translate('Ataraxiaログフォルダを開きました。');
  } catch {
    koboldcppLogsStatus.textContent = translate('Ataraxiaログフォルダを開けませんでした。');
  } finally {
    koboldcppOpenLogs.disabled = false;
  }
});

void (async () => {
  const settings = await window.ataraxia.models.getSettings();
  const active = settings.connection_profiles.find((profile) => profile.id === settings.active_connection_profile_id);
  if (active?.protocol === 'koboldcpp') {
    void startKoboldCppFromUi();
  }
})().catch(() => { /* 設定読込失敗時は外部プロセスを起動しない。 */ });

function profileOption(profile) {
      const option = createUiControlElement(document, 'option');
      option.value = profile.id;
      option.textContent = formatUi`${profile.name} · ${profile.protocol} · ${profile.host}:${profile.port}`;
      return option;
}

function renderModelSettings(settings, preferredManagerId = modelProfileManageSelect.value) {
    modelSettingsSnapshot = settings;
    firstUseGuide?.invalidateConnection();
    renderModelDirectories(settings);
    renderModelSelectionStatuses(settings);
    modelProfileSelect.replaceChildren(...settings.connection_profiles.map(profileOption));
    modelProfileSelect.value = settings.active_connection_profile_id;
    modelThinkingEnabled.checked = settings.thinking_enabled;
    modelParameterFields.render(settings.request_parameters);
    modelParameterInputValid = true;
    modelParameterEditor.finishLoad(modelParameterFields.read(),
      modelParameterPresetCatalog.presets.find((preset) => preset.id === modelParameterPresetCatalog.active_preset_id));
    modelRequestParameters.value = JSON.stringify(settings.request_parameters, null, 2);
    const placeholder = createUiControlElement(document, 'option');
    placeholder.value = '';
    placeholder.textContent = translate('profileを選択');
    modelProfileManageSelect.replaceChildren(placeholder,
      ...settings.connection_profiles.map(profileOption));
    const profileId = settings.connection_profiles.some((profile) => profile.id === preferredManagerId)
      ? preferredManagerId : settings.active_connection_profile_id;
    modelProfileManageSelect.value = profileId;
    modelProfileDelete.disabled = settings.connection_profiles.length <= 1;
    modelProfileTestConnection.disabled = false;
    setModelProfileEditor(settings.connection_profiles.find((profile) => profile.id === profileId));
}

function renderModelDirectories(settings) {
  for (const control of modelControls) {
    control.list.replaceChildren();
    for (const directory of settings[control.directories] ?? []) {
      const row = document.createElement('li'); row.className = 'model-directory-row';
      const path = document.createElement('span'); path.className = 'model-directory-path'; path.textContent = directory;
      const remove = createUiControlElement(document, 'button'); remove.type = 'button';
      remove.className = 'icon-button ui-button'; remove.dataset.icon = 'remove-directory-reference';
      const label = translate('探索ディレクトリを除外') + ': ' + directory;
      remove.setAttribute('aria-label', label); remove.dataset.tooltip = label;
      remove.addEventListener('click', () => changeModelDirectory(control, directory, remove));
      row.append(path, remove); control.list.append(row);
    }
  }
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
      const placeholder = createUiControlElement(document, 'option'); placeholder.value = '';
      placeholder.textContent = kind === 'main' ? translate('生成モデルを選択') : kind === 'transcription' ? translate('音声認識モデルなし') : translate('Embeddingモデルなし');
      selector.replaceChildren(placeholder);
      for (const model of inventory) {
        const option = createUiControlElement(document, 'option'); option.value = model.path;
        option.textContent = inventory.some((entry) => entry.name === model.name && entry.path !== model.path) ? model.path : model.name;
        option.dataset.modelName = model.name; selector.append(option);
      }
      const selected = [...selector.options].find((option) => option.value && (option.value === settings[field] || option.dataset.modelName === settings[field]));
      selector.value = selected?.value ?? '';
      if (!selected && settings[field]) {
        const status = { main: koboldCppModelFileCurrent, transcription: koboldCppTranscriptionModelCurrent, embedding: koboldCppEmbeddingModelCurrent }[kind];
        status.textContent = translate('設定済み（一覧に未検出）') + ': ' + settings[field];
        // 「モデルなし」を選んだときに change が発生するよう、未検出の保存値を区別する。
        if (kind !== 'main') {
          const missing = createUiControlElement(document, 'option');
          missing.value = settings[field];
          missing.textContent = translate('設定済み（一覧に未検出）');
          missing.disabled = true;
          selector.append(missing);
          missing.selected = true;
        }
      }
    } catch {
      if (modelInventoryRefreshSequence.get(kind) === sequence) modelSettingsStatus.textContent = translate('モデル一覧を読み込めませんでした。探索ディレクトリを確認してください。');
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
    modelSettingsSnapshot = settings; firstUseGuide?.invalidateConnection(); renderModelDirectories(settings); renderModelSelectionStatuses(settings);
    await refreshKoboldCppModelInventory(settings);
    modelSettingsStatus.textContent = translate('KoboldCppモデルを保存しました。');
  } catch {
    modelSettingsStatus.textContent = translate('一覧からモデルを選択できませんでした。再読込してファイル状態を確認してください。');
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
    modelSettingsSnapshot = settings; firstUseGuide?.invalidateConnection(); renderModelDirectories(settings); renderModelSelectionStatuses(settings);
    await refreshKoboldCppModelInventory(settings, control.kind);
    modelSettingsStatus.textContent = translate('探索ディレクトリを保存しました。');
  } catch {
    modelSettingsStatus.textContent = translate('探索ディレクトリを変更できませんでした。');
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
  modelParameterPresetSelect.replaceChildren();
  for (const preset of catalog.presets) {
    const option = createUiControlElement(document, 'option'); option.value = preset.id;
    option.textContent = formatUi`${preset.name}${preset.origin === 'user' ? translate('（個人）') : translate('（内蔵）')}`;
    modelParameterPresetSelect.append(option);
  }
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
    modelParameterPresetCatalog = await window.ataraxia.models.selectParameterPreset(modelParameterPresetSelect.value);
    const settings = await window.ataraxia.models.getSettings();
    renderModelSettings(settings); renderModelParameterPresets(modelParameterPresetCatalog);
    modelSettingsStatus.textContent = translate('共有プリセットを選択しました。次の生成から適用されます。');
  } catch { modelSettingsStatus.textContent = translate('プリセットを適用できませんでした。現在のプリセット一覧を再読み込みしてください。'); }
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
    modelSettingsStatus.textContent = translate('個人プリセットを保存して選択しました。');
  } catch { modelSettingsStatus.textContent = translate('個人プリセットを保存できませんでした。名前と生成パラメータを確認してください。'); }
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
    modelSettingsStatus.textContent = translate('個人プリセットを更新しました。');
  } catch {
    modelParameterEditor.failSave();
    modelSettingsStatus.textContent = translate('個人プリセットを更新できませんでした。生成パラメータを確認してください。');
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
    modelSettingsStatus.textContent = translate('個人プリセット名を変更しました。');
  } catch { modelSettingsStatus.textContent = translate('個人プリセット名を変更できませんでした。名前を確認してください。'); }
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
    modelSettingsStatus.textContent = translate('個人プリセットを削除しました。');
  } catch { modelParameterPresetDeleteStatus.textContent = translate('個人プリセットを削除できませんでした。'); }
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
      modelSettingsStatus.textContent = translate('未保存のモデル設定があります。モデル設定を保存してからプリセットを取り込んでください。');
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
  } catch { modelSettingsStatus.textContent = translate('外部プリセットを読み込めませんでした。JSON形式と4 MiB以下のサイズを確認してください。'); }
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
  modelProfileName.value = profile?.name ?? '新しいローカル接続';
  modelProfileHost.value = profile?.host ?? '127.0.0.1';
  modelProfilePort.value = String(profile?.port ?? 5001);
  modelProfileProtocol.value = profile?.protocol ?? 'koboldcpp';
  modelProfileModelId.value = profile?.model_id ?? '';
  modelProfileGeneratePath.value = profile?.generate_path ?? '/v1/chat/completions';
  modelProfileTokenPath.value = profile?.token_count_path ?? '/api/extra/tokencount';
  modelProfileTokenFormat.value = profile?.token_count_request_format ?? 'messages';
  modelProfileTokenField.value = profile?.token_count_response_field ?? 'value';
  modelProfileEmbeddingId.value = profile?.embedding_model_id ?? '';
  modelProfileEmbeddingPath.value = profile?.embedding_path ?? '/v1/embeddings';
  const supported = new Set(profile?.input_media_types ?? []);
  for (const checkbox of modelProfileMediaTypes.querySelectorAll('input[type="checkbox"]')) {
    checkbox.checked = supported.has(checkbox.value);
  }
  modelProfileSave.textContent = modelProfileCreating ? translate('profileを追加する') : translate('profileを保存');
  modelProfileDelete.disabled = modelProfileCreating || modelSettingsSnapshot?.connection_profiles.length <= 1;
  modelProfileTestConnection.disabled = modelProfileCreating;
}

function readModelProfileEditor() {
  return {
    ...(modelProfileCreating ? {} : { id: modelProfileManageSelect.value }),
    name: modelProfileName.value,
    host: modelProfileHost.value,
    port: Number(modelProfilePort.value),
    protocol: modelProfileProtocol.value,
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

modelSettingsForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const connectionOnly = event.submitter?.id === 'model-settings-save-connection';
  if (!connectionOnly && !modelSettingsForm.reportValidity()) return;
  modelSettingsSave.disabled = true;
  modelConnectionSettingsSave.disabled = true;
  try {
    const settings = await window.ataraxia.models.updateSettings({
      active_connection_profile_id: modelProfileSelect.value,
      thinking_enabled: connectionOnly ? modelSettingsSnapshot.thinking_enabled : modelThinkingEnabled.checked,
      request_parameters: connectionOnly ? modelSettingsSnapshot.request_parameters : readModelParameterValues(),
    });
    modelSettingsSnapshot = settings;
    firstUseGuide?.invalidateConnection();
    modelProfileSelect.value = settings.active_connection_profile_id;
    modelThinkingEnabled.checked = settings.thinking_enabled;
    modelRequestParameters.value = JSON.stringify(settings.request_parameters, null, 2);
    modelSettingsStatus.textContent = translate('モデル設定を保存しました。次の生成から適用されます。');
  } catch {
    modelSettingsStatus.textContent = translate('モデル設定を保存できませんでした。接続プロファイル、思考モード、生成パラメータを確認してください。');
  } finally {
    modelSettingsSave.disabled = false;
    modelConnectionSettingsSave.disabled = false;
  }
});

modelProfileManageSelect.addEventListener('change', () => {
  const profile = modelSettingsSnapshot.connection_profiles.find((item) => item.id === modelProfileManageSelect.value);
  if (profile) setModelProfileEditor(profile);
});

modelProfileNew.addEventListener('click', () => {
  modelProfileManageSelect.value = '';
  setModelProfileEditor(undefined);
  modelProfileName.focus();
  modelProfileStatus.textContent = translate('接続先の情報を入力して追加してください。');
});

document.querySelector('#model-profile-new-llama').addEventListener('click', () => {
  modelProfileNew.click();
  modelProfileName.value = 'llama.cpp';
  modelProfilePort.value = '8080';
  modelProfileProtocol.value = 'openai-chat-completions';
  modelProfileModelId.value = 'local';
  modelProfileGeneratePath.value = '/v1/chat/completions';
  modelProfileTokenPath.value = '/tokenize';
  modelProfileTokenFormat.value = 'llama-cpp';
  modelProfileTokenField.value = 'tokens';
});

modelProfileTestConnection.addEventListener('click', async () => {
  const profileId = modelProfileManageSelect.value;
  if (!profileId) return;
  const profileName = modelSettingsSnapshot.connection_profiles.find((profile) => profile.id === profileId)?.name ?? '選択profile';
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

modelProfileEditorForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!modelProfileEditorForm.reportValidity()) return;
  const creating = modelProfileCreating;
  modelProfileSave.disabled = true;
  try {
    const settings = creating
      ? await window.ataraxia.models.createProfile(readModelProfileEditor())
      : await window.ataraxia.models.updateProfile(readModelProfileEditor());
    const profile = creating ? settings.connection_profiles.at(-1) : modelProfileManageSelect.value;
    renderModelSettings(settings, typeof profile === 'string' ? profile : profile.id);
    modelProfileStatus.textContent = creating
      ? translate('接続profileを追加しました。選択欄から有効化できます。')
      : translate('接続profileを保存しました。');
  } catch {
    modelProfileStatus.textContent = translate('接続profileを保存できませんでした。Loopback host、API path、Tokenizer契約、メディア能力を確認してください。');
  } finally {
    modelProfileSave.disabled = false;
  }
});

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
  modelProfileDeleteStatus.textContent = translate('接続profileを削除しています。');
  try {
    const settings = await window.ataraxia.models.deleteProfile(profileId);
    renderModelSettings(settings);
    modelProfileStatus.textContent = translate('接続profileを削除しました。最後のprofileは削除できません。');
    modelProfileDeleteDialog.close('deleted');
    modelProfileDelete.focus();
  } catch {
    modelProfileDeleteStatus.textContent = translate('接続profileを削除できませんでした。最後のprofileは削除できません。');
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
  list.replaceChildren();
  archivedList?.replaceChildren();
  const orderedSessions = [...getSessionBranchTree(sessions.filter((session) => !session.archived)),
    ...(showArchived ? getSessionBranchTree(sessions.filter((session) => session.archived)) : [])];
  for (const session of orderedSessions) {
    const item = createSessionRow(projectName, session, list);
    const targetList = session.archived ? (showArchived ? archivedList : null) : list;
    targetList?.append(item);
  }
  applyProjectSessionFilter();
  return sessions;
}

function createSessionRow(projectName, session, list, { recent = false } = {}) {
    const rowSuffix = recent ? '-recent' : '';
    const item = document.createElement('li');
    item.classList.add('session-row', 'sidebar-list-row');
    item.dataset.sessionBranchDepth = String(session.branch_depth);
    const button = createUiControlElement(document, 'button');
    button.type = 'button';
    button.dataset.sessionId = session.id;
    if (recent) button.dataset.recentSessionSelect = session.id;
    else button.dataset.sessionSelect = session.id;
    button.dataset.sessionPreview = 'true';
    button.dataset.projectName = projectName;
    const title = document.createElement('span');
    title.dataset.sessionLabel = '';
    title.textContent = session.title;
    const workflowStatus = document.createElement('small');
    workflowStatus.id = `session-workflow-status-${session.id}${rowSuffix}`;
    workflowStatus.dataset.sessionWorkflowStatus = session.id;
    workflowStatus.className = 'session-workflow-status';
    const stateLabel = document.createElement('small');
    stateLabel.dataset.sessionState = session.id;
    stateLabel.textContent = [session.unread ? translate('未読') : '', recent ? projectName : ''].filter(Boolean).join(' · ');
    stateLabel.hidden = !stateLabel.textContent;
    const tags = document.createElement('small');
    tags.dataset.sessionTags = session.id;
    tags.textContent = recent ? projectName : (session.tags ?? []).length ? formatUi`タグ: ${session.tags.join(' · ')}` : translate('タグなし');
    tags.hidden = recent;
    let pin;
    if (session.pinned) {
      pin = document.createElement('span');
      pin.className = 'session-pin-indicator';
      pin.setAttribute('aria-hidden', 'true');
    }
    button.replaceChildren(...(pin ? [pin] : []), title, stateLabel, tags, workflowStatus);
    setSessionWorkflowIndicator(button, workflowStatus, {
      running: isSessionWorkflowActive(projectName, session.id), statusText: translate('実行中'),
    });
    button.setAttribute('aria-label', [session.pinned ? translate('固定済み、') : '', session.unread ? translate('未読、') : '',
      session.title, recent ? projectName : '', session.tags?.length ? formatUi`タグ: ${session.tags.join(', ')}` : ''].filter(Boolean).join(' '));
    button.setAttribute('aria-pressed', String(selectedSession?.projectName === projectName
      && selectedSession.id === session.id));
    button.addEventListener('click', () => selectSession(projectName, session));
    const statusLabel = createUiControlElement(document, 'label');
    statusLabel.className = 'session-classification-control';
    statusLabel.dataset.icon = 'dialog-info';
    const statusCaption = document.createElement('span');
    statusCaption.textContent = translate('状態');
    const statusSelect = createUiControlElement(document, 'select');
    statusSelect.dataset.sessionStatus = session.id;
    statusSelect.setAttribute('aria-label', formatUi`${session.title}の状態`);
    const statusLabels = resolveUiTranslationKeys(localeData.targetLocale, ['gui_option_not_set', 'gui_session_status_backlog',
      'gui_session_status_todo', 'gui_session_status_in_progress', 'gui_session_status_waiting', 'gui_session_status_done']);
    for (const [index, value] of ['', 'backlog', 'todo', 'in_progress', 'waiting', 'done'].entries()) {
      const label = statusLabels[index];
      const option = createUiControlElement(document, 'option');
      option.value = value;
      option.textContent = label;
      statusSelect.append(option);
    }
    statusSelect.value = session.status ?? '';
    statusSelect.addEventListener('change', () => saveSessionClassification({
      select: statusSelect, previous: session.status ?? '',
      save: (value) => window.ataraxia.sessions.setStatus(projectName, session.id, value),
      success: 'セッション状態を保存しました。',
    }));
    statusLabel.append(statusCaption, statusSelect);
    const priorityLabel = createUiControlElement(document, 'label');
    priorityLabel.className = 'session-classification-control';
    priorityLabel.dataset.icon = 'dialog-warning';
    const priorityCaption = document.createElement('span');
    priorityCaption.textContent = translate('優先度');
    const prioritySelect = createUiControlElement(document, 'select');
    prioritySelect.dataset.sessionPriority = session.id;
    prioritySelect.setAttribute('aria-label', formatUi`${session.title}の優先度`);
    const priorityLabels = resolveUiTranslationKeys(localeData.targetLocale, ['gui_option_not_set', 'gui_session_priority_urgent',
      'gui_session_priority_high', 'gui_session_priority_medium', 'gui_session_priority_low']);
    for (const [index, value] of ['', 'urgent', 'high', 'medium', 'low'].entries()) {
      const label = priorityLabels[index];
      const option = createUiControlElement(document, 'option');
      option.value = value;
      option.textContent = label;
      prioritySelect.append(option);
    }
    prioritySelect.value = session.priority ?? '';
    prioritySelect.addEventListener('change', () => saveSessionClassification({
      select: prioritySelect, previous: session.priority ?? '',
      save: (value) => window.ataraxia.sessions.setPriority(projectName, session.id, value),
      success: 'セッション優先度を保存しました。',
    }));
    priorityLabel.append(priorityCaption, prioritySelect);
    const createSessionSubmenu = (kind, label) => {
      const submenuId = `session-submenu-${kind}-${session.id.replace(/[^A-Za-z0-9_-]/gu, '-')}${rowSuffix}`;
      const trigger = createUiControlElement(document, 'button');
      trigger.type = 'button';
      trigger.classList.add('session-submenu-trigger');
      trigger.dataset.sessionSubmenuTrigger = kind;
      trigger.dataset.icon = kind === 'export' ? 'save-as' : 'settings';
      trigger.textContent = label;
      trigger.setAttribute('aria-haspopup', 'true');
      trigger.setAttribute('aria-expanded', 'false');
      const popover = document.createElement('div');
      const kindClass = kind === 'agent-profile' ? 'session-agent-profile'
        : kind === 'model-parameter-preset' ? 'session-model-parameter-preset' : 'session-export-menu';
      popover.className = `project-context-menu context-submenu session-submenu ${kindClass}`;
      popover.id = submenuId;
      popover.setAttribute('popover', 'auto');
      popover.setAttribute('role', 'group');
      popover.setAttribute('aria-label', formatUi`${session.title}: ${label}`);
      popover.dataset.sessionSubmenu = kind;
      const items = document.createElement('div');
      items.className = 'context-submenu-items';
      popover.append(items);
      popover.addEventListener('toggle', (event) => {
        trigger.setAttribute('aria-expanded', String(event.newState === 'open'));
      });
      let closeTimer;
      const openSubmenu = () => {
        clearTimeout(closeTimer);
        const previousVisibility = popover.style.visibility;
        popover.style.visibility = 'hidden';
        if (!popover.matches(':popover-open')) popover.showPopover();
        const position = resolveSessionSubmenuPosition(trigger.getBoundingClientRect(), popover.getBoundingClientRect(), {
          width: window.innerWidth, height: window.innerHeight,
        });
        popover.style.left = `${Math.round(position.left)}px`;
        popover.style.top = `${Math.round(position.top)}px`;
        popover.dataset.positionSide = position.side;
        popover.style.visibility = previousVisibility;
      };
      const repositionSubmenu = () => {
        if (popover.matches(':popover-open')) openSubmenu();
      };
      popover.addEventListener('toggle', (event) => {
        if (event.newState === 'open') {
          window.addEventListener('resize', repositionSubmenu);
          window.addEventListener('scroll', repositionSubmenu, true);
        } else {
          window.removeEventListener('resize', repositionSubmenu);
          window.removeEventListener('scroll', repositionSubmenu, true);
        }
      });
      const scheduleClose = () => {
        clearTimeout(closeTimer);
        closeTimer = setTimeout(() => {
          if (!trigger.matches(':hover, :focus-within') && !popover.matches(':hover, :focus-within')) popover.hidePopover();
        }, 120);
      };
      trigger.addEventListener('pointerenter', openSubmenu);
      trigger.addEventListener('focus', openSubmenu);
      trigger.addEventListener('pointerleave', scheduleClose);
      trigger.addEventListener('blur', scheduleClose);
      popover.addEventListener('pointerenter', openSubmenu);
      popover.addEventListener('pointerleave', scheduleClose);
      return { trigger, popover, items };
    };
    const { trigger: exportMenuTrigger, popover: exportMenu, items: exportActions } = createSessionSubmenu('export', translate('会話を書き出す'));
    for (const format of ['json', 'jsonl', 'training_jsonl', 'text', 'markdown', 'csv']) {
      const [label] = resolveUiTranslationKeys(localeData.targetLocale, ['gui_export_format_' + format]);
      const exportButton = createUiControlElement(document, 'button');
      exportButton.type = 'button';
      exportButton.classList.add('button-with-icon');
      exportButton.dataset.icon = 'copy';
      exportButton.dataset.exportFormat = format;
      exportButton.dataset.exportAction = 'copy';
      exportButton.dataset.projectName = projectName;
      exportButton.dataset.exportSessionId = session.id;
      exportButton.textContent = label;
      exportButton.addEventListener('click', async () => {
        exportButton.disabled = true;
        try {
          await window.ataraxia.conversation.exportToClipboard(projectName, session.id, format);
          projectStatus.textContent = formatUiTranslation(localeData.targetLocale, 'gui_conversation_export_copy_status', session.title, label);
        } catch {
          projectStatus.textContent = formatUi`「${session.title}」の会話をコピーできませんでした。`;
        } finally {
          exportButton.disabled = false;
        }
      });
      exportActions.append(exportButton);
      const saveButton = createUiControlElement(document, 'button');
      saveButton.type = 'button';
      saveButton.classList.add('button-with-icon');
      saveButton.dataset.icon = 'save-as';
      saveButton.dataset.exportFormat = format;
      saveButton.dataset.exportAction = 'save';
      saveButton.dataset.projectName = projectName;
      saveButton.dataset.exportSessionId = session.id;
      saveButton.textContent = formatUi`${label}をファイルに保存`;
      saveButton.addEventListener('click', async () => {
        saveButton.disabled = true;
        try {
          const result = await window.ataraxia.conversation.saveToFile(projectName, session.id, format);
          projectStatus.textContent = result.status === 'saved'
            ? formatUiTranslation(localeData.targetLocale, 'gui_conversation_export_file_status', session.title, result.fileName)
            : formatUiTranslation(localeData.targetLocale, 'gui_file_save_cancelled');
        } catch {
          projectStatus.textContent = formatUi`「${session.title}」の会話をファイルに保存できませんでした。`;
        } finally {
          saveButton.disabled = false;
        }
      });
      exportActions.append(saveButton);
    }
    const importPromptsButton = createUiControlElement(document, 'button');
    importPromptsButton.type = 'button';
    importPromptsButton.dataset.icon = 'import';
    importPromptsButton.dataset.importPromptPreset = '';
    importPromptsButton.dataset.sessionId = session.id;
    importPromptsButton.textContent = translate('プロンプトを取り込む');
    importPromptsButton.setAttribute('aria-label', formatUi`${session.title}にプロンプトを取り込む`);
    importPromptsButton.addEventListener('click', () => openPromptComponentImport('session', {
      projectName, sessionId: session.id,
    }, importPromptsButton));
    const editPromptsButton = createUiControlElement(document, 'button');
    editPromptsButton.type = 'button';
    editPromptsButton.dataset.icon = 'edit-last';
    editPromptsButton.dataset.editPromptComponents = 'session';
    editPromptsButton.textContent = translate('プロンプト部品を編集');
    editPromptsButton.addEventListener('click', () => openPromptComponentEditor('session', {
      projectName, sessionId: session.id,
    }, editPromptsButton));
    const promptVersionsButton = createUiControlElement(document, 'button');
    promptVersionsButton.type = 'button';
    promptVersionsButton.dataset.icon = 'side-chat';
    promptVersionsButton.dataset.icon = 'side-chat';
    promptVersionsButton.dataset.promptVersions = 'session';
    promptVersionsButton.dataset.promptVersionSessionId = session.id;
    promptVersionsButton.textContent = translate('共通プロンプトの履歴');
    promptVersionsButton.setAttribute('aria-label', formatUi`${session.title}の共通プロンプト履歴を管理する`);
    promptVersionsButton.addEventListener('click', () => openPromptVersionManager('session', {
      projectName, sessionId: session.id, sessionTitle: session.title,
    }, promptVersionsButton));
    const managePersonalMemoriesButton = createUiControlElement(document, 'button');
    managePersonalMemoriesButton.type = 'button';
    managePersonalMemoriesButton.dataset.icon = 'project-prompt-button';
    managePersonalMemoriesButton.dataset.icon = 'project-prompt-button';
    managePersonalMemoriesButton.dataset.managePersonalMemories = '';
    managePersonalMemoriesButton.textContent = translate('個人メモリを管理');
    managePersonalMemoriesButton.setAttribute('aria-label', formatUi`${session.title}から個人メモリを管理する`);
    managePersonalMemoriesButton.addEventListener('click', () => openPersonalMemoryManagement(managePersonalMemoriesButton, sessionActionsSummary));
    const { trigger: agentProfileTrigger, popover: agentProfileDetails, items: agentProfileItems } = createSessionSubmenu('agent-profile', translate('作業プロフィールを選択'));
    const agentProfileSelect = createUiControlElement(document, 'select');
    agentProfileSelect.setAttribute('aria-label', formatUi`${session.title}の作業プロフィール`);
    const agentProfileStatus = document.createElement('span');
    agentProfileStatus.setAttribute('role', 'status');
    const agentProfileSave = createUiControlElement(document, 'button');
    agentProfileSave.type = 'button';
    agentProfileSave.dataset.icon = 'save';
    agentProfileSave.textContent = translate('選択を保存');
    connectSessionSelectionMenu({ details: agentProfileDetails, select: agentProfileSelect, saveButton: agentProfileSave,
      load: async () => {
        const [catalog, selection] = await Promise.all([
          window.ataraxia.agentProfiles.list(),
          window.ataraxia.agentProfiles.getSessionSelection(projectName, session.id),
        ]);
        const inherited = createUiControlElement(document, 'option'); inherited.value = '@inherit'; inherited.textContent = translate('プロジェクト／利用者の既定に従う');
        const none = createUiControlElement(document, 'option'); none.value = '@none'; none.textContent = translate('プロフィールを適用しない');
        agentProfileSelect.append(inherited, none);
        for (const profile of catalog.profiles) {
          const option = createUiControlElement(document, 'option'); option.value = profile.id; option.textContent = profile.name;
          agentProfileSelect.append(option);
        }
        agentProfileSelect.value = Object.hasOwn(selection, 'active_agent_profile_id')
          ? (selection.active_agent_profile_id || '@none') : '@inherit';
        if (!agentProfileSelect.value) agentProfileSelect.value = '@inherit';
        agentProfileStatus.textContent = catalog.profiles.length ? '' : translate('カタログにプロフィールがありません。先に管理画面で追加してください。');
      },
      save: async (value) => {
        const id = value === '@none' ? '' : value;
        await window.ataraxia.agentProfiles.setSession(projectName, session.id, id);
      },
      onSaved: () => { agentProfileStatus.textContent = translate('このセッションの作業プロフィール選択を保存しました。'); },
      onLoadError: () => { agentProfileStatus.textContent = translate('プロフィールを読み込めませんでした。'); },
      onSaveError: () => { agentProfileStatus.textContent = translate('選択を保存できませんでした。プロフィールの存在を確認してください。'); },
    });
    agentProfileItems.append(agentProfileSelect, agentProfileSave, agentProfileStatus);
    const { trigger: parameterPresetTrigger, popover: parameterPresetDetails, items: parameterPresetItems } = createSessionSubmenu('model-parameter-preset', translate('モデルパラメータを選択'));
    const parameterPresetSelect = createUiControlElement(document, 'select');
    parameterPresetSelect.setAttribute('aria-label', formatUi`${session.title}のモデルパラメータプリセット`);
    const parameterPresetStatus = document.createElement('span');
    parameterPresetStatus.setAttribute('role', 'status');
    const parameterPresetSave = createUiControlElement(document, 'button');
    parameterPresetSave.type = 'button';
    parameterPresetSave.dataset.icon = 'save';
    parameterPresetSave.textContent = translate('選択を保存');
    connectSessionSelectionMenu({ details: parameterPresetDetails, select: parameterPresetSelect, saveButton: parameterPresetSave,
      load: async () => {
        const selection = await window.ataraxia.models.getSessionParameterPreset(projectName, session.id);
        for (const preset of selection.presets) {
          const option = createUiControlElement(document, 'option'); option.value = preset.id;
          option.textContent = formatUi`${preset.name}${preset.origin === 'session-snapshot' ? translate('（保存済みsnapshot）') : ''}`;
          parameterPresetSelect.append(option);
        }
        parameterPresetSelect.value = selection.selected_id;
        parameterPresetStatus.textContent = '';
      },
      save: (value) => window.ataraxia.models.setSessionParameterPreset(projectName, session.id, value),
      onSaved: () => { parameterPresetStatus.textContent = translate('このセッションのモデルパラメータ選択を保存しました。'); },
      onLoadError: () => { parameterPresetStatus.textContent = translate('プリセットを読み込めませんでした。'); },
      onSaveError: () => { parameterPresetStatus.textContent = translate('選択を保存できませんでした。セッションの状態を確認してください。'); },
    });
    parameterPresetItems.append(parameterPresetSelect, parameterPresetSave, parameterPresetStatus);
    const editTagsButton = createUiControlElement(document, 'button');
    editTagsButton.type = 'button';
    editTagsButton.dataset.icon = 'edit-last';
    editTagsButton.dataset.editSessionTags = session.id;
    editTagsButton.textContent = translate('タグを編集');
    editTagsButton.addEventListener('click', () => openSessionTags(projectName, session, editTagsButton, list));
    const manageSnapshotsButton = createUiControlElement(document, 'button');
    manageSnapshotsButton.type = 'button';
    manageSnapshotsButton.dataset.icon = 'save-as';
    manageSnapshotsButton.dataset.manageSessionSnapshots = session.id;
    manageSnapshotsButton.textContent = translate('復帰点を管理');
    manageSnapshotsButton.addEventListener('click', () => openSessionSnapshotManagement(projectName, session, manageSnapshotsButton));
    const relatedConversationSearchButton = createUiControlElement(document, 'button');
    relatedConversationSearchButton.type = 'button';
    relatedConversationSearchButton.dataset.icon = 'search';
    relatedConversationSearchButton.dataset.relatedConversationSearch = session.id;
    relatedConversationSearchButton.textContent = translate('関連する会話を意味検索');
    relatedConversationSearchButton.setAttribute('aria-label', formatUi`${session.title}の関連する会話を意味検索`);
    relatedConversationSearchButton.addEventListener('click', () =>
      openRelatedConversationSearch(projectName, session, relatedConversationSearchButton));
    const editSummaryButton = createUiControlElement(document, 'button');
    editSummaryButton.type = 'button';
    editSummaryButton.dataset.icon = 'edit-last';
    editSummaryButton.dataset.editSessionSummary = session.id;
    editSummaryButton.textContent = translate('会話要約を編集');
    editSummaryButton.addEventListener('click', () => openSessionSummary(projectName, session, sessionActionsSummary));
    const restoreSummaryButton = createUiControlElement(document, 'button');
    restoreSummaryButton.type = 'button';
    restoreSummaryButton.dataset.icon = 'continue-response';
    restoreSummaryButton.dataset.restoreSessionSummary = session.id;
    restoreSummaryButton.textContent = translate('直前の要約に戻す');
    restoreSummaryButton.addEventListener('click', () => restorePreviousSessionSummary(projectName, session, restoreSummaryButton));
    const sessionFlags = document.createElement('div');
    sessionFlags.className = 'session-flag-actions';
    for (const [flag, value, label] of [
      ['pinned', !session.pinned, translate(session.pinned ? '固定を解除' : 'セッションを固定')],
      ['unread', !session.unread, translate(session.unread ? '既読にする' : '未読にする')],
      ['archived', !session.archived, translate(session.archived ? 'アーカイブから復元' : 'アーカイブ')],
    ]) {
      const flagButton = createUiControlElement(document, 'button');
      flagButton.type = 'button';
      flagButton.dataset.sessionFlag = flag;
      flagButton.dataset.icon = flag === 'pinned' ? (value ? 'pin' : 'unpin')
        : flag === 'unread' ? 'dialog-info' : 'folder-open';
      flagButton.dataset.sessionId = session.id;
      flagButton.textContent = label;
      flagButton.addEventListener('click', async () => {
        flagButton.disabled = true;
        try {
          const save = flag === 'pinned' ? window.ataraxia.sessions.setPinned
            : flag === 'archived' ? window.ataraxia.sessions.setArchived : window.ataraxia.sessions.setUnread;
          await save(projectName, session.id, value);
          projectStatus.textContent = flag === 'archived' ? (value ? translate('セッションをアーカイブしました。') : translate('セッションを復元しました。'))
            : flag === 'pinned' ? (value ? translate('セッションを固定しました。') : translate('セッションの固定を解除しました。'))
              : (value ? translate('セッションを未読にしました。') : translate('セッションを既読にしました。'));
          await Promise.all([refreshSessions(projectName, list), refreshRecentSessions()]);
        } catch {
          projectStatus.textContent = translate('セッション状態を保存できませんでした。');
        } finally { flagButton.disabled = false; }
      });
      sessionFlags.append(flagButton);
    }
    const sessionActions = document.createElement('div');
    sessionActions.className = 'project-context-menu session-management-menu';
    sessionActions.id = `session-actions-${session.id}${rowSuffix}`;
    sessionActions.setAttribute('popover', 'auto');
    sessionActions.dataset.sessionActions = session.id;
    sessionActions.setAttribute('role', 'group');
    sessionActions.setAttribute('aria-label', formatUi`${session.title}のその他の操作`);
    const sessionActionsSummary = createUiControlElement(document, 'button');
    sessionActionsSummary.type = 'button';
    sessionActionsSummary.classList.add('icon-button', 'session-actions-trigger');
    sessionActionsSummary.dataset.sessionActionsTrigger = session.id;
    sessionActionsSummary.dataset.icon = 'more';
    sessionActionsSummary.dataset.tooltip = translate('その他の操作');
    sessionActionsSummary.setAttribute('aria-label', formatUi`${session.title}のその他の操作`);
    sessionActionsSummary.setAttribute('aria-haspopup', 'true');
    sessionActionsSummary.setAttribute('aria-expanded', 'false');
    sessionActionsSummary.setAttribute('popovertarget', sessionActions.id);
    let sessionActionsAnchorRect;
    const positionSessionActions = (anchorRect) => {
      sessionActions.style.position = 'fixed';
      sessionActions.style.setProperty('position-area', 'none');
      sessionActions.style.visibility = 'hidden';
      const position = resolveSessionSubmenuPosition(anchorRect, sessionActions.getBoundingClientRect(), {
        width: window.innerWidth, height: window.innerHeight,
      });
      sessionActions.style.left = `${Math.round(position.left)}px`;
      sessionActions.style.top = `${Math.round(position.top)}px`;
      sessionActions.dataset.positionSide = position.side;
      sessionActions.style.visibility = '';
    };
    sessionActions.addEventListener('toggle', (event) => {
      sessionActionsSummary.setAttribute('aria-expanded', String(event.newState === 'open'));
      if (event.newState === 'open') {
        // 開いたpopoverの寸法を取得して配置を確定する。描画フレームの発生に依存させない。
        if (sessionActions.matches(':popover-open')) {
          positionSessionActions(sessionActionsAnchorRect ?? sessionActionsSummary.getBoundingClientRect());
        }
      } else {
        sessionActions.style.removeProperty('left');
        sessionActions.style.removeProperty('top');
        sessionActions.style.removeProperty('position-area');
        sessionActions.style.removeProperty('position');
        sessionActions.style.removeProperty('visibility');
        sessionActions.removeAttribute('data-position-side');
        sessionActionsAnchorRect = undefined;
      }
    });
    item.addEventListener('contextmenu', (event) => {
      event.preventDefault();
      event.stopPropagation();
      if (sessionActions.matches(':popover-open')) return;

      sessionActionsAnchorRect = { left: event.clientX, right: event.clientX,
        top: event.clientY, bottom: event.clientY };
      positionSessionActions(sessionActionsAnchorRect);
      sessionActions.showPopover();
      sessionActionsSummary.focus();
    });
    const sessionActionControls = document.createElement('div');
    sessionActionControls.className = 'session-management-controls';
    const createSessionMenuGroup = (name) => {
      const group = document.createElement('div');
      group.className = 'session-menu-group';
      group.dataset.sessionMenuGroup = name;
      group.setAttribute('role', 'group');
      return group;
    };
    const identityGroup = createSessionMenuGroup('identity');
    const conversationGroup = createSessionMenuGroup('conversation');
    const checkpointGroup = createSessionMenuGroup('checkpoints');
    const promptGroup = createSessionMenuGroup('prompts');
    const configurationGroup = createSessionMenuGroup('configuration');
    const destructiveGroup = createSessionMenuGroup('danger');
    const renameSessionButton = createUiControlElement(document, 'button');
    renameSessionButton.type = 'button';
    renameSessionButton.classList.add('button-with-icon');
    renameSessionButton.dataset.icon = 'rename-session';
    renameSessionButton.dataset.renameSession = '';
    renameSessionButton.textContent = translate('名前変更');
    renameSessionButton.addEventListener('click', () => openSessionRename(projectName, session, sessionActionsSummary, list));
    const deleteSessionButton = createUiControlElement(document, 'button');
    deleteSessionButton.type = 'button';
    deleteSessionButton.dataset.icon = 'trash';
    deleteSessionButton.dataset.deleteSession = '';
    deleteSessionButton.textContent = translate('セッションを削除する');
    deleteSessionButton.addEventListener('click', () => openSessionDelete(projectName, session, sessionActionsSummary, list));
    identityGroup.append(renameSessionButton, statusLabel, priorityLabel, sessionFlags);
    const sessionSideChatButton = createUiControlElement(document, 'button');
    sessionSideChatButton.type = 'button';
    sessionSideChatButton.dataset.icon = 'side-chat';
    sessionSideChatButton.dataset.sessionSideChat = session.id;
    sessionSideChatButton.textContent = translate('サイドチャットを開く');
    sessionSideChatButton.addEventListener('click', async () => {
      try {
        const conversation = await window.ataraxia.conversation.get(projectName, session.id);
        openTemporaryChat('side', createTemporaryChatStateFromConversation(conversation), sessionActionsSummary);
      } catch { projectStatus.textContent = translate('サイドチャットの初期文脈を準備できませんでした。'); }
    });
    conversationGroup.append(sessionSideChatButton, relatedConversationSearchButton, editSummaryButton, restoreSummaryButton, editTagsButton, exportMenuTrigger);
    checkpointGroup.append(manageSnapshotsButton);
    promptGroup.append(createCommonPromptButton({ scope: 'session', projectName, sessionId: session.id }),
      editPromptsButton, importPromptsButton, promptVersionsButton);
    const roleplayButton = createUiControlElement(document, 'button');
    roleplayButton.type = 'button';
    roleplayButton.dataset.icon = 'dialog-text';
    roleplayButton.textContent = translate('ロールプレイ設定');
    roleplayButton.addEventListener('click', () => { void roleplayUi.select(projectName, session.id).catch(() => {
      projectStatus.textContent = translate('操作を完了できませんでした。');
    }); });
    configurationGroup.append(managePersonalMemoriesButton, agentProfileTrigger, parameterPresetTrigger, roleplayButton);
    destructiveGroup.append(deleteSessionButton);
    sessionActionControls.append(identityGroup, conversationGroup, checkpointGroup, promptGroup, configurationGroup, destructiveGroup);
    const sessionCommandApprovalsButton = createUiControlElement(document, 'button');
    sessionCommandApprovalsButton.type = 'button';
    sessionCommandApprovalsButton.dataset.icon = 'checkbox-checked';
    sessionCommandApprovalsButton.dataset.sessionCommandApprovals = '';
    sessionCommandApprovalsButton.textContent = translate('このセッションのコマンド承認');
    sessionCommandApprovalsButton.addEventListener('click', async () => {
      commandApprovalTarget = { projectName, sessionId: session.id };
      commandApprovalDialog.showModal();
      await refreshCommandApprovals(undefined, { ...session, projectName });
    });
    configurationGroup.append(sessionCommandApprovalsButton);
    const sessionRagButton = createUiControlElement(document, 'button');
    sessionRagButton.type = 'button'; sessionRagButton.dataset.icon = 'search';
    sessionRagButton.dataset.sessionRagSettings = '';
    sessionRagButton.textContent = translate('RAG設定');
    sessionRagButton.addEventListener('click', () => {
      void openRagSettingsDialog({ projectName, sessionId: session.id, focusTarget: sessionActionsSummary,
        dialogLayer, translate, notify: (message) => { projectStatus.textContent = message; } });
    });
    configurationGroup.append(sessionRagButton);
    sessionActions.append(sessionActionControls, agentProfileDetails, parameterPresetDetails, exportMenu);
    sessionActions.addEventListener('click', (event) => {
      const button = event.target.closest('button');
      if (button?.matches('[data-session-submenu-trigger]')) return;
      if (button && sessionActions.matches(':popover-open')) sessionActions.hidePopover();
    });
    sessionActions.addEventListener('change', (event) => {
      if (event.target.matches('select') && !event.target.closest('.session-submenu')
          && sessionActions.matches(':popover-open')) sessionActions.hidePopover();
    });
    item.append(button, sessionActionsSummary, sessionActions);
    return item;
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
        selectedSessionStatus.textContent = formatUi`${projectName} / ${refreshedSession.title}`;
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
    recentSessionList.replaceChildren();
    for (const entry of sessions) {
      const projectList = getProjectRows().find((row) => row.dataset.projectName === entry.projectName)
        ?.querySelector('.project-sessions > ul') ?? document.createElement('ul');
      recentSessionList.append(createSessionRow(entry.projectName, entry.session, projectList, { recent: true }));
    }
    recentSessionDetails.hidden = sessions.length === 0;
    recentSessionStatus.textContent = '';
    applyProjectSessionFilter();
  } catch {
    if (refreshRevision !== recentSessionRefreshRevision) return;
    recentSessionList?.replaceChildren();
    if (recentSessionDetails) recentSessionDetails.hidden = false;
    if (recentSessionStatus) recentSessionStatus.textContent = translate('最近のセッション一覧を読み込めませんでした。');
  }
}

async function saveSessionClassification({ select, previous, save, success }) {
  select.disabled = true;
  try {
    await save(select.value);
    projectStatus.textContent = translate(success);
  } catch (error) {
    select.value = previous;
    projectStatus.textContent = error?.code === 'SESSION_ACTIVITY_ACTIVE'
      ? translate('このセッションは実行中のため変更できません。')
      : translate('セッション状態を保存できませんでした。');
  } finally { select.disabled = false; }
}

function openSessionTags(projectName, session, trigger, list) {
  if (sessionTagsDialog.open || pendingSessionTagEdit) return;
  pendingSessionTagEdit = { projectName, sessionId: session.id, trigger, list };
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
    await window.ataraxia.sessions.setTags(pendingSessionTagEdit.projectName, pendingSessionTagEdit.sessionId, sessionTagsInput.value);
    const pending = pendingSessionTagEdit;
    sessionTagsDialog.close('saved');
    await refreshSessions(pending.projectName, pending.list);
    projectStatus.textContent = translate('セッションタグを保存しました。');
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
    sessionSnapshotList.replaceChildren();
    for (const checkpoint of checkpoints) {
      const item = document.createElement('li');
      const detail = document.createElement('div');
      const name = document.createElement('strong');
      name.textContent = checkpoint.checkpoint_name;
      const captured = document.createElement('small');
      captured.textContent = new Date(checkpoint.captured_at).toLocaleString();
      detail.append(name, captured);
      const actions = document.createElement('div');
      actions.className = 'session-snapshot-item-actions';
      for (const [operation, label] of [['restore', '復元'], ['delete', '削除']]) {
        const action = createUiControlElement(document, 'button');
        action.type = 'button';
        action.dataset.snapshotAction = operation;
        action.textContent = translate(label);
        action.setAttribute('aria-label', formatUi`${label}: ${checkpoint.checkpoint_name}`);
        action.addEventListener('click', () => openSessionSnapshotConfirmation(operation, checkpoint, action));
        actions.append(action);
      }
      item.append(detail, actions);
      sessionSnapshotList.append(item);
    }
    if (checkpoints.length === 0) {
      const empty = document.createElement('li');
      empty.textContent = translate('このセッションに復帰点はありません。');
      sessionSnapshotList.append(empty);
    }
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
  sessionSnapshotConfirmAction.textContent = translate(operation === 'restore' ? 'この復帰点を復元する'
    : operation === 'delete' ? 'この復帰点を削除する' : '未参照blobを削除する');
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
  sessionSnapshotList.replaceChildren();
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
      projectStatus.textContent = formatUi`復帰点「${pending.checkpoint.checkpoint_name}」を復元しました。`;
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
    projectStatus.textContent = translate('プロンプトを取り込めませんでした。JSON形式、内容、ファイルサイズを確認してください。');
  } finally {
    trigger.disabled = false;
  }
}

async function openPromptComponentEditor(scope, target, trigger) {
  trigger.disabled = true;
  try {
    const catalog = await window.ataraxia.promptComponents.prepareEdit({ scope, target });
    await reviewPromptComponents(scope, target, trigger, catalog, true);
  } catch {
    projectStatus.textContent = translate('プロンプト部品を読み込めませんでした。');
  } finally {
    trigger.disabled = false;
    if (trigger.isConnected) trigger.focus();
  }
}

async function reviewPromptComponents(scope, target, trigger, preview, editing) {
    document.querySelector('#prompt-component-import-title').textContent = translate(editing ? 'プロンプト部品を編集' : 'SillyTavern Prompt Managerを取り込む');
    promptComponentImportJson.value = JSON.stringify(preview.components, null, 2);
    const ignored = preview.ignored_entries?.length ?? 0;
    promptComponentImportSummary.textContent = editing ? formatUi`プロンプト部品 ${preview.components.length} 件。JSONを編集して保存できます。`
      : formatUi`取り込み候補 ${preview.imported_count} 件、保存後合計 ${preview.component_count} 件、未対応または無効な項目 ${ignored} 件。`;
    promptComponentImportStatus.textContent = ignored > 0
      ? formatUi`未対応・無効項目: ${preview.ignored_entries.map((entry) => typeof entry === 'string' ? entry : entry.name || entry.reason || '項目').join('、')}` : '';
    promptComponentImportDialog.showModal();
    promptComponentImportJson.focus();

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
          : translate('プロンプトの取込をキャンセルしました。設定は変更されていません。');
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
          const components = JSON.parse(promptComponentImportJson.value);
          const saved = await window.ataraxia.promptComponents.saveImport({
            scope, target, catalogFingerprint: preview.catalog_fingerprint, components,
          });
          projectStatus.textContent = formatUi`プロンプトコンポーネント ${saved.component_count} 件を保存しました。`;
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
        projectStatus.textContent = translate('Msty取込をキャンセルしました。設定は変更されていません。'); finish();
      };
      const cancelEvent = (event) => { event.preventDefault(); cancel(); };
      const submit = async (event) => {
        event.preventDefault(); mstyImportSave.disabled = true;
        try {
          const catalog = JSON.parse(mstyImportJson.value);
          const saved = await window.ataraxia.mstyPrompts.saveImport({ projectName, fingerprint: preview.fingerprint, catalog });
          quickRequestCatalogs.set(projectName, saved.quick_requests);
          projectStatus.textContent = formatUi`Msty取込を保存しました（prompt ${saved.prompt_component_count}件、quick request ${saved.quick_request_count}件、回答改訂 ${saved.response_refinement_count}件）。`;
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
    projectStatus.textContent = translate('Msty Prompt Libraryを読み込めませんでした。フォルダー構成、UTF-8、サイズ上限を確認してください。');
  } finally { trigger.disabled = false; }
}

async function openKnowledgeNoteCatalog(projectName, trigger, importing) {
  trigger.disabled = true;
  try {
    const preview = importing ? await window.ataraxia.knowledgeNotes.previewImport(projectName)
      : await window.ataraxia.knowledgeNotes.prepareEdit(projectName);
    if (!preview || preview.status === 'cancelled') return;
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

async function openPersonalMemoryManagement(trigger, returnFocus = trigger) {
  personalMemoryManageFocusTarget = returnFocus;
  trigger.disabled = true;
  try {
    const preview = await window.ataraxia.personalMemories.preview();
    personalMemoryCatalogJson.value = JSON.stringify(preview.catalog, null, 2);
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
  } catch { projectStatus.textContent = translate('個人メモリを読み込めませんでした。保存ファイルを確認してください。'); }
  finally { trigger.disabled = false; }
}

async function openAgentProfileManagement() {
  let restoreFocus = false;
  agentProfileManageOpen.disabled = true;
  try {
    const preview = await window.ataraxia.agentProfiles.preview();
    agentProfileCatalogJson.value = JSON.stringify(preview.catalog, null, 2);
    agentProfileManageStatus.textContent = '';
    agentProfileManageDialog.showModal();
    agentProfileCatalogJson.focus();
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
  } catch { projectStatus.textContent = translate('作業プロフィールを読み込めませんでした。保存ファイルを確認してください。'); }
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
    const excluded = [...(preview.ignored_fields ?? []).map((name) => `field: ${name}`), ...(preview.ignored_files ?? []).map((name) => `file: ${name}`)];
    if (preview.character_book) excluded.push('Character Book（Lorebook）は取り込みません');
    agentProfileImportSummary.textContent = formatUi`${preview.source_format} · ${preview.profiles.length}件。除外: ${excluded.length ? excluded.join('、') : translate('なし')}`;
    agentProfileImportStatus.textContent = '';
    agentProfileImportFocusTarget = trigger;
    focusRevision = ++agentProfileImportFocusRevision;
    agentProfileImportDialog.showModal();
    agentProfileImportJson.focus();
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
            candidateProfiles: preview.profiles, reviewedProfiles: JSON.parse(agentProfileImportJson.value) });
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
  const revision = ++personalMemorySearchRevision;
  personalMemoryInsertConfirm.disabled = true;
  try {
    const result = await window.ataraxia.personalMemories.search({ query: personalMemorySearchQuery.value,
      path: personalMemorySearchPath.value, type: personalMemorySearchType.value });
    if (revision !== personalMemorySearchRevision || !personalMemoryInsertDialog.open) return;
    personalMemoryResultSelect.replaceChildren();
    for (const entry of result.entries) {
      const option = createUiControlElement(document, 'option');
      option.value = entry.id;
      option.textContent = formatUi`${entry.type}${entry.path ? ` / ${entry.path}` : ''} · ${entry.text.slice(0, 120)}`;
      personalMemoryResultSelect.append(option);
    }
    personalMemoryInsertStatus.textContent = result.status === 'empty' ? translate('一致する個人メモリがありません。') : formatUi`${result.entries.length}件見つかりました。`;
    personalMemoryInsertConfirm.disabled = result.status !== 'ready';
    if (result.entries.length === 1) personalMemoryResultSelect.selectedIndex = 0;
  } catch {
    if (revision !== personalMemorySearchRevision || !personalMemoryInsertDialog.open) return;
    personalMemoryResultSelect.replaceChildren();
    personalMemoryInsertStatus.textContent = translate('検索条件を確認してください。');
  }
}

personalMemoryInsertButton.addEventListener('click', async () => {
  if (!selectedSession) return;
  personalMemorySearchQuery.value = '';
  personalMemorySearchPath.value = '';
  personalMemorySearchType.value = '';
  personalMemoryInsertDialog.showModal();
  await searchPersonalMemoryCandidates();
  personalMemorySearchQuery.focus();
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
  if (!chosenId) return;
  personalMemoryInsertConfirm.disabled = true;
  try {
    const item = await window.ataraxia.personalMemories.formatInsertion(chosenId);
    if (!item) { personalMemoryInsertStatus.textContent = translate('選択したメモリは削除されています。もう一度検索してください。'); return; }
    const start = conversationRequest.selectionStart ?? conversationRequest.value.length;
    const end = conversationRequest.selectionEnd ?? start;
    const prefix = start > 0 && !conversationRequest.value.slice(0, start).endsWith('\n') ? '\n\n' : '';
    const insertion = `${prefix}${item.text}`;
    if (conversationRequest.value.length - (end - start) + insertion.length > 32_768) {
      personalMemoryInsertStatus.textContent = translate('挿入後の依頼が文字数上限を超えるため挿入できません。'); return;
    }
    conversationRequest.setRangeText(insertion, start, end, 'end');
    personalMemoryInsertDialog.close('inserted');
    conversationRequest.focus();
    projectStatus.textContent = formatUi`${item.type}${item.path ? ` / ${item.path}` : ''}の出典ラベル付き個人メモリを依頼の下書きへ挿入しました。送信はしていません。`;
  } catch { personalMemoryInsertStatus.textContent = translate('個人メモリを挿入できませんでした。下書きは変更されていません。'); }
  finally { personalMemoryInsertConfirm.disabled = personalMemoryResultSelect.options.length === 0; }
});

async function renderProjects(names, refreshRevision) {
  for (const dialog of dialogLayer.querySelectorAll('.project-rename-dialog, .archived-session-dialog, .quick-request-manager, .project-agent-profile-dialog')) {
    if (!dialog.open) dialog.remove();
  }
  projectList.replaceChildren();
  for (const name of names) {
    const item = document.createElement('li');
    item.classList.add('session-group-spacing');
    item.dataset.projectName = name;
    item.dataset.projectRow = '';
    const title = document.createElement('span');
    title.dataset.projectLabel = '';
    title.textContent = name;
    const projectAccordion = createUiControlElement(document, 'button');
    projectAccordion.type = 'button';
    projectAccordion.classList.add('project-accordion-trigger');
    projectAccordion.dataset.projectAccordion = '';
    projectAccordion.dataset.tooltip = name;
    projectAccordion.setAttribute('aria-expanded', 'true');
    projectAccordion.setAttribute('aria-controls', `project-sessions-${name}`);
    projectAccordion.append(title);
    const renameButton = createUiControlElement(document, 'button');
    renameButton.type = 'button';
    renameButton.dataset.icon = 'rename-project';
    renameButton.dataset.renameProject = '';
    renameButton.textContent = translate('名前変更');
    const renameDialog = createUiControlElement(document, 'dialog');
    dialogLayer.append(renameDialog);
    renameDialog.classList.add('project-rename-dialog');
    renameDialog.id = `project-rename-dialog-${name}-${window.crypto.randomUUID()}`;
    renameButton.dataset.renameDialogId = renameDialog.id;
    const renameTitle = document.createElement('h2');
    renameTitle.id = `project-rename-title-${name}`;
    renameTitle.textContent = translate('プロジェクト名を変更');
    renameDialog.setAttribute('aria-labelledby', renameTitle.id);
    const renameError = document.createElement('p');
    renameError.className = 'dialog-error';
    renameError.setAttribute('role', 'alert');
    renameError.id = `project-rename-error-${name}`;
    renameDialog.setAttribute('aria-describedby', renameError.id);
    const renameForm = document.createElement('form');
    const renameLabel = createUiControlElement(document, 'label');
    const renameInput = createUiControlElement(document, 'input');
    renameInput.dataset.renameInput = '';
    renameInput.required = true;
    renameInput.maxLength = 64;
    renameInput.pattern = '[A-Za-z0-9][A-Za-z0-9_\\-]{0,63}';
    renameLabel.textContent = formatUi`${name}の新しい名前`;
    renameLabel.append(renameInput);
    const renameSubmit = createUiControlElement(document, 'button');
    renameSubmit.type = 'submit';
    renameSubmit.textContent = translate('変更する');
    const renameCancel = createUiControlElement(document, 'button');
    renameCancel.type = 'button';
    renameCancel.textContent = translate('キャンセル');
    renameForm.append(renameLabel, renameError, renameSubmit, renameCancel);
    renameDialog.append(renameTitle, renameForm);
    const actions = document.createElement('div');
    actions.className = 'project-actions';
    const projectRow = document.createElement('div');
    projectRow.className = 'project-row sidebar-list-row';
    const projectActionsMenu = document.createElement('div');
    projectActionsMenu.className = 'project-context-menu';
    projectActionsMenu.id = `project-actions-${name}`;
    projectActionsMenu.setAttribute('popover', 'auto');
    projectActionsMenu.setAttribute('role', 'group');
    projectActionsMenu.setAttribute('aria-label', formatUi`${name}のプロジェクト操作`);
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
    const projectActionsTrigger = createUiControlElement(document, 'button');
    projectActionsTrigger.type = 'button';
    projectActionsTrigger.classList.add('icon-button', 'project-actions-trigger');
    projectActionsTrigger.dataset.icon = 'more';
    projectActionsTrigger.dataset.projectActionsTrigger = '';
    projectActionsTrigger.dataset.tooltip = translate('プロジェクトの操作');
    projectActionsTrigger.setAttribute('aria-label', formatUi`${name}のプロジェクト操作`);
    projectActionsTrigger.setAttribute('aria-haspopup', 'true');
    projectActionsTrigger.setAttribute('aria-expanded', 'false');
    projectActionsTrigger.setAttribute('popovertarget', projectActionsMenu.id);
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
    const deleteProjectButton = createUiControlElement(document, 'button');
    deleteProjectButton.type = 'button';
    deleteProjectButton.dataset.icon = 'trash';
    deleteProjectButton.dataset.deleteProject = '';
    deleteProjectButton.textContent = translate('プロジェクトを削除する');
    deleteProjectButton.addEventListener('click', () => openProjectDeleteConfirmation(name, projectActionsTrigger));
    projectActionsMenu.append(renameButton);
    const archivedSessionsButton = createUiControlElement(document, 'button');
    archivedSessionsButton.type = 'button';
    archivedSessionsButton.dataset.icon = 'folder-open';
    archivedSessionsButton.dataset.viewArchivedSessions = '';
    archivedSessionsButton.textContent = translate('アーカイブ済みセッション');
    const archivedSessionsDialog = createUiControlElement(document, 'dialog');
    dialogLayer.append(archivedSessionsDialog);
    archivedSessionsDialog.classList.add('archived-session-dialog');
    archivedSessionsDialog.id = `archived-sessions-dialog-${name}`;
    const archivedSessionsTitle = document.createElement('h2');
    archivedSessionsTitle.id = `archived-sessions-title-${name}`;
    archivedSessionsTitle.textContent = translate('アーカイブ済みセッション');
    archivedSessionsDialog.setAttribute('aria-labelledby', archivedSessionsTitle.id);
    const archivedSessionsHeader = document.createElement('div');
    archivedSessionsHeader.className = 'ui-dialog-header';
    const archivedSessionsClose = createUiControlElement(document, 'button');
    archivedSessionsClose.type = 'button';
    archivedSessionsClose.classList.add('icon-button');
    archivedSessionsClose.dataset.icon = 'dialog-close';
    archivedSessionsClose.dataset.tooltip = translate('閉じる');
    archivedSessionsClose.setAttribute('aria-label', translate('閉じる'));
    archivedSessionsClose.addEventListener('click', () => archivedSessionsDialog.close('cancel'));
    archivedSessionsHeader.append(archivedSessionsClose, archivedSessionsTitle);
    const archivedSessionsContent = document.createElement('div');
    archivedSessionsContent.className = 'project-sessions archived-session-browser';
    const archivedSessionList = document.createElement('ul');
    archivedSessionList.dataset.archivedSessionList = '';
    archivedSessionList.setAttribute('aria-label', formatUi`${name}のアーカイブ済みセッション一覧`);
    archivedSessionList.setAttribute('aria-live', 'polite');
    archivedSessionList.setAttribute('aria-relevant', 'additions removals');
    archivedSessionList.tabIndex = -1;
    archivedSessionsContent.append(archivedSessionList);
    archivedSessionsDialog.append(archivedSessionsHeader, archivedSessionsContent);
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
        projectStatus.textContent = translate('セッション一覧を読み込めませんでした。');
      } finally { archivedSessionsButton.disabled = false; }
    });
    projectActionsMenu.addEventListener('click', (event) => {
      const actionButton = event.target.closest('button');
      if (!actionButton) return;
      closeProjectContextMenu(projectActionsMenu);
    });
    const projectQuickCreateSession = createUiControlElement(document, 'button');
    projectQuickCreateSession.type = 'button';
    projectQuickCreateSession.classList.add('icon-button', 'project-quick-create-session');
    projectQuickCreateSession.dataset.icon = 'new-session';
    projectQuickCreateSession.dataset.tooltip = translate('新しいセッション');
    projectQuickCreateSession.setAttribute('aria-label', formatUi`${name}に新しいセッションを作成`);
    projectQuickCreateSession.addEventListener('click', () => createProjectSession(name, projectQuickCreateSession));
    actions.append(projectQuickCreateSession, projectActionsTrigger, projectActionsMenu);
    projectRow.append(projectAccordion, actions);
    const sessionsSection = document.createElement('div');
    sessionsSection.className = 'project-sessions';
    sessionsSection.id = `project-sessions-${name}`;
    connectProjectAccordion(projectAccordion, sessionsSection, true);
    const createSessionButton = createUiControlElement(document, 'button');
    createSessionButton.type = 'button';
    createSessionButton.dataset.icon = 'new-session';
    createSessionButton.dataset.createSession = '';
    createSessionButton.textContent = translate('新しいセッション');
    projectActionsMenu.append(createSessionButton);
    const importConversationButton = createUiControlElement(document, 'button');
    importConversationButton.type = 'button';
    importConversationButton.dataset.icon = 'import';
    importConversationButton.dataset.importConversation = '';
    importConversationButton.textContent = translate('会話をインポート');
    const importPromptPresetsButton = createUiControlElement(document, 'button');
    importPromptPresetsButton.type = 'button';
    importPromptPresetsButton.dataset.icon = 'import';
    importPromptPresetsButton.dataset.importPromptPreset = '';
    importPromptPresetsButton.textContent = translate('プロンプトを取り込む');
    importPromptPresetsButton.addEventListener('click', () => openPromptComponentImport('project', name, importPromptPresetsButton));
    const editPromptComponentsButton = createUiControlElement(document, 'button');
    editPromptComponentsButton.type = 'button';
    editPromptComponentsButton.dataset.icon = 'edit-last';
    editPromptComponentsButton.dataset.editPromptComponents = 'project';
    editPromptComponentsButton.textContent = translate('プロンプト部品を編集');
    editPromptComponentsButton.addEventListener('click', () => openPromptComponentEditor('project', name, editPromptComponentsButton));
    const promptVersionsButton = createUiControlElement(document, 'button');
    promptVersionsButton.type = 'button';
    promptVersionsButton.dataset.icon = 'side-chat';
    promptVersionsButton.dataset.promptVersions = 'project';
    promptVersionsButton.textContent = translate('共通プロンプトの履歴');
    promptVersionsButton.addEventListener('click', () => openPromptVersionManager('project', name, promptVersionsButton));
    const importMstyButton = createUiControlElement(document, 'button');
    importMstyButton.type = 'button';
    importMstyButton.dataset.icon = 'import';
    importMstyButton.dataset.importMstyPrompts = '';
    importMstyButton.textContent = translate('Msty Prompt Libraryを取り込む');
    importMstyButton.addEventListener('click', () => openMstyPromptImport(name, importMstyButton));
    const editKnowledgeNotesButton = createUiControlElement(document, 'button');
    editKnowledgeNotesButton.type = 'button';
    editKnowledgeNotesButton.dataset.icon = 'dialog-text';
    editKnowledgeNotesButton.dataset.editKnowledgeNotes = '';
    editKnowledgeNotesButton.textContent = translate('知識メモを編集');
    editKnowledgeNotesButton.addEventListener('click', () => openKnowledgeNoteCatalog(name, editKnowledgeNotesButton, false));
    const importKnowledgeNotesButton = createUiControlElement(document, 'button');
    importKnowledgeNotesButton.type = 'button';
    importKnowledgeNotesButton.dataset.icon = 'import';
    importKnowledgeNotesButton.dataset.importKnowledgeNotes = '';
    importKnowledgeNotesButton.textContent = translate('知識メモを取り込む');
    importKnowledgeNotesButton.addEventListener('click', () => openKnowledgeNoteCatalog(name, importKnowledgeNotesButton, true));
    const quickRequestManageButton = createUiControlElement(document, 'button');
    const refinementManageButton = createUiControlElement(document, 'button');
    refinementManageButton.type = 'button';
    refinementManageButton.dataset.icon = 'edit-last';
    refinementManageButton.dataset.refinementManage = '';
    refinementManageButton.textContent = translate('改訂テンプレートを管理');
    refinementManageButton.addEventListener('click', () => { void openRefinementManager(name, projectActionsTrigger); });
    quickRequestManageButton.type = 'button';
    quickRequestManageButton.dataset.icon = 'session-prompt-button';
    quickRequestManageButton.dataset.quickRequestManage = '';
    quickRequestManageButton.textContent = translate('クイックリクエストを管理');
    const quickRequestManager = createQuickRequestManager(name, quickRequestManageButton, projectActionsTrigger);
    const projectProfileButton = createUiControlElement(document, 'button');
    projectProfileButton.type = 'button';
    projectProfileButton.dataset.icon = 'settings';
    projectProfileButton.dataset.projectAgentProfile = '';
    projectProfileButton.textContent = translate('プロジェクト既定の作業プロフィール');
    const projectProfileDialog = createUiControlElement(document, 'dialog');
    projectProfileDialog.classList.add('project-agent-profile-dialog');
    projectProfileDialog.hidden = true;
    projectProfileDialog.id = `project-agent-profile-${name}-${window.crypto.randomUUID()}`;
    const projectProfileTitle = document.createElement('h2');
    projectProfileTitle.id = `project-agent-profile-title-${name}-${window.crypto.randomUUID()}`;
    projectProfileTitle.textContent = translate('プロジェクト内の既定作業プロフィール');
    projectProfileDialog.setAttribute('aria-labelledby', projectProfileTitle.id);
    const projectProfileDescription = document.createElement('p');
    projectProfileDescription.textContent = translate('これはプロンプトに追加する作業上の指示（プロフィール名・説明・指示本文）です。プロフィール管理で追加・取り込み済みのものが候補に並び、未登録なら「利用者の既定に従う」のみ表示されます。Sessionごとの指定があればそちらを優先します。');
    const projectProfileLabel = createUiControlElement(document, 'label');
    projectProfileLabel.textContent = translate('プロジェクト既定の作業プロフィール');
    const projectProfileSelect = createUiControlElement(document, 'select');
    projectProfileSelect.setAttribute('aria-label', formatUi`${name}の既定作業プロフィール`);
    projectProfileLabel.append(projectProfileSelect);
    const projectProfileStatus = document.createElement('p');
    projectProfileStatus.setAttribute('role', 'status');
    projectProfileStatus.setAttribute('aria-live', 'polite');
    const projectProfileSave = createUiControlElement(document, 'button');
    projectProfileSave.dataset.projectProfileSave = '';
    projectProfileSave.type = 'button'; projectProfileSave.textContent = translate('既定を保存');
    projectProfileSave.disabled = true;
    const projectProfileCancel = createUiControlElement(document, 'button');
    projectProfileCancel.type = 'button'; projectProfileCancel.textContent = translate('キャンセル');
    const projectProfileActions = document.createElement('div');
    projectProfileActions.className = 'project-agent-profile-actions';
    projectProfileActions.append(projectProfileSave, projectProfileCancel);
    projectProfileDialog.append(projectProfileTitle, projectProfileDescription, projectProfileLabel,
      projectProfileStatus, projectProfileActions);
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
      const useUserDefault = createUiControlElement(document, 'option'); useUserDefault.value = '@default'; useUserDefault.textContent = translate('利用者の既定に従う');
      projectProfileSelect.append(useUserDefault);
      for (const profile of catalog.profiles) {
        const option = createUiControlElement(document, 'option'); option.value = profile.id; option.textContent = profile.name; projectProfileSelect.append(option);
      }
      projectProfileSelect.value = settings.default_agent_profile_id || '@default';
      projectProfileSave.addEventListener('click', async () => {
        projectProfileSave.disabled = true;
        try {
          await window.ataraxia.agentProfiles.setProject(name, projectProfileSelect.value === '@default' ? '' : projectProfileSelect.value);
          projectProfileDialog.close('saved');
          projectStatus.textContent = translate('プロジェクト既定を保存しました。');
        } catch { projectProfileStatus.textContent = translate('既定を保存できませんでした。プロフィールを確認してください。'); }
        finally { projectProfileSave.disabled = false; }
      });
      projectProfileSave.disabled = false;
    }).catch(() => {
      if (refreshRevision !== projectListRefreshRevision) return;
      projectProfileStatus.textContent = translate('プロフィールカタログを読み込めませんでした。');
      projectProfileSave.disabled = true;
    });
    const sessionList = document.createElement('ul');
    sessionList.setAttribute('aria-label', formatUi`${name}のセッション一覧`);
    const projectCommonPromptButton = createCommonPromptButton({ scope: 'project', projectName: name });
    projectActionsMenu.append(archivedSessionsButton, importConversationButton, projectCommonPromptButton, editPromptComponentsButton, importPromptPresetsButton, promptVersionsButton,
      importMstyButton, editKnowledgeNotesButton, importKnowledgeNotesButton, quickRequestManageButton, refinementManageButton);
    projectActionsMenu.insertBefore(projectProfileButton, archivedSessionsButton);
    const projectRagButton = createUiControlElement(document, 'button');
    projectRagButton.type = 'button'; projectRagButton.dataset.icon = 'search';
    projectRagButton.dataset.projectRagSettings = '';
    projectRagButton.textContent = translate('RAG設定');
    projectRagButton.addEventListener('click', () => {
      closeProjectContextMenu(projectActionsMenu);
      void openRagSettingsDialog({ projectName: name, focusTarget: projectActionsTrigger, dialogLayer, translate,
        notify: (message) => { projectStatus.textContent = message; } });
    });
    projectActionsMenu.insertBefore(projectRagButton, archivedSessionsButton);
    projectActionsMenu.append(deleteProjectButton);
    const projectMenuGroups = [
      [renameButton, createSessionButton],
      [archivedSessionsButton, importConversationButton],
      [projectCommonPromptButton, editPromptComponentsButton, importPromptPresetsButton, promptVersionsButton],
      [projectProfileButton, projectRagButton, importMstyButton, editKnowledgeNotesButton, importKnowledgeNotesButton, quickRequestManageButton, refinementManageButton],
      [deleteProjectButton],
    ];
    projectActionsMenu.replaceChildren(...projectMenuGroups.map((buttons) => {
      const group = document.createElement('div');
      group.className = 'session-menu-group';
      group.setAttribute('role', 'group');
      group.append(...buttons);
      return group;
    }));
    sessionsSection.append(sessionList);
    item.append(projectRow, sessionsSection);
    item.addEventListener('contextmenu', (event) => {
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
    projectList.append(item);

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
        projectStatus.textContent = translate('会話をインポートできませんでした。形式・内容・ファイルサイズを確認してください。');
      } finally {
        importConversationButton.disabled = false;
      }
    });
    void quickRequestManager.loaded;
    void refreshSessions(name, sessionList).catch(() => {
      if (refreshRevision === projectListRefreshRevision) projectStatus.textContent = translate('セッション一覧を読み込めませんでした。');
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
          projectStatus.textContent = translate('プロジェクト名を変更しました。');
        }
        if (refreshed) getProjectRows().find((row) => row.dataset.projectName === renamed.name)
          ?.querySelector('[data-project-actions-trigger]')?.focus();
      } catch (error) {
        const message = String(error?.message).includes('PROJECT_RENAME_COMPENSATION_FAILED')
          ? translate('設定の保存とプロジェクト名の復元に失敗しました。プロジェクトの保存先を確認してください。')
          : committed ? translate('プロジェクト一覧を読み込めませんでした。')
            : translate('プロジェクト名を変更できませんでした。名前と保存先を確認してください。');
        if (renameDialog.open) renameError.textContent = message;
        else projectStatus.textContent = message;
      } finally {
        renameSubmit.disabled = false;
        renameCancel.disabled = false;
      }
    });

  }
  if (refreshRevision !== projectListRefreshRevision) return;
  applyProjectSessionFilter();
  await refreshRecentSessions();
}

async function refreshProjects() {
  const refreshRevision = ++projectListRefreshRevision;
  try {
    const names = await window.ataraxia.projects.list();
    if (refreshRevision !== projectListRefreshRevision) return false;
    await renderProjects(names, refreshRevision);
    if (refreshRevision !== projectListRefreshRevision) return false;
    guideProjectCount = names.length;
    syncFirstUseGuide();
    projectStatus.textContent = '';
    return true;
  } catch {
    if (refreshRevision === projectListRefreshRevision) projectStatus.textContent = translate('プロジェクト一覧を読み込めませんでした。');
    return false;
  }
}

conversationForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const continueReporter = event.submitter === continueReporterButton;
  if (!selectedSession || sessionHistoryLoader.isLoading()) return;
  const retry = pendingConversationRetry;
  const regeneration = pendingConversationRegeneration ?? retry;
  if (!regeneration && attachmentSelectionBusy) return;
  if (!regeneration && selectedWorkspaceMediaAttachments.some((item) =>
    !activeModelInputMediaTypes.includes(item.mime_type.startsWith('image/') ? 'image' : 'audio'))) {
    conversationAttachmentStatus.textContent =
      translate('媒体を処理できませんでした。対応するモデルを選択するか、添付を削除してください。');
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
      requestQueueStatus.textContent = translate('依頼を順番待ちに追加できませんでした。上限と添付文書を確認してください。');
    }
    return;
  }
  if (continueReporter && (continueReporterButton.disabled || conversationRequest.value.trim()
      || selectedReferenceAttachments.length > 0 || selectedWorkspaceMediaAttachments.length > 0)) return;
  const queuedAction = !regeneration && !continueReporter && !conversationRequest.value.trim()
    ? requestQueueApplication.actionState({ projectName: submittedSession.projectName, sessionId: submittedSession.id,
      workflowRunning: false, draft: '' }) : undefined;
  const queuedItem = queuedAction?.enabled ? queuedAction.nextItem : undefined;
  if (!regeneration && !continueReporter && !queuedItem && !conversationForm.reportValidity()) return;
  activeWorkflowSessionKeys.add(sessionKey(submittedSession));
  const workflowOperation = { id: crypto.randomUUID(), stopping: false, progress: [], direct: !coreWorkflowEnabled.checked };
  activeWorkflowOperations.set(sessionKey(submittedSession), workflowOperation);
  updateSessionWorkflowIndicator(submittedSession.projectName, submittedSession.id);
  conversationForm.setAttribute('aria-busy', 'true');
  conversationRequest.disabled = false;
  const runningSessionTextComparisonButton = document.querySelector('#compare-text-revision');
  if (runningSessionTextComparisonButton) runningSessionTextComparisonButton.disabled = true;
  conversationSubmit.disabled = false;
  updateRequestQueuePresentation();
  workflowStatus.textContent = translate('Workflowを実行しています。依頼欄から順番待ちへ追加できます。');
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
  if (!regeneration && !retry && !continueReporter) {
    workflowOperation.request = { id: workflowOperation.id, body, baseEntryCount: currentConversation?.entries?.length ?? 0,
      referencePaths: submittedReferenceAttachments.paths, mediaPaths: submittedMediaPaths };
  }
  if (isSelectedSession(submittedSession)) {
    if (workflowOperation.request) {
      appendPendingConversationRequest(document, conversationList, workflowOperation.request, translate, createConversationQuoteSource);
    }
    if (applicationConfig.gui?.show_workflow_details !== false && !workflowOperation.direct) {
      appendPendingWorkflowDetails(document, conversationList, translate, createUiControlElement);
    }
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
    const result = await window.ataraxia.conversation.runWorkflow(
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
    );
    workflowSucceeded = true;
    workflowOperation.presentationPending = false;
    if (capturePromptInspection && isSelectedSession(submittedSession)
        && Array.isArray(result.prompt_inspection?.events) && result.prompt_inspection.events.length > 0
        && typeof result.prompt_inspection.text === 'string') {
      promptInspectionOutput.value = result.prompt_inspection.text;
      promptInspectionSessionKey = sessionKey(submittedSession);
      promptInspectionOpen.hidden = false;
      promptInspectionOpen.disabled = false;
    }
    if (queuedItemId) requestQueueApplication.dequeueAfterSuccessfulRun({ succeeded: true,
      projectName: submittedSession.projectName, sessionId: submittedSession.id, id: queuedItemId });
    if (isSelectedSession(submittedSession)) renderConversation(result.conversation);
    await refreshSessionPresentation(submittedSession.projectName, submittedSession.id);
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
        workflowStatus.textContent = formatSnapshotCapacityFailure(error)
          ?? translate('Workflowを完了できませんでした。接続設定と会話状態を確認してください。');
      }
    }
  } finally {
    if (isSelectedSession(submittedSession)) {
      conversationList.querySelector('.conversation-pending-workflow')?.remove();
      conversationList.querySelector('[data-pending-request]')?.remove();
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
    await window.ataraxia.sessions.updateCommandApprovals(session.projectName, session.sessionId, commandIds);
    if (!isCurrentSelection()) return;
    commandApprovalStatus.textContent = translate('このセッションのコマンド承認を保存しました。');
  } catch {
    if (isCurrentSelection()) commandApprovalStatus.textContent = translate('コマンド承認を保存できませんでした。Workflow実行中でないことを確認してください。');
  } finally {
    if (isCurrentSelection()) {
      const disabled = isSessionWorkflowActive(session.projectName, session.sessionId);
      commandApprovalList.disabled = disabled;
      commandApprovalSave.disabled = disabled;
    }
  }
});
document.querySelector('#command-approval-close').addEventListener('click', () => commandApprovalDialog.close('cancelled'));
commandApprovalDialog.addEventListener('cancel', () => { commandApprovalTarget = undefined; });
commandApprovalDialog.addEventListener('close', () => { commandApprovalTarget = undefined; });

commandPolicyForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!commandPolicyForm.reportValidity()) return;
  commandPolicySave.disabled = true;
  try {
    const candidate = JSON.parse(commandPolicyJson.value);
    const result = await window.ataraxia.commands.updatePolicy(candidate);
    commandPolicyJson.value = JSON.stringify(result.allowed_commands, null, 2);
    commandPolicyStatus.textContent = translate('コマンド許可規則を保存しました。変更した規則はSessionごとに再承認が必要です。');
    if (selectedSession) await refreshCommandApprovals();
  } catch {
    commandPolicyStatus.textContent = translate('許可規則を保存できませんでした。JSON配列、ID、実行ファイル、正規表現、タイムアウトを確認してください。');
  } finally {
    commandPolicySave.disabled = false;
  }
});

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
  mediaToolStatus.textContent = translate('録音を停止しました。端末内の一時メモリに保持しています。文字起こしするかSessionを切り替えると破棄します。');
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
  mediaToolStatus.textContent = kind === 'image' ? translate('workspace内の画像を選択してください。') : translate('workspace内の音声を選択してください。');
  try {
    const media = await window.ataraxia.media.pickWorkspaceFile(source.projectName, source.sessionId, kind);
    if (selectionRevision !== sessionSelectionRevision || operationRevision !== workspaceMediaOperationRevision) return;
    if (!media) { mediaToolStatus.textContent = translate('ファイル選択を取り消しました。'); return; }
    mediaToolStatus.textContent = kind === 'image' ? translate('画像captionを生成しています。') : translate('音声を文字起こししています。');
    const result = kind === 'image'
      ? await window.ataraxia.media.captionImage(media, request)
      : await window.ataraxia.media.transcribeAudio(media, request);
    if (selectionRevision !== sessionSelectionRevision || operationRevision !== workspaceMediaOperationRevision
        || selectedSession?.projectName !== source.projectName || selectedSession.id !== source.sessionId) return;
    mediaToolResult.value = kind === 'image' ? result.caption : result.transcript;
    mediaToolInsert.disabled = !mediaToolResult.value.trim();
    mediaToolDiscard.disabled = !mediaToolResult.value;
    mediaToolStatus.textContent = formatUi`${result[kind === 'image' ? 'image_path' : 'audio_path']} の結果を確認・編集してから挿入できます。会話には送信していません。`;
  } catch {
    if (selectionRevision !== sessionSelectionRevision || operationRevision !== workspaceMediaOperationRevision) return;
    mediaToolStatus.textContent = kind === 'image'
      ? translate('画像captionを作成できませんでした。形式、10 MiB上限、画像対応のloopbackモデルを確認してください。')
      : translate('音声を文字起こしできませんでした。形式、10 MiB上限、ローカルKoboldCppを確認してください。');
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
    mediaToolStatus.textContent = translate('マイク録音中です。最大60秒で自動停止します。');
  } catch {
    if (selectionRevision !== sessionSelectionRevision) return;
    mediaMicrophoneStart.disabled = false;
    mediaMicrophoneStop.disabled = true;
    mediaToolStatus.textContent = translate('マイクを開始できませんでした。ブラウザーのマイク権限と入力機器を確認してください。');
  }
});
mediaMicrophoneStop.addEventListener('click', async () => {
  const selectionRevision = sessionSelectionRevision;
  delete mediaMicrophoneStop.dataset?.audioReady;
  mediaMicrophoneStop.disabled = true;
  try { await storeMicrophoneRecording(await microphoneAdapter.stop(), selectionRevision); }
  catch {
    if (selectionRevision !== sessionSelectionRevision) return;
    mediaMicrophoneStart.disabled = false; mediaToolStatus.textContent = translate('録音を停止できませんでした。');
  }
});
mediaMicrophoneTranscribe.addEventListener('click', async () => {
  if (!capturedMicrophoneMedia) return;
  const selectionRevision = sessionSelectionRevision;
  const recording = capturedMicrophoneMedia;
  const language = mediaTranscriptionLanguage.value;
  mediaMicrophoneTranscribe.disabled = true;
  mediaToolStatus.textContent = translate('録音を文字起こししています。');
  try {
    const result = await window.ataraxia.media.transcribeAudio(recording, language);
    if (selectionRevision !== sessionSelectionRevision) return;
    mediaToolResult.value = result.transcript;
    mediaToolInsert.disabled = !result.transcript.trim();
    mediaToolDiscard.disabled = !result.transcript;
    mediaToolStatus.textContent = translate('文字起こし結果を確認・編集してから依頼へ挿入できます。会話には送信していません。');
  } catch {
    if (selectionRevision === sessionSelectionRevision) mediaToolStatus.textContent = translate('録音を文字起こしできませんでした。ローカルKoboldCppを確認してください。');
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
    mediaToolStatus.textContent = translate('挿入後の依頼が32,768文字を超えるため、下書きは変更していません。'); return;
  }
  conversationRequest.setRangeText(insertion, start, end, 'end');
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
  conversationRequest.setRangeText(insertion, start, end, 'end');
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
} catch { webSettingsStatus.textContent = translate('Web検索設定を読み込めませんでした。'); }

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
  } catch { webSettingsStatus.textContent = translate('Web検索設定を保存できませんでした。endpointと結果数を確認してください。'); }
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
  currentWebResults = []; currentWebPage = undefined; webSearchResults.replaceChildren();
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
    webResearchStatus.textContent = translate('Web検索設定を読み込めませんでした。');
  }
});

webSearchForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!webSearchForm.reportValidity()) return;
  const revision = ++webResearchRequestRevision;
  const button = document.querySelector('#web-search-submit'); button.disabled = true;
  webResearchStatus.textContent = translate('検索中です。'); currentWebResults = []; currentWebPage = undefined;
  webSearchResults.replaceChildren(); webPagePreview.textContent = ''; updateWebActions();
  try {
    const results = await window.ataraxia.webResearch.search(webSearchQuery.value);
    if (revision !== webResearchRequestRevision || !webSearchDialog.open) return;
    currentWebResults = results;
    for (const result of results) {
      const label = createUiControlElement(document, 'label');
      const checkbox = createUiControlElement(document, 'input'); checkbox.type = 'checkbox'; checkbox.value = result.id;
      checkbox.addEventListener('change', updateWebActions);
      const description = document.createElement('span');
      description.textContent = formatUi`${result.title} — ${result.url}${result.published_date ? ` (${result.published_date})` : ''}${result.snippet ? `\n${result.snippet}` : ''}`;
      label.append(checkbox, description); webSearchResults.append(label);
    }
    webResearchStatus.textContent = results.length ? formatUi`${results.length}件の未検証検索結果を取得しました。` : translate('検索結果がありません。');
  } catch {
    if (revision === webResearchRequestRevision && webSearchDialog.open) webResearchStatus.textContent = translate('検索できませんでした。設定したSearXNG endpointと接続を確認してください。');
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
    if (revision === webResearchRequestRevision && webSearchDialog.open) webResearchStatus.textContent = translate('ページを読めませんでした。公開HTTPSページか、応答内容を確認してください。');
  } finally {
    if (revision === webResearchRequestRevision && webSearchDialog.open) updateWebActions();
  }
});

webResultsInsert.addEventListener('click', () => {
  try { insertWebContext(formatWebSearchContext(currentWebResults, selectedWebResultIds())); }
  catch { webResearchStatus.textContent = translate('選択した検索結果を挿入できませんでした。'); }
});
webPageInsert.addEventListener('click', () => {
  try { if (currentWebPage) insertWebContext(formatWebPageContext(currentWebPage)); }
  catch { webResearchStatus.textContent = translate('ページ本文を挿入できませんでした。下書きは変更していません。'); }
});
webSearchDialog.addEventListener('cancel', invalidateWebResearchOperation);
document.querySelector('#web-search-close').addEventListener('click', () => {
  invalidateWebResearchOperation();
  webSearchDialog.close('cancelled');
});

await loadGuiTheme();
const roleplayUi = connectRoleplayUi({ document, api: window.ataraxia.roleplay, translate,
  onProfilesChanged: () => { if (selectedSession) void refreshConversationRoleplayIcons(selectedSession.projectName, selectedSession.id); },
  onSelectionChanged: (project, session) => {
    if (selectedSession?.projectName === project && selectedSession?.id === session) void refreshConversationRoleplayIcons(project, session);
  } });
await connectGuiBackground({ document, api: window.ataraxia.guiBackground, translate });
firstUseGuide = connectFirstUseGuide({ document, message: (key) => formatUiTranslation(localeData.targetLocale, key),
  openModel: () => { setPrimaryView('settings'); selectSettingsPage('model-connection', true); },
  openProject: (exists) => {
    if (exists) document.querySelector('#project-list').focus();
    else projectCreateOpen.click();
  },
  focusRequest: () => conversationRequest.focus(),
  testConnection: async () => {
    const profileId = modelSettingsSnapshot?.active_connection_profile_id;
    if (!profileId) return false;
    await window.ataraxia.models.testConnection(profileId);
    return modelSettingsSnapshot?.active_connection_profile_id === profileId;
  },
});
await refreshProjects();
await loadCommandPolicy();
await loadModelSettings();
await initializeMcpSettingsUi(document, window.ataraxia, localizedUi.translate);
await initializeOpenApiUi(document, window.ataraxia, localizedUi.translate);
