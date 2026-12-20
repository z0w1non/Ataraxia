import { resolveUiTranslationKeys } from './ui-localization.js';

export async function inspectPromptInspection(expectedRequest) {
  const open = document.querySelector('#prompt-inspection-open');
  const dialog = document.querySelector('#prompt-inspection-dialog');
  const output = document.querySelector('#prompt-inspection-output');
  const close = document.querySelector('#prompt-inspection-close');
  const toggle = document.querySelector('#prompt-inspection-enabled');
  if (!open || !dialog || !output || !close || !toggle || !expectedRequest) {
    throw new Error('Prompt inspection controls are unavailable.');
  }
  const wait = async (predicate) => {
    const deadline = Date.now() + 5000;
    while (Date.now() < deadline) {
      if (predicate()) return true;
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    return false;
  };
  const inspectionEnabled = toggle.checked;
  open.click();
  const opened = await wait(() => dialog.open);
  const readOnlyContent = opened && output.readOnly === true && output.value.includes(expectedRequest);
  const completionRecorded = opened && output.value.includes('completion_request');
  if (readOnlyContent && completionRecorded) {
    globalThis.window?.__ataraxiaGuiSmokeMarkInspected?.(output, 'prompt-inspection-output-readonly-content', true);
  }
  if (opened) close.click();
  const discarded = await wait(() => !dialog.open && output.value === '' && open.hidden && toggle.checked === inspectionEnabled);
  const details = { opened, readOnlyContent, completionRecorded, discarded };
  return { passed: Object.values(details).every(Boolean), details };
}

export async function inspectFollowUpInsertion(projectName, sessionId, expectedDraft) {
  const input = document.querySelector('#conversation-request');
  const dialog = document.querySelector('#follow-up-dialog');
  const insert = document.querySelector('#follow-up-insert');
  const opener = [...document.querySelectorAll('#conversation-entries button[data-follow-up-entry-index]')].at(-1);
  if (!input || input.value || !dialog || !insert || !opener || !expectedDraft) {
    throw new Error('Follow-up controls are unavailable.');
  }
  const wait = async (predicate) => {
    const deadline = Date.now() + 5000;
    while (Date.now() < deadline) {
      if (predicate()) return true;
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    return false;
  };
  const before = await window.ataraxia.conversation.get(projectName, sessionId);
  const count = document.querySelectorAll('#conversation-entries [data-entry-kind="user_query"]').length;
  let inserted = false;
  try {
    opener.click();
    const opened = await wait(() => dialog.open && document.querySelector('#follow-up-options button'));
    const option = document.querySelector('#follow-up-options button');
    const initiallyDisabled = insert.disabled;
    const candidateShown = Boolean(opened && option && dialog.getAttribute('aria-labelledby') === 'follow-up-title');
    if (candidateShown && initiallyDisabled) option.click();
    const selectionEnabled = candidateShown && initiallyDisabled && !insert.disabled;
    if (selectionEnabled) { insert.click(); inserted = true; }
    const draftInserted = inserted && await wait(() => !dialog.open && input.value === expectedDraft);
    const focusReturned = document.activeElement === input;
    const after = await window.ataraxia.conversation.get(projectName, sessionId);
    const conversationUnchanged = JSON.stringify(before.entries) === JSON.stringify(after.entries);
    const noRequestSent = document.querySelectorAll('#conversation-entries [data-entry-kind="user_query"]').length === count;
    const details = { candidateShown, initiallyDisabled, selectionEnabled, draftInserted, focusReturned,
      conversationUnchanged, noRequestSent };
    return { passed: Object.values(details).every(Boolean), details };
  } finally {
    if (dialog.open) document.querySelector('#follow-up-cancel')?.click();
    if (inserted) { input.value = ''; input.dispatchEvent(new Event('input', { bubbles: true })); }
  }
}

// 表示版と非表示版で同じ合成会話を継続し、表示と保存を照合する。
export async function inspectReporterContinuation(projectName, sessionId, expectedRequest) {
  const input = document.querySelector('#conversation-request');
  const button = document.querySelector('#continue-reporter');
  const list = document.querySelector('#conversation-entries');
  if (!input || !button || !list || input.value || typeof expectedRequest !== 'string' || !expectedRequest) {
    throw new Error('Reporter continuation controls are unavailable.');
  }
  const wait = async (predicate) => {
    const deadline = Date.now() + 8000;
    while (Date.now() < deadline) {
      if (predicate()) return true;
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    return false;
  };
  const setDraft = (value) => {
    input.value = value;
    input.dispatchEvent(new Event('input', { bubbles: true }));
  };
  const count = (kind) => list.querySelectorAll('[data-entry-kind="' + kind + '"]').length;
  const initiallyEnabled = await wait(() => !button.disabled);
  let disabledForDraft = false;
  let reenabledAfterClearingDraft = false;
  try {
    setDraft('Synthetic unsent draft');
    disabledForDraft = button.disabled;
  } finally { setDraft(''); }
  reenabledAfterClearingDraft = await wait(() => !button.disabled);
  const requestCountBefore = count('user_query');
  const reporterCountBefore = count('assistant_report');
  if (initiallyEnabled && disabledForDraft && reenabledAfterClearingDraft) button.click();
  const rendered = await wait(() => count('user_query') === requestCountBefore + 1
    && count('assistant_report') === reporterCountBefore + 1
    && [...list.querySelectorAll('[data-entry-kind="user_query"]')].some((entry) => entry.textContent.includes(expectedRequest)));
  const buttonIdleAfter = await wait(() => !button.disabled);
  const conversation = await window.ataraxia.conversation.get(projectName, sessionId);
  const persisted = conversation.entries.some((entry) => entry.kind === 'user_query' && entry.body === expectedRequest
    && entry.response_candidates?.some((candidate) => typeof candidate.response_text === 'string' && candidate.response_text.trim()));
  const details = { initiallyEnabled, disabledForDraft, reenabledAfterClearingDraft, requestCountBefore,
    requestCountAfter: count('user_query'), reporterCountBefore, reporterCountAfter: count('assistant_report'),
    requestAdded: rendered, inputEmpty: input.value === '', buttonDisabledAfter: button.disabled,
    remoteAvailable: await window.ataraxia.conversation.canContinueReporter(projectName, sessionId), persisted,
    visibleReferenceCount: document.querySelector('#workspace-reference-list')?.children.length ?? -1,
    inputDisabled: input.disabled, formBusy: document.querySelector('#conversation-form')?.getAttribute('aria-busy'),
    requestCountValid: count('user_query') === requestCountBefore + 1,
    reporterCountValid: count('assistant_report') === reporterCountBefore + 1, buttonIdleAfter };
  const passed = initiallyEnabled && disabledForDraft && reenabledAfterClearingDraft && rendered && persisted
    && details.inputEmpty && buttonIdleAfter && details.remoteAvailable;
  return { passed, details: { ...details, operationPassed: passed } };
}

export async function inspectConversationBranch(projectName, sessionId, requestText, sessionTitle, messages) {
  const branchButton = [...document.querySelectorAll('#conversation-entries button[data-branch-entry-index]')]
    .find((button) => button.closest('li[data-entry-kind="user_query"]')?.querySelector('p')?.textContent === requestText);
  if (!branchButton) return { branchCreated: false };
  const branchSourceConversation = await window.ataraxia.conversation.get(projectName, sessionId);
  const branchSourceCandidateId = branchSourceConversation.entries.find((entry) => entry.kind === 'user_query'
    && entry.body === requestText)?.active_candidate_id;
  const existingIds = new Set((await window.ataraxia.sessions.list(projectName)).map((session) => session.id));
  branchButton.click();
  const deadline = Date.now() + 8000;
  let branchSession;
  let branchSessionButton;
  let branchRow;
  while (Date.now() < deadline) {
    branchRow = [...document.querySelectorAll('#project-list > li[data-project-name]')]
      .find((row) => row.dataset.projectName === projectName);
    branchSessionButton = [...(branchRow?.querySelectorAll('[data-session-select]') ?? [])]
      .find((button) => !existingIds.has(button.dataset.sessionId) && button.querySelector('span')?.textContent.includes('Branch:'));
    if (branchSessionButton) {
      branchSession = (await window.ataraxia.sessions.list(projectName))
        .find((session) => session.id === branchSessionButton.dataset.sessionId);
      if (branchSession?.parent_session_id === sessionId
          && document.querySelector('#project-status')?.textContent === messages.gui_branch_from_request_created) break;
    }
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  const branchSessionId = branchSessionButton?.dataset.sessionId ?? '';
  const branchCreated = Boolean(branchSessionId && branchSession?.parent_session_id === sessionId && branchSourceCandidateId
    && document.querySelector('#project-status')?.textContent === messages.gui_branch_from_request_created);
  const branchPresetSelection = branchSessionId
    ? await window.ataraxia.models.getSessionParameterPreset(projectName, branchSessionId) : null;
  const originalSessionButton = [...(branchRow?.querySelectorAll('[data-session-select]') ?? [])]
    .find((button) => button.dataset.sessionId === sessionId);
  originalSessionButton?.click();
  const selectionDeadline = Date.now() + 5000;
  while (Date.now() < selectionDeadline
      && document.querySelector('#selected-session')?.textContent !== projectName + ' / ' + sessionTitle) {
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  const originalSelectionRestored = document.querySelector('#selected-session')?.textContent === projectName + ' / ' + sessionTitle;
  return { branchRow, branchCreated: branchCreated && originalSelectionRestored, branchSessionId,
    branchPresetSelection, branchSourceCandidateId, originalSelectionRestored };
}

export async function inspectConversationRegeneration(projectName, sessionId, editQueryIndex, messages) {
  const waitFor = async (predicate, timeout) => {
    const deadline = Date.now() + timeout;
    while (Date.now() < deadline) {
      if (predicate()) return true;
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    throw new Error('Conversation regeneration did not reach the expected state.');
  };
  const regenerationBefore = await window.ataraxia.conversation.get(projectName, sessionId);
  const regenerationEntry = regenerationBefore.entries[editQueryIndex];
  const regenerationLatestQueryIndex = regenerationBefore.entries.findLastIndex((entry) => entry?.kind === 'user_query');
  const regenerationActiveCandidate = regenerationEntry?.response_candidates?.find((candidate) => candidate.id === regenerationEntry.active_candidate_id);
  const priorCandidateIds = regenerationEntry?.response_candidates?.map((candidate) => candidate.id) ?? [];
  const latestRequestElement = [...document.querySelectorAll('#conversation-entries li[data-entry-kind="user_query"]')]
    .find((entry) => entry.dataset.entryIndex === String(editQueryIndex));
  latestRequestElement?.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 8, clientY: 8 }));
  const regenerateAction = [...(latestRequestElement?.querySelectorAll('[data-conversation-entry-context-menu="true"] button[role="menuitem"]') ?? [])]
    .find((button) => button.textContent === messages.gui_regenerate_latest_request);
  const regenerationMenuShown = regenerateAction?.textContent === messages.gui_regenerate_latest_request;
  regenerateAction?.click();
  const conversationForm = document.querySelector('#conversation-form');
  const regenerationStarted = await waitFor(() => conversationForm?.getAttribute('aria-busy') === 'true', 3000).catch(() => false);
  const regenerationCompleted = regenerationStarted
    && await waitFor(() => conversationForm?.getAttribute('aria-busy') === 'false', 15000).catch(() => false);
  const regeneratedConversation = await window.ataraxia.conversation.get(projectName, sessionId);
  const regeneratedEntry = regeneratedConversation.entries[editQueryIndex];
  const regenerationStableRequestId = regeneratedEntry?.entry_id === regenerationEntry?.entry_id;
  const regenerationPriorCandidatesPreserved = priorCandidateIds.every((candidateId) =>
    regeneratedEntry?.response_candidates?.some((candidate) => candidate.id === candidateId));
  const regenerationNewCandidateSelected = regeneratedEntry?.response_candidates?.length === priorCandidateIds.length + 1
    && regeneratedEntry.active_candidate_id !== regenerationEntry?.active_candidate_id;
  const conversationQueryRegenerationOperation = regenerationMenuShown && regenerationStarted && regenerationCompleted
    && regenerationStableRequestId && regeneratedEntry?.turn_status === 'completed'
    && regenerationNewCandidateSelected && regenerationPriorCandidatesPreserved;
  return { regenerationMenuShown, regenerationStarted, regenerationCompleted, regenerationStableRequestId,
    regenerationPriorCandidatesPreserved, regenerationNewCandidateSelected, conversationQueryRegenerationOperation,
    regenerationLatestQueryIndex, regenerationActiveCandidate, regenerationEntry };
}

export async function inspectConversationQueryEdit(projectName, sessionId) {
  const waitFor = async (predicate) => {
    const deadline = Date.now() + 5000;
    while (Date.now() < deadline) {
      const result = predicate();
      if (result) return result;
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    return false;
  };
  const editQueryBefore = await window.ataraxia.conversation.get(projectName, sessionId);
  const editQueryIndex = editQueryBefore.entries.findLastIndex((entry) => {
    const candidate = entry?.response_candidates?.find((item) => item.id === entry.active_candidate_id);
    return entry?.kind === 'user_query' && entry.turn_status === 'completed'
      && typeof candidate?.manifest === 'string' && Number.isSafeInteger(candidate?.snapshot_revision);
  });
  const editQueryOriginalBody = editQueryBefore.entries[editQueryIndex]?.body ?? '';
  const editQueryReportsBefore = editQueryBefore.entries.filter((entry) => entry.kind === 'assistant_report')
    .map((entry) => entry.body);
  const editQueryViaContextMenu = async (from, to) => {
    const target = [...document.querySelectorAll('#conversation-entries li[data-entry-kind="user_query"]')]
      .find((entry) => entry.dataset.entryIndex === String(editQueryIndex) && entry.dataset.tokenCountBody === from);
    target?.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 8, clientY: 8 }));
    const owner = target?.closest('li[data-entry-kind="user_query"]');
    const menuCreated = Boolean(owner?.querySelector('[data-conversation-entry-context-menu="true"]'));
    const editAction = owner?.querySelector('[data-conversation-entry-context-menu="true"] [data-edit-conversation-query="true"]');
    editAction?.click();
    const opened = Boolean(await waitFor(() => document.querySelector('.conversation-query-edit-dialog[open]')));
    const dialog = document.querySelector('.conversation-query-edit-dialog[open]');
    const editor = dialog?.querySelector('textarea.ui-textarea');
    const initialized = opened && editor?.value === from
      && Boolean(dialog.getAttribute('aria-labelledby')) && document.activeElement === editor;
    const operation = { targetFound: Boolean(target), menuCreated, actionFound: Boolean(editAction), opened, initialized };
    if (!initialized) return { ...operation, saved: false };
    editor.value = to;
    editor.dispatchEvent(new Event('input', { bubbles: true }));
    dialog.querySelector('.conversation-query-edit-actions button')?.click();
    const closed = await waitFor(() => !dialog.isConnected);
    const persistedConversation = await window.ataraxia.conversation.get(projectName, sessionId);
    return { ...operation, closed, saved: closed && persistedConversation.entries[editQueryIndex]?.body === to,
      conversation: persistedConversation };
  };
  const editQuerySaved = editQueryIndex >= 0
    ? await editQueryViaContextMenu(editQueryOriginalBody, 'Synthetic GUI edited request')
    : { opened: false, initialized: false, closed: false, saved: false, conversation: editQueryBefore };
  const editQueryRestored = editQuerySaved.saved
    ? await editQueryViaContextMenu('Synthetic GUI edited request', editQueryOriginalBody)
    : { opened: false, initialized: false, closed: false, saved: false,
      conversation: editQuerySaved.conversation ?? editQueryBefore };
  return { editQueryBefore, editQueryIndex, editQueryOriginalBody, editQueryReportsBefore, editQuerySaved, editQueryRestored };
}

export async function inspectTextComparison() {
  const input = document.querySelector('#conversation-request');
  const button = document.querySelector('#compare-text-revision');
  const dialog = document.querySelector('#text-comparison-dialog');
  const proposal = document.querySelector('#text-comparison-proposal');
  const originalDraft = input.value;
  const draft = 'Synthetic GUI conversation request';
  const setDraft = (value) => {
    input.value = value;
    input.dispatchEvent(new Event('input', { bubbles: true }));
  };
  const countRequests = () => document.querySelectorAll('#conversation-entries [data-entry-kind="user_query"]').length;
  const requestCount = countRequests();
  const waitForClose = async () => {
    const deadline = Date.now() + 1500;
    while (Date.now() < deadline && (dialog.open || document.activeElement !== button)) {
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
  };
  setDraft(draft);
  button.click();
  const comparisonOpened = dialog.open && document.activeElement === proposal;
  proposal.value = 'Synthetic GUI revised request';
  proposal.dispatchEvent(new Event('input', { bubbles: true }));
  document.querySelector('#text-comparison-run').click();
  const comparisonStatus = document.querySelector('#text-comparison-status').textContent;
  const comparisonPreviewShown = Boolean(comparisonStatus)
    && [...document.querySelectorAll('#text-comparison-original-result li')].some((row) => row.dataset.kind === 'removed')
    && [...document.querySelectorAll('#text-comparison-proposed-result li')].some((row) => row.dataset.kind === 'added');
  const comparisonDidNotSubmit = input.value === draft && countRequests() === requestCount;
  document.querySelector('#text-comparison-apply').click();
  await waitForClose();
  const comparisonDraftApplied = input.value === 'Synthetic GUI revised request';
  const comparisonDialogClosed = !dialog.open;
  const comparisonFocusReturnedToDraft = document.activeElement === input;
  const comparisonRequestCountPreserved = countRequests() === requestCount;
  const comparisonApplied = comparisonDraftApplied && comparisonDialogClosed
    && comparisonFocusReturnedToDraft && comparisonRequestCountPreserved;
  setDraft(draft);
  button.click();
  const comparisonCancelOpened = dialog.open;
  proposal.value = 'Cancelled GUI revision';
  proposal.dispatchEvent(new Event('input', { bubbles: true }));
  document.querySelector('#text-comparison-run').click();
  document.querySelector('#text-comparison-close').click();
  await waitForClose();
  const comparisonCancelled = !dialog.open && input.value === draft
    && document.activeElement === button && countRequests() === requestCount;
  setDraft(originalDraft);
  return { comparisonOpened, comparisonPreviewShown, comparisonStatus, comparisonDidNotSubmit, comparisonDraftApplied,
    comparisonDialogClosed, comparisonFocusReturnedToDraft, comparisonRequestCountPreserved, comparisonApplied,
    comparisonCancelOpened, comparisonCancelled };
}

export function inspectComposerSizing(documentRef = document, getStyle = getComputedStyle) {
  const input = documentRef.querySelector('#conversation-request');
  const expandButton = documentRef.querySelector('#expand-composer');
  if (!input || input.disabled || !expandButton) throw new Error('Composer sizing target is unavailable.');
  const originalDraft = input.value;
  const measure = (value) => {
    input.value = value;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    return { height: input.getBoundingClientRect().height, clientHeight: input.clientHeight, scrollHeight: input.scrollHeight };
  };
  try {
    const singleLineHeight = measure('one line');
    const expansionHiddenForSingleLine = expandButton.hidden;
    const multilineHeight = measure(Array(4).fill('line').join(String.fromCharCode(10)));
    const boundedHeight = measure(Array(30).fill('line').join(String.fromCharCode(10)));
    const maxComposerHeight = Number.parseFloat(getStyle(input).maxHeight);
    const restoredHeight = measure('');
    const composerBoundedHeight = singleLineHeight.height > 0 && multilineHeight.height > singleLineHeight.height
      && boundedHeight.height >= multilineHeight.height && boundedHeight.height <= maxComposerHeight + 1
      && boundedHeight.scrollHeight > boundedHeight.clientHeight
      && Math.abs(restoredHeight.height - singleLineHeight.height) <= 1;
    return { expansionHiddenForSingleLine, composerBoundedHeight, singleLineHeight, multilineHeight,
      boundedHeight, maxComposerHeight, restoredHeight };
  } finally {
    measure(originalDraft);
  }
}

export async function inspectExpandedComposer() {
  const input = document.querySelector('#conversation-request');
  const expandButton = document.querySelector('#expand-composer');
  const dialog = document.querySelector('#expanded-composer-dialog');
  const editor = document.querySelector('#expanded-composer-editor');
  const originalDraft = input.value;
  const requestCount = document.querySelectorAll('#conversation-entries [data-entry-kind="user_query"]').length;
  const setDraft = (value) => {
    input.value = value;
    input.dispatchEvent(new Event('input', { bubbles: true }));
  };
  const initial = ['Expanded composer first line', 'Expanded composer second line'].join(String.fromCharCode(10));
  const edited = ['Edited expanded first line', 'Edited expanded second line'].join(String.fromCharCode(10));
  setDraft(initial);
  const expansionAvailable = !expandButton.hidden && !expandButton.disabled;
  expandButton.focus();
  expandButton.click();
  const style = getComputedStyle(dialog);
  const dialogWhite = style.backgroundColor === 'rgb(255, 255, 255)';
  const expansionOpened = dialog.open && editor.value === input.value && document.activeElement === editor
    && dialog.getAttribute('aria-labelledby') === 'expanded-composer-title'
    && dialog.querySelector('label[for="expanded-composer-editor"]') !== null && style.display === 'grid'
    && style.backgroundColor !== 'rgba(0, 0, 0, 0)' && style.backgroundColor !== 'transparent';
  editor.value = edited;
  editor.dispatchEvent(new Event('input', { bubbles: true }));
  const liveDraftSynchronized = input.value === editor.value;
  document.querySelector('#expanded-composer-close').click();
  const deadline = Date.now() + 5000;
  while (Date.now() < deadline && (dialog.open || document.activeElement !== expandButton)) {
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  const expansionCloseFocusState = { id: document.activeElement?.id ?? '', tag: document.activeElement?.tagName ?? '',
    text: document.activeElement?.textContent?.slice(0, 80) ?? '', html: document.activeElement?.outerHTML?.slice(0, 240) ?? '',
    matchesOpener: document.activeElement === expandButton };
  const expansionClosedWithDraftRetained = !dialog.open && document.activeElement === expandButton && input.value === edited;
  const expansionDidNotSubmit = document.querySelectorAll('#conversation-entries [data-entry-kind="user_query"]').length === requestCount;
  setDraft(originalDraft);
  return { expansionAvailable, expansionOpened, dialogWhite, liveDraftSynchronized,
    expansionClosedWithDraftRetained, expansionDidNotSubmit, expansionCloseFocusState };
}

export function inspectConversationExchange(requestText, answerText) {
  const entries = [...document.querySelectorAll('#conversation-entries [data-entry-kind]')];
  const request = entries.findLast((entry) => entry.dataset.entryKind === 'user_query'
    && entry.textContent.includes(requestText));
  const requestIndex = entries.indexOf(request);
  const nextRequestIndex = entries.findIndex((entry, index) => index > requestIndex && entry.dataset.entryKind === 'user_query');
  const answer = requestIndex < 0 ? null : entries.slice(requestIndex + 1, nextRequestIndex < 0 ? undefined : nextRequestIndex)
    .find((entry) => entry.dataset.entryKind === 'assistant_report' && entry.textContent.includes(answerText));
  const container = document.querySelector('#conversation-entries')?.getBoundingClientRect();
  const panel = document.querySelector('#conversation-panel');
  const panelRect = panel?.getBoundingClientRect();
  const panelStyle = panel ? getComputedStyle(panel) : null;
  const pixels = (value) => Number.parseFloat(value) || 0;
  const contentLeft = panelRect ? panelRect.left + pixels(panelStyle?.borderLeftWidth) + pixels(panelStyle?.paddingLeft) : NaN;
  const contentRight = panelRect ? panelRect.right - pixels(panelStyle?.borderRightWidth) - pixels(panelStyle?.paddingRight) : NaN;
  const requestRect = request?.getBoundingClientRect();
  const answerRect = answer?.getBoundingClientRect();
  const requestBody = request?.querySelector?.('.conversation-markdown-body');
  const requestBodyStyle = requestBody ? getComputedStyle(requestBody) : null;
  const requestTextLeftAligned = Boolean(requestBodyStyle && (requestBodyStyle.textAlign === 'left'
    || (requestBodyStyle.textAlign === 'start' && requestBodyStyle.direction === 'ltr')));
  const requestRendered = Boolean(request?.getClientRects().length && requestRect?.width > 0);
  const answerRendered = Boolean(answer?.getClientRects().length && answerRect?.width > 0);
  const tolerance = 2;
  const containerAligned = Boolean(container?.width > 0 && Math.abs(container.left - contentLeft) <= tolerance
    && Math.abs(container.right - contentRight) <= tolerance);
  return { requestRendered, answerRendered, requestTextLeftAligned,
    requestAligned: Boolean(requestRendered && containerAligned && Math.abs(requestRect.right - contentRight) <= tolerance),
    answerAligned: Boolean(answerRendered && containerAligned && Math.abs(answerRect.left - contentLeft) <= tolerance),
    ordered: Boolean(requestRendered && answerRendered && entries.indexOf(request) < entries.indexOf(answer)
      && requestRect.top < answerRect.top) };
}

export function isNarrationSmokeAccepted(result) {
  const voiceCount = result?.narrationVoiceCount;
  return result?.narrationButtonRendered === true
    && (Number.isSafeInteger(voiceCount) && voiceCount > 0
      ? result.narrationStarted === true && result.narrationStopped === true
      : voiceCount === 0 && result.narrationUnavailableShown === true
        && result.narrationStarted === false && result.narrationStopped === true);
}

export function createGuiSmokeConversationChecks(result, {
  translationRequestObserved = false,
  temporaryChatContextObserved = false,
} = {}) {

  return {
    conversationTranslationVisible: result?.conversationTranslationVisible === true,
    translationRequestUsedLocalCompletion: result?.translationRequestUsedLocalCompletion === true
      && translationRequestObserved === true,
    temporaryChatVisible: result?.temporaryChatVisible === true,
    sideChatVisible: result?.sideChatVisible === true,
    temporaryChatPreservedConversation: result?.temporaryChatPreservedConversation === true,
    temporaryChatContextReachedLocalModel: result?.temporaryChatContextReachedLocalModel === true
      && temporaryChatContextObserved === true,
    narrationPassed: isNarrationSmokeAccepted(result),
  };
}

export async function inspectModelComparison(projectName, sessionId, messages) {
  const deadline = Date.now() + 10000;
  const projectRow = () => [...document.querySelectorAll('#project-list > li[data-project-name]')]
    .find((row) => row.dataset.projectName === projectName);
  const sessionButton = () => [...(projectRow()?.querySelectorAll('[data-session-select]') ?? [])]
    .find((button) => button.dataset.sessionId === sessionId);
  const comparisonButton = () => document.querySelector('#conversation-entries button[data-compare-models-entry-index]');
  const accordion = projectRow()?.querySelector('[data-project-accordion][aria-expanded="false"]');
  accordion?.click();
  while (Date.now() < deadline && !sessionButton()) await new Promise((resolve) => setTimeout(resolve, 20));
  const target = sessionButton();
  if (target?.getAttribute('aria-pressed') !== 'true') target?.click();
  while (Date.now() < deadline && !(sessionButton()?.getAttribute('aria-pressed') === 'true'
      && document.querySelector('#conversation-entries')?.getAttribute('aria-busy') === 'false'
      && comparisonButton())) await new Promise((resolve) => setTimeout(resolve, 20));
  if (sessionButton()?.getAttribute('aria-pressed') !== 'true'
      || document.querySelector('#conversation-entries')?.getAttribute('aria-busy') !== 'false'
      || !comparisonButton()) throw new Error('Model comparison target is not ready');
  const initial = await window.ataraxia.conversation.get(projectName, sessionId);
  const originalCandidateId = [...initial.entries].reverse().find((entry) => entry.kind === 'user_query')?.active_candidate_id;
  let compareModelsButton = comparisonButton();
  compareModelsButton?.focus();
  compareModelsButton?.click();
  const comparisonDialog = document.querySelector('#model-comparison-dialog');
  const comparisonOpenDeadline = Date.now() + 5000;
  while (Date.now() < comparisonOpenDeadline && !comparisonDialog?.open) await new Promise((resolve) => setTimeout(resolve, 20));
  let comparisonProfiles = [...document.querySelectorAll('#model-comparison-profiles input[type="checkbox"]')];
  for (const checkbox of comparisonProfiles.slice(0, 2)) {
    checkbox.checked = true;
    checkbox.dispatchEvent(new Event('change', { bubbles: true }));
  }
  const comparisonSelectedTwo = comparisonProfiles.filter((checkbox) => checkbox.checked).length === 2
    && !document.querySelector('#model-comparison-run').disabled;
  document.querySelector('#model-comparison-cancel').click();
  const comparisonCancelDeadline = Date.now() + 3000;
  while (Date.now() < comparisonCancelDeadline && (comparisonDialog.open || document.activeElement !== compareModelsButton))
    await new Promise((resolve) => setTimeout(resolve, 20));
  const conversationAfterComparisonCancel = await window.ataraxia.conversation.get(projectName, sessionId);
  const comparisonCancelChecks = {
    dialogClosed: !comparisonDialog.open,
    focusReturned: document.activeElement === compareModelsButton,
    noCandidates: !conversationAfterComparisonCancel.entries.some((entry) => entry.response_candidates
      ?.some((item) => item.generation_metadata?.operation === 'model_comparison')),
    originalRetained: [...conversationAfterComparisonCancel.entries].reverse()
      .find((entry) => entry.kind === 'user_query')?.active_candidate_id === originalCandidateId,
  };
  const comparisonCancelPreservedState = Object.values(comparisonCancelChecks).every(Boolean);
  compareModelsButton = comparisonButton();
  if (!compareModelsButton) throw new Error('Model comparison button was removed after cancellation');
  compareModelsButton.focus();
  compareModelsButton.click();
  const comparisonReopenDeadline = Date.now() + 3000;
  while (Date.now() < comparisonReopenDeadline && !comparisonDialog.open) await new Promise((resolve) => setTimeout(resolve, 20));
  comparisonProfiles = [...document.querySelectorAll('#model-comparison-profiles input[type="checkbox"]')];
  for (const checkbox of comparisonProfiles.slice(0, 2)) {
    checkbox.checked = true;
    checkbox.dispatchEvent(new Event('change', { bubbles: true }));
  }
  document.querySelector('#model-comparison-run').click();
  const comparisonFinishedDeadline = Date.now() + 10000;
  while (Date.now() < comparisonFinishedDeadline
      && document.querySelector('#project-status').textContent.includes(messages.gui_model_comparison_saved.split('{0}')[0]) === false) {
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  const afterModelComparison = await window.ataraxia.conversation.get(projectName, sessionId);
  const comparedRequest = [...afterModelComparison.entries].reverse().find((entry) => entry.kind === 'user_query');
  const comparedCandidates = comparedRequest?.response_candidates?.filter((item) => item.generation_metadata?.operation === 'model_comparison') ?? [];
  const modelComparisonDetails = { dialogOpened: Boolean(comparisonDialog?.open === false),
    selectedTwo: comparisonSelectedTwo, cancelPreservedState: comparisonCancelPreservedState, comparisonCancelChecks,
    status: document.querySelector('#project-status').textContent,
    candidateCount: comparedCandidates.length, activeCandidateId: comparedRequest?.active_candidate_id ?? '',
    originalCandidateId: originalCandidateId ?? '', profileIds: comparedCandidates.map((item) => item.generation_metadata?.profile_id ?? ''),
    references: comparedCandidates.map((item) => ({ manifest: item.manifest ?? '', revision: item.snapshot_revision,
      metadata: item.generation_metadata?.profile_id ?? '' })),
    rendered: comparedCandidates.map((item) => document.querySelector('#conversation-entries').textContent.includes(item.response_text)) };
  const modelComparisonCandidatesSaved = modelComparisonDetails.dialogOpened && modelComparisonDetails.selectedTwo
    && modelComparisonDetails.cancelPreservedState
    && modelComparisonDetails.candidateCount === 2
    && modelComparisonDetails.activeCandidateId === modelComparisonDetails.originalCandidateId
    && modelComparisonDetails.references.every((reference) => /^snapshot-completed-\d{8}-[a-f0-9]{32}\.json$/u.test(reference.manifest)
      && Number.isSafeInteger(reference.revision) && Boolean(reference.metadata))
    && modelComparisonDetails.rendered.every(Boolean);
  const comparisonCandidateToSelect = comparedCandidates[0];
  const openSavedComparison = () => {
    const row = [...document.querySelectorAll('#conversation-entries > li[data-entry-kind="user_query"]')].at(-1);
    row?.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }));
    document.querySelector('[data-compare-saved-responses]')?.click();
    return document.querySelector('#saved-response-comparison');
  };
  let savedComparisonDialog = openSavedComparison();
  const savedChoice = document.querySelector('#saved-response-choice');
  const comparisonOpened = savedComparisonDialog?.open && Boolean(comparisonCandidateToSelect)
    && document.querySelector('#saved-response-active').textContent.length > 0;
  if (comparisonCandidateToSelect) {
    savedChoice.value = comparisonCandidateToSelect.id;
    savedChoice.dispatchEvent(new Event('change', { bubbles: true }));
  }
  const comparisonPreviewed = document.querySelector('#saved-response-alternative').textContent
    === comparisonCandidateToSelect?.response_text;
  document.querySelector('#saved-response-cancel')?.click();
  await new Promise((resolve) => setTimeout(resolve, 30));
  const cancelledComparison = await window.ataraxia.conversation.get(projectName, sessionId);
  const comparisonCancelled = !savedComparisonDialog?.open && [...cancelledComparison.entries].reverse()
    .find((entry) => entry.kind === 'user_query')?.active_candidate_id === originalCandidateId;
  savedComparisonDialog = openSavedComparison();
  if (comparisonCandidateToSelect) {
    savedChoice.value = comparisonCandidateToSelect.id;
    savedChoice.dispatchEvent(new Event('change', { bubbles: true }));
  }
  document.querySelector('#saved-response-confirm')?.click();
  const savedResponseComparisonOperation = comparisonOpened && comparisonPreviewed && comparisonCancelled
    && !savedComparisonDialog?.open;
  const comparisonRestoreDeadline = Date.now() + 5000;
  while (Date.now() < comparisonRestoreDeadline
      && document.querySelector('#project-status').textContent !== messages.gui_answer_snapshot_restored) {
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  const comparisonSelectedConversation = await window.ataraxia.conversation.get(projectName, sessionId);
  const comparisonSelectedRequest = [...comparisonSelectedConversation.entries].reverse().find((entry) => entry.kind === 'user_query');
  const modelComparisonSnapshotSelectedAndRestored = savedResponseComparisonOperation
    && comparisonSelectedRequest?.active_candidate_id === comparisonCandidateToSelect?.id
    && document.querySelector('#conversation-entries').textContent.includes(comparisonCandidateToSelect?.response_text ?? '');
  const originalCandidateButton = [...document.querySelectorAll('#conversation-entries button[data-select-candidate-id]')]
    .find((button) => button.dataset.selectCandidateId === originalCandidateId);
  originalCandidateButton?.click();
  const originalRestoreDeadline = Date.now() + 5000;
  let originalReselectedConversation;
  let originalReselectedRequest;
  while (Date.now() < originalRestoreDeadline) {
    originalReselectedConversation = await window.ataraxia.conversation.get(projectName, sessionId);
    originalReselectedRequest = [...originalReselectedConversation.entries].reverse().find((entry) => entry.kind === 'user_query');
    if (originalReselectedRequest?.active_candidate_id === originalCandidateId
        && document.querySelector('#conversation-entries').textContent.includes('合成GUIスモークの最終回答')) break;
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  const modelComparisonOriginalReselected = originalReselectedRequest?.active_candidate_id === originalCandidateId
    && document.querySelector('#conversation-entries').textContent.includes('合成GUIスモークの最終回答');
  return { modelComparisonCandidatesSaved, modelComparisonCancelPreservedState: comparisonCancelPreservedState,
    modelComparisonSnapshotSelectedAndRestored, modelComparisonOriginalReselected, modelComparisonDetails };
}

export async function inspectConversationPaging(originalSessionId, pagingSessionId) {
  const find = (id) => [...document.querySelectorAll('[data-session-select]')].find((button) => button.dataset.sessionId === id);
  const wait = async (predicate) => {
    const end = Date.now() + 5000;
    while (Date.now() < end) {
      if (predicate()) return true;
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    return false;
  };
  try {
    find(originalSessionId)?.click();
    if (!await wait(() => find(pagingSessionId))) return false;
    find(pagingSessionId).click();
    const list = document.querySelector('#conversation-entries');
    const load = document.querySelector('#conversation-load-earlier');
    if (!list || !load || !await wait(() => list.children.length === 40 && list.firstElementChild?.dataset.entryIndex === '61' && !load.hidden)) return false;
    list.firstElementChild.scrollIntoView({ block: 'start', behavior: 'instant' });
    const originalTop = list.firstElementChild.getBoundingClientRect().top;
    load.click();
    if (!await wait(() => list.children.length === 60 && list.firstElementChild?.dataset.entryIndex === '41')) return false;
    const restoredTop = list.querySelector('[data-entry-index="61"]')?.getBoundingClientRect().top;
    const scrollPreserved = Number.isFinite(restoredTop) && Math.abs(restoredTop - originalTop) <= 3;
    const indexPreserved = list.firstElementChild.querySelector('[data-branch-entry-index]')?.dataset.branchEntryIndex === '41';
    for (let i = 0; i < 3 && !load.hidden; i++) load.click();
    if (!load.hidden || list.children.length !== 101 || list.firstElementChild?.dataset.entryIndex !== '0') return false;
    const latest = document.querySelector('#conversation-scroll-latest');
    if (!latest) return false;
    list.firstElementChild.scrollIntoView({ block: 'start', behavior: 'instant' });
    if (!await wait(() => !latest.hidden && latest.getBoundingClientRect().height > 0)) return false;
    latest.click();
    const movedToEnd = await wait(() => latest.hidden && list.getBoundingClientRect().bottom <= window.innerHeight + 8);
    return scrollPreserved && indexPreserved && movedToEnd;
  } finally {
    find(originalSessionId)?.click();
  }
}
export function conversationCheckTranslations(locale) {
  const keys = ['gui_branch_from_request_created', 'gui_regenerate_latest_request', 'gui_answer_snapshot_restored',
    'gui_refined_answer_saved', 'gui_model_comparison_saved', 'gui_conversation_import_cancelled'];
  const values = resolveUiTranslationKeys(locale, keys);
  return Object.fromEntries(keys.map((key, index) => [key, values[index]]));
}

