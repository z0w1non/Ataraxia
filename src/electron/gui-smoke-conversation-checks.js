import { resolveUiTranslationKeys } from './ui-localization.js';

export async function inspectConversationSettingsHistory(project, session) {
  const previousManualReview = window.__ataraxiaGuiSmokeManualSettingsReview;
  window.__ataraxiaGuiSmokeManualSettingsReview = true;
  try {
  const wait = async (predicate, phase) => {
    const deadline = Date.now() + 7000;
    while (Date.now() < deadline) {
      const value = await predicate();
      if (value) return value;
      await new Promise(resolve => setTimeout(resolve, 25));
    }
    throw new Error('Configuration history smoke timed out: ' + phase);
  };
  const select = async () => {
    const button = [...document.querySelectorAll('#project-list [data-session-select]')]
      .find(item => item.dataset.sessionId === session);
    if (window.__ataraxiaGuiSmokeSelectedSession?.()?.session !== session) button?.click();
    await wait(() => window.__ataraxiaGuiSmokeSelectedSession?.()?.session === session, 'session');
  };
  const reference = async () => (await window.ataraxia.configuration.searchReferences('gui.reduce_motion', 20))
    .find(item => item.path === 'gui.reduce_motion');
  await select();
  const ref = await reference();
  const conversation = await window.ataraxia.conversation.get(project, session);
  const answerId = conversation.entries.filter(entry => entry.kind === 'assistant_report').at(-1)?.entry_id;
  if (!ref?.editable || !answerId) throw new Error('Configuration history fixture is unavailable.');
  const save = async id => {
    await select();
    const current = (await reference()).current;
    const pending = window.__ataraxiaGuiSmokeReviewSettings({ changes: [{ path: ref.path, current,
      value: !current, label: ref.path, reason: 'Synthetic smoke' }] }, id);
    let settled = false, failure;
    pending.then(() => { settled = true; }, error => { settled = true; failure = error; });
    await wait(() => {
      if (settled) throw failure ?? new Error('Configuration review ended before opening: ' + (id ? 'answer' : 'notification'));
      return document.querySelector('#settings-change-review').open;
    }, 'review');
    document.querySelector('[data-settings-review="save"]').click();
    if (!await pending) throw new Error('Configuration review failed.');
  };
  const restoreDialog = async () => {
    await wait(() => document.querySelector('#settings-change-review').open, 'restore dialog');
    document.querySelector('[data-settings-review="save"]').click();
    await wait(async () => (await reference()).current === ref.current, 'restored value');
  };
  await save();
  await wait(() => !document.querySelector('#operation-toast-undo').hidden, 'notification');
  document.querySelector('#operation-toast-undo').click();
  await restoreDialog();
  await save(answerId);
  const history = await window.ataraxia.configuration.changeHistory();
  const entry = history.findLast(item => item.source?.answerId === answerId && item.source?.session === session);
  if (!entry) throw new Error('Answer history entry is missing.');
  const row = [...document.querySelectorAll('[data-entry-kind="assistant_report"]')].at(-1);
  row.querySelector('[data-conversation-actions-trigger]').click();
  const action = await wait(() => document.querySelector(`[data-configuration-restore="${CSS.escape(entry.id)}"]`), 'answer action');
  action.click();
  await restoreDialog();
  return true;
  } finally { window.__ataraxiaGuiSmokeManualSettingsReview = previousManualReview; }
}

export function inspectConversationActionUniqueness() {
  const groups = [...document.querySelectorAll('#conversation-composer-tools, #conversation-entries .conversation-actions')];
  const duplicates = groups.flatMap((group) => {
    const icons = [...group.querySelectorAll('button[data-icon]')].map((button) => button.dataset.icon);
    return icons.filter((icon, index) => icons.indexOf(icon) !== index);
  });
  const wrapped = groups.filter(group => {
    const buttons = [...group.querySelectorAll('button[data-icon]')].filter(button => button.getClientRects().length);
    const centers = buttons.map(button => {
      const rect = button.getBoundingClientRect();
      return rect.top + rect.height / 2;
    });
    return centers.length > 1 && Math.max(...centers) - Math.min(...centers) > 2;
  }).length;
  return { passed: groups.length > 1 && duplicates.length === 0 && wrapped === 0, duplicates, wrapped };
}

export async function inspectConversationMessageActions(projectName, sessionId, originalSessionId, waitForDom) {
  const wait = (predicate) => waitForDom(predicate, { timeoutMs: 15000, characterData: false,
    attributeFilter: ['open', 'class', 'data-token-count-body', 'data-entry-index', 'data-entry-kind'] });
  const select = (id) => document.querySelector(`[data-session-select][data-session-id="${id}"]`)?.click();
  const row = (index) => document.querySelector(`#conversation-entries li[data-entry-index="${index}"]`);
  try {
    select(sessionId);
    if (!await wait(() => row(0)?.dataset.tokenCountBody === 'Synthetic request one')) return false;
    // 実際の依頼メニューとプロジェクトメニューの操作行を比較する。
    const projectTrigger = document.querySelector('[data-project-actions-trigger]');
    projectTrigger?.click();
    const projectMenu = document.getElementById(projectTrigger?.getAttribute('popovertarget'));
    if (!await wait(() => projectMenu?.matches(':popover-open') && projectMenu.querySelector('button.ui-button'))) return false;
    const projectButton = projectMenu?.querySelector('button.ui-button');
    if (!projectMenu?.matches(':popover-open') || !projectButton) return false;
    const rowStyle = (button) => {
      const style = getComputedStyle(button);
      return [style.borderTopWidth, style.paddingTop, style.paddingRight, style.minHeight,
        style.display, style.alignItems, style.textAlign].join('|');
    };
    const expectedStyle = rowStyle(projectButton);
    projectTrigger.click();
    row(0)?.querySelector('[data-conversation-actions-trigger]')?.click();
    const requestMenu = row(0)?.querySelector('.conversation-entry-context-menu');
    const requestButtons = [...(requestMenu?.querySelectorAll('button.ui-button') ?? [])];
    const branch = requestMenu?.querySelector('[data-menu-operation="branch"]');
    const matchingRows = requestButtons.length > 0 && requestButtons.every(button => rowStyle(button) === expectedStyle);
    const branchIcon = branch && getComputedStyle(branch, '::before').maskImage;
    requestButtons[0]?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    if (!matchingRows || !branchIcon || branchIcon === 'none') return false;
    row(1)?.querySelector('[data-conversation-entry-action="edit"]')?.click();
    if (!await wait(() => document.querySelector('.conversation-query-edit-dialog[open]'))) return false;
    const editor = document.querySelector('.conversation-query-edit-dialog textarea');
    editor.value = 'Synthetic edited answer';
    document.querySelector('.conversation-query-edit-actions button')?.click();
    if (!await wait(() => row(1)?.dataset.tokenCountBody === 'Synthetic edited answer')) return false;
    row(0)?.querySelector('[data-conversation-entry-action="delete"]')?.click();
    if (!await wait(() => document.querySelector('dialog.confirmation-dialog[open]'))) return false;
    const dialog = document.querySelector('dialog.confirmation-dialog[open]');
    dialog.querySelector('.conversation-query-edit-actions button:last-child')?.click();
    if (!await wait(() => !row(0))) return false;
    const stored = await window.ataraxia.conversation.get(projectName, sessionId);
    if (stored.entries.length !== 0) return false;
    const input = document.querySelector('#conversation-request');
    const submit = document.querySelector('#conversation-submit');
    input.value = '';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    if (submit.disabled) return false;
    submit.click();
    if (!await wait(() => document.querySelector('#conversation-entries [data-entry-kind="assistant_report"]'))) return false;
    const generated = await window.ataraxia.conversation.get(projectName, sessionId);
    return generated.entries.some((entry) => entry.kind === 'user_query' && entry.body === '' && entry.turn_status === 'completed')
      && !document.querySelector('#conversation-entries [data-entry-kind="user_query"]')
      && generated.entries.some((entry) => entry.kind === 'assistant_report' && entry.body.trim());
  } finally { select(originalSessionId); }
}

export async function inspectPromptInspection(expectedRequest, waitForDom) {
  const open = document.querySelector('#prompt-inspection-open');
  const dialog = document.querySelector('#prompt-inspection-dialog');
  const output = document.querySelector('#prompt-inspection-output');
  const close = document.querySelector('#prompt-inspection-close');
  const toggle = document.querySelector('#prompt-inspection-enabled');
  if (!open || !dialog || !output || !close || !toggle || !expectedRequest || typeof waitForDom !== 'function') {
    throw new Error('Prompt inspection controls are unavailable.');
  }
  const wait = (predicate) => waitForDom(predicate, { timeoutMs: 5000, characterData: false });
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

export async function inspectFollowUpInsertion(projectName, sessionId, expectedDraft, waitForDom) {
  const input = document.querySelector('#conversation-request');
  const dialog = document.querySelector('#follow-up-dialog');
  const insert = document.querySelector('#follow-up-insert');
  const opener = [...document.querySelectorAll('#conversation-entries button[data-follow-up-entry-index]')].at(-1);
  if (!input || input.value || !dialog || !insert || !opener || !expectedDraft) {
    throw new Error('Follow-up controls are unavailable.');
  }
  const wait = (predicate) => waitForDom(predicate, { timeoutMs: 5000, events: ['input', 'change', 'toggle', 'focusin'] });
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
export async function inspectReporterContinuation(projectName, sessionId, expectedRequest, waitForDom) {
  const input = document.querySelector('#conversation-request');
  const button = document.querySelector('#continue-reporter');
  const list = document.querySelector('#conversation-entries');
  if (!input || !button || !list || input.value || !expectedRequest) throw new Error('Reporter continuation controls are unavailable.');
  const wait = (predicate) => waitForDom(predicate, { timeoutMs: 15000, events: ['input', 'change', 'toggle', 'focusin'] });
  const setDraft = value => { input.value = value; input.dispatchEvent(new Event('input', { bubbles: true })); };
  const before = await window.ataraxia.conversation.get(projectName, sessionId);
  const requests = conversation => conversation.entries.filter(entry => entry.kind === 'user_query');
  const answers = conversation => conversation.entries.filter(entry => entry.kind === 'assistant_report');
  const original = answers(before).at(-1);
  const requestCountBefore = requests(before).length, reporterCountBefore = answers(before).length;
  const initiallyEnabled = await wait(() => !button.disabled);
  setDraft('Synthetic unsent draft');
  const disabledForDraft = button.disabled;
  setDraft('');
  const reenabledAfterClearingDraft = await wait(() => !button.disabled);
  if (initiallyEnabled && disabledForDraft && reenabledAfterClearingDraft) button.click();
  const rendered = await wait(() => [...list.querySelectorAll('[data-entry-kind="assistant_report"]')].at(-1)?.dataset.tokenCountBody !== original?.body);
  const buttonIdleAfter = await wait(() => !button.disabled);
  const after = await window.ataraxia.conversation.get(projectName, sessionId);
  const answer = answers(after).at(-1);
  const requestCountValid = requests(after).length === requestCountBefore;
  const reporterCountValid = answers(after).length === reporterCountBefore;
  const sameCandidate = requests(after).at(-1)?.active_candidate_id === requests(before).at(-1)?.active_candidate_id
    && requests(after).at(-1)?.response_candidates?.length === requests(before).at(-1)?.response_candidates?.length;
  const persisted = !!original && answer?.entry_id === original.entry_id && answer.body.startsWith(original.body) && answer.body.length > original.body.length;
  const remoteAvailable = await window.ataraxia.conversation.canContinueReporter(projectName, sessionId);
  const passed = initiallyEnabled && disabledForDraft && reenabledAfterClearingDraft && rendered && persisted
    && requestCountValid && reporterCountValid && sameCandidate && buttonIdleAfter && remoteAvailable;
  return { passed, details: { initiallyEnabled, disabledForDraft, reenabledAfterClearingDraft, requestCountBefore,
    reporterCountBefore, requestCountValid, reporterCountValid, sameCandidate, persisted, remoteAvailable, operationPassed: passed } };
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
    const newButtons = [...(branchRow?.querySelectorAll('[data-session-select]') ?? [])]
      .filter((button) => !existingIds.has(button.dataset.sessionId));
    if (newButtons.length) {
      const sessions = await window.ataraxia.sessions.list(projectName);
      branchSession = sessions.find((session) => session.parent_session_id === sessionId
        && newButtons.some((button) => button.dataset.sessionId === session.id));
      branchSessionButton = newButtons.find((button) => button.dataset.sessionId === branchSession?.id);
      if (branchSessionButton) break;
    }
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  const branchSessionId = branchSessionButton?.dataset.sessionId ?? '';
  const branchCreated = Boolean(branchSessionId && branchSession?.parent_session_id === sessionId && branchSourceCandidateId);
  const branchPresetSelection = branchSessionId
    ? await window.ataraxia.models.getSessionParameterPreset(projectName, branchSessionId) : null;
  const originalSessionButton = [...(branchRow?.querySelectorAll('[data-session-select]') ?? [])]
    .find((button) => button.dataset.sessionId === sessionId);
  originalSessionButton?.click();
  const originalSelected = () => [...document.querySelectorAll('#project-list > li[data-project-name]')]
    .find((row) => row.dataset.projectName === projectName)
    ?.querySelector('[data-session-select][aria-pressed="true"]')?.dataset.sessionId === sessionId;
  const selectionDeadline = Date.now() + 5000;
  while (Date.now() < selectionDeadline && !originalSelected()) {
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  const originalSelectionRestored = originalSelected();
  return { branchRow, branchCreated: branchCreated && originalSelectionRestored, branchSessionId,
    branchPresetSelection, branchSourceCandidateId, originalSelectionRestored };
}

export async function inspectConversationRegeneration(projectName, sessionId, editQueryIndex, messages, waitForState) {
  const conversationForm = document.querySelector('#conversation-form');
  const waitForBusy = async (value, timeoutMs) => (await waitForState(
    () => conversationForm?.getAttribute('aria-busy') === value, Boolean, {
      intervalMs: null, timeoutMs,
      subscribe(notify) {
        const observer = new MutationObserver(notify);
        observer.observe(conversationForm, { attributes: true, attributeFilter: ['aria-busy'] });
        return () => observer.disconnect();
      },
    })).matched;
  const regenerationBefore = await window.ataraxia.conversation.get(projectName, sessionId);
  const regenerationEntry = regenerationBefore.entries[editQueryIndex];
  const regenerationLatestQueryIndex = regenerationBefore.entries.findLastIndex((entry) => entry?.kind === 'user_query');
  const regenerationActiveCandidate = regenerationEntry?.response_candidates?.find((candidate) => candidate.id === regenerationEntry.active_candidate_id);
  const priorCandidateIds = regenerationEntry?.response_candidates?.map((candidate) => candidate.id) ?? [];
  const lastAnswer = [...document.querySelectorAll('#conversation-entries > li[data-entry-kind="assistant_report"]')].at(-1);
  const detail = lastAnswer?.querySelector('.conversation-workflow-details');
  const detailStyle = detail && getComputedStyle(detail);
  const answerControlsValid = Boolean(lastAnswer?.querySelector('[data-regenerate-answer]:not(:disabled)')
    && (!detailStyle || (detailStyle.backgroundColor === 'rgba(0, 0, 0, 0)' && detailStyle.borderTopWidth === '0px')));
  const latestRequestElement = [...document.querySelectorAll('#conversation-entries li[data-entry-kind="user_query"]')]
    .find((entry) => entry.dataset.entryIndex === String(editQueryIndex));
  latestRequestElement?.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 8, clientY: 8 }));
  const regenerateAction = [...(latestRequestElement?.querySelectorAll('[data-conversation-entry-context-menu="true"] button[role="menuitem"]') ?? [])]
    .find((button) => button.textContent === messages.gui_regenerate_latest_request);
  const regenerationMenuShown = regenerateAction?.textContent === messages.gui_regenerate_latest_request;
  regenerateAction?.closest('[data-conversation-entry-context-menu="true"]')?.remove();
  let liveCore = false;
  let replacedDuringStream = false;
  let coreObservation = null;
  const progressObserver = new MutationObserver(() => {
    const preview = document.querySelector('[data-stream-preview]');
    if (!lastAnswer.checkVisibility() && preview?.checkVisibility()
        && preview.querySelector('.conversation-answer-layout .conversation-answer-content [data-stream-answer]')?.textContent === '合成GUIスモークの最終') {
      replacedDuringStream = true;
    }
    const step = document.querySelector('.conversation-pending-workflow [data-workflow-timeline-step="running"][data-role="core"]');
    const heading = step?.querySelector('summary');
    const label = heading?.querySelector('.workflow-stream-label');
    const metrics = heading?.querySelector('.conversation-generation-duration');
    const spinner = heading?.querySelector('.workflow-running-spinner');
    if (step) coreObservation = {
      priorAnswerVisible: lastAnswer.checkVisibility(), headingVisible: heading?.checkVisibility() ?? false,
      label: label?.textContent ?? null, labelWidth: label?.getBoundingClientRect().width ?? null,
      labelHeight: label?.getBoundingClientRect().height ?? null,
      labelVisibility: label ? getComputedStyle(label).visibility : null,
      labelBeforeSpinner: label?.nextElementSibling === spinner,
      spinnerBeforeMetrics: spinner?.parentElement?.nextElementSibling === metrics,
      spinnerGap: spinner && label ? spinner.getBoundingClientRect().left - label.getBoundingClientRect().right : null,
      roleParent: step.parentElement?.className ?? null,
    };
    if (!lastAnswer.checkVisibility() && heading?.checkVisibility() && label?.textContent.includes('（') && label.textContent.endsWith('）')
        && label.getBoundingClientRect().width > 0 && label.getBoundingClientRect().height > 0
        && getComputedStyle(label).visibility === 'visible' && label.nextElementSibling === spinner
        && spinner?.parentElement?.nextElementSibling === metrics
        && spinner.getBoundingClientRect().left - label.getBoundingClientRect().right <= 16
        && step.parentElement?.classList.contains('conversation-pending-workflow-roles')) liveCore = true;
  });
  progressObserver.observe(document.querySelector('#conversation-entries'), { subtree: true, childList: true, attributes: true });
  const regenerateButton = lastAnswer?.querySelector('[data-regenerate-answer]:not(:disabled)');
  regenerateButton?.click();
  const regenerationStarted = await waitForBusy('true', 3000);
  const regenerationCompleted = regenerationStarted && await waitForBusy('false', 15000);
  progressObserver.disconnect();
  if (regenerationCompleted && (!replacedDuringStream || document.querySelector('[data-stream-preview]'))) {
    throw new Error('再生成の途中表示または確定後の除去に失敗しました。');
  }
  if (regenerationCompleted && !liveCore) throw new Error('再生成中にCoreの実行状況と階層を確認できません。 ' + JSON.stringify(coreObservation));
  const regeneratedConversation = await window.ataraxia.conversation.get(projectName, sessionId);
  const regeneratedEntry = regeneratedConversation.entries[editQueryIndex];
  const regenerationStableRequestId = regeneratedEntry?.entry_id === regenerationEntry?.entry_id;
  const replacedId = regenerationEntry?.active_candidate_id;
  const regenerationPriorCandidatesPreserved = priorCandidateIds.every((candidateId) =>
    regeneratedEntry?.response_candidates?.some((candidate) => candidate.id === candidateId));
  const regenerationNewCandidateSelected = regeneratedEntry?.response_candidates?.length === priorCandidateIds.length + 1
    && regeneratedEntry.active_candidate_id !== replacedId
    && !priorCandidateIds.includes(regeneratedEntry.active_candidate_id);
  const newCandidateId = regeneratedEntry?.active_candidate_id;
  const switchCandidate = async (candidateId, position) => {
    const button = [...document.querySelectorAll('[data-select-candidate-id]')]
      .find((element) => element.dataset.selectCandidateId === candidateId && !element.disabled);
    if (!button) return false;
    button.focus();
    button.scrollIntoView({ block: 'center' });
    const bounds = button.getBoundingClientRect();
    const hit = document.elementFromPoint(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
    if (hit !== button && !button.contains(hit)) return false;
    button.click();
    const rendered = await waitForState(() => document.querySelector('.conversation-candidate-count')?.textContent,
      (text) => text === `${position} / ${priorCandidateIds.length + 1}`, {
        intervalMs: null, timeoutMs: 15000,
        subscribe(notify) {
          const observer = new MutationObserver(notify);
          observer.observe(document.querySelector('#conversation-entries'), { childList: true, subtree: true, characterData: true });
          return () => observer.disconnect();
        },
      });
    const saved = await window.ataraxia.conversation.get(projectName, sessionId);
    return rendered.matched && saved.entries[editQueryIndex]?.active_candidate_id === candidateId;
  };
  const priorId = priorCandidateIds.at(-1);
  const switchedBack = regenerationNewCandidateSelected && priorId && await switchCandidate(priorId, priorCandidateIds.length);
  const candidateSwitchVerified = Boolean(switchedBack && await switchCandidate(newCandidateId, priorCandidateIds.length + 1));
  const regenerationControlRestored = Boolean(document.querySelector('#conversation-entries > li[data-entry-kind="assistant_report"]:last-child [data-regenerate-answer]:not(:disabled)'));
  const conversationQueryRegenerationOperation = answerControlsValid && regenerationControlRestored && regenerationMenuShown && regenerationStarted && regenerationCompleted
    && regenerationStableRequestId && regeneratedEntry?.turn_status === 'completed'
    && regenerationNewCandidateSelected && regenerationPriorCandidatesPreserved && candidateSwitchVerified;
  return { regenerationMenuShown, regenerationStarted, regenerationCompleted, regenerationStableRequestId,
    regenerationPriorCandidatesPreserved, regenerationNewCandidateSelected, candidateSwitchVerified, conversationQueryRegenerationOperation,
    regenerationLatestQueryIndex, regenerationActiveCandidate, regenerationEntry };
}

export async function inspectConversationQueryEdit(projectName, sessionId, waitForDom) {
  const waitFor = (predicate) => waitForDom(predicate, { timeoutMs: 5000, characterData: false,
    attributeFilter: ['open', 'class'] });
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
    const findTarget = () => [...document.querySelectorAll('#conversation-entries li[data-entry-kind="user_query"]')]
      .find((entry) => entry.dataset.entryIndex === String(editQueryIndex) && entry.dataset.tokenCountBody === from);
    await waitFor(findTarget);
    const target = findTarget();
    if (!target) return { targetFound: false, menuCreated: false, actionFound: false,
      opened: false, initialized: false, closed: true, saved: false, conversation: editQueryBefore };
    target?.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 8, clientY: 8 }));
    const owner = target?.closest('li[data-entry-kind="user_query"]');
    const menuCreated = Boolean(owner?.querySelector('[data-conversation-entry-context-menu="true"]'));
    const editAction = owner?.querySelector('[data-conversation-entry-context-menu="true"] [data-edit-conversation-query="true"]');
    editAction?.click();
    const opened = Boolean(await waitFor(() => document.querySelector('.conversation-query-edit-dialog[open]')));
    const dialog = document.querySelector('.conversation-query-edit-dialog[open]');
    const editor = dialog?.querySelector('textarea.ui-textarea');
    const initialized = opened && Boolean(await waitFor(() => editor?.value === from
      && Boolean(dialog.getAttribute('aria-labelledby')) && document.activeElement === editor));
    const operation = { targetFound: Boolean(target), menuCreated, actionFound: Boolean(editAction), opened, initialized };
    if (!initialized) {
      if (dialog?.open) dialog.querySelector('.conversation-query-edit-actions button[type="button"]')?.click();
      return { ...operation, closed: !dialog?.open, saved: false, conversation: await window.ataraxia.conversation.get(projectName, sessionId) };
    }
    editor.value = to;
    editor.dispatchEvent(new Event('input', { bubbles: true }));
    dialog.querySelector('.conversation-query-edit-actions button')?.click();
    const closed = await waitFor(() => !dialog.isConnected);
    let persistedConversation = await window.ataraxia.conversation.get(projectName, sessionId);
    const deadline = Date.now() + 5000;
    while (closed && Date.now() < deadline && persistedConversation.entries[editQueryIndex]?.body !== to) {
      await new Promise(resolve => setTimeout(resolve, 25));
      persistedConversation = await window.ataraxia.conversation.get(projectName, sessionId);
    }
    return { ...operation, closed, saved: closed && persistedConversation.entries[editQueryIndex]?.body === to,
      conversation: persistedConversation };
  };
  const editQuerySaved = editQueryIndex >= 0
    ? await editQueryViaContextMenu(editQueryOriginalBody, 'Synthetic GUI edited request')
    : { opened: false, initialized: false, closed: false, saved: false, conversation: editQueryBefore };
  const selectWhileEdited = async (id) => {
    const deadline = Date.now() + 5000;
    while (Date.now() < deadline) {
      const current = await window.ataraxia.conversation.get(projectName, sessionId);
      const entry = current.entries[editQueryIndex];
      if (entry?.active_candidate_id === id) return true;
      const ids = entry?.response_candidates?.map(candidate => candidate.id) ?? [];
      const position = ids.indexOf(entry?.active_candidate_id);
      const next = ids[position + Math.sign(ids.indexOf(id) - position)];
      const button = [...document.querySelectorAll('#conversation-entries button[data-select-candidate-id]')]
        .find(node => node.dataset.selectCandidateId === next && !node.disabled);
      button?.click();
      await new Promise(resolve => setTimeout(resolve, 50));
    }
    return false;
  };
  const editedRequest = editQuerySaved.conversation?.entries[editQueryIndex];
  const selectedBeforeEditSwitch = editedRequest?.active_candidate_id;
  const alternate = editedRequest?.response_candidates?.find(candidate => candidate.id !== selectedBeforeEditSwitch)?.id;
  const editedCandidateSwitch = Boolean(editQuerySaved.saved && alternate && await selectWhileEdited(alternate)
    && await selectWhileEdited(selectedBeforeEditSwitch));
  const editQueryRestored = editQuerySaved.saved
    ? await editQueryViaContextMenu('Synthetic GUI edited request', editQueryOriginalBody)
    : { opened: false, initialized: false, closed: false, saved: false,
      conversation: editQuerySaved.conversation ?? editQueryBefore };
  return { editQueryBefore, editQueryIndex, editQueryOriginalBody, editQueryReportsBefore, editQuerySaved, editQueryRestored,
    editedCandidateSwitch };
}

export async function inspectTextComparison() {
  const group = document.querySelector('#composer-assistance-tools');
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
  let closeEvents = 0;
  const recordClose = () => { closeEvents += 1; };
  dialog.addEventListener('close', recordClose);
  const waitForClose = async (target) => {
    const deadline = Date.now() + 1500;
    const expectedCloseEvents = target === input ? 1 : 2;
    while (Date.now() < deadline && (dialog.open || closeEvents < expectedCloseEvents || document.activeElement !== target)) {
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
  };
  setDraft(draft);
  button.focus();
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
  await waitForClose(input);
  const comparisonDraftApplied = input.value === 'Synthetic GUI revised request';
  const comparisonDialogClosed = !dialog.open;
  const comparisonFocusReturnedToDraft = document.activeElement === input;
  const comparisonRequestCountPreserved = countRequests() === requestCount;
  const comparisonApplied = comparisonDraftApplied && comparisonDialogClosed
    && comparisonFocusReturnedToDraft && comparisonRequestCountPreserved;
  setDraft(draft);
  button.focus();
  button.click();
  const comparisonCancelOpened = dialog.open;
  proposal.value = 'Cancelled GUI revision';
  proposal.dispatchEvent(new Event('input', { bubbles: true }));
  document.querySelector('#text-comparison-run').click();
  document.querySelector('#text-comparison-close').click();
  await waitForClose(button);
  const comparisonCancelled = !dialog.open && input.value === draft
    && document.activeElement === button && countRequests() === requestCount;
  dialog.removeEventListener('close', recordClose);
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
    const style = getStyle(input);
    const rootFontSize = Number.parseFloat(getStyle(documentRef.documentElement).fontSize);
    const maxComposerHeight = Number.parseFloat(style.maxHeight);
    const composerStylesMatch = rootFontSize > 0 && style.fieldSizing === 'content' && style.overflowY === 'auto'
      && Math.abs(Number.parseFloat(style.minHeight) - 3 * rootFontSize) < 0.1
      && Math.abs(maxComposerHeight - 10 * rootFontSize) < 0.1;
    const restoredHeight = measure('');
    const composerBoundedHeight = composerStylesMatch && singleLineHeight.height > 0 && multilineHeight.height > singleLineHeight.height
      && boundedHeight.height >= multilineHeight.height && boundedHeight.height <= maxComposerHeight + 1
      && boundedHeight.scrollHeight > boundedHeight.clientHeight
      && Math.abs(restoredHeight.height - singleLineHeight.height) <= 1;
    return { expansionHiddenForSingleLine, composerBoundedHeight, composerStylesMatch, singleLineHeight, multilineHeight,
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
  const surfaceProbe = document.createElement('span');
  surfaceProbe.style.backgroundColor = 'var(--surface)';
  dialog.append(surfaceProbe);
  const dialogSurfaceMatchesTheme = style.backgroundColor === getComputedStyle(surfaceProbe).backgroundColor;
  surfaceProbe.remove();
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
  return { expansionAvailable, expansionOpened, dialogSurfaceMatchesTheme, liveDraftSynchronized,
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

export function inspectCurrentModelComparisonControls() {
  for (const button of document.querySelectorAll('#conversation-entries button[data-compare-models-entry-index]')) {
    const index = button.dataset.compareModelsEntryIndex, request = button.dataset.compareModelsRequestId;
    if (!/^\d+$/u.test(index ?? '') || !request || button.dataset.icon !== 'compare-text'
        || !button.getAttribute('aria-label') || !button.dataset.tooltip || button.disabled) {
      throw new Error('Model comparison control does not identify an available request.');
    }
    window.__ataraxiaGuiSmokeMarkInspected(button, 'model-comparison-request-control', true);
  }
}

export async function inspectModelComparison(projectName, sessionId, messages, waitForDom) {
  const isAnswerRendered = (source) => typeof source === 'string'
    && document.querySelector('#conversation-entries > li[data-entry-kind="assistant_report"]:last-child [data-quote-primary-body]')?.textContent
      === window.__ataraxiaGuiSmokeRenderMarkdown(source)?.text;
  const deadline = Date.now() + 10000;
  const projectRow = () => [...document.querySelectorAll('#project-list > li[data-project-name]')]
    .find((row) => row.dataset.projectName === projectName);
  const sessionButton = () => [...(projectRow()?.querySelectorAll('[data-session-select]') ?? [])]
    .find((button) => button.dataset.sessionId === sessionId);
  const comparisonButton = () => document.querySelector('#conversation-entries button[data-compare-models-entry-index]');
  const accordion = projectRow()?.querySelector('[data-project-accordion][aria-expanded="false"]');
  accordion?.click();
  await waitForDom(() => sessionButton(), { timeoutMs: Math.max(1, deadline - Date.now()), characterData: false });
  const target = sessionButton();
  if (target?.getAttribute('aria-pressed') !== 'true') target?.click();
  await waitForDom(() => sessionButton()?.getAttribute('aria-pressed') === 'true'
      && document.querySelector('#conversation-entries')?.getAttribute('aria-busy') === 'false'
      && comparisonButton(), { timeoutMs: Math.max(1, deadline - Date.now()), characterData: false });
  if (sessionButton()?.getAttribute('aria-pressed') !== 'true'
      || document.querySelector('#conversation-entries')?.getAttribute('aria-busy') !== 'false'
      || !comparisonButton()) throw new Error('Model comparison target is not ready');
  const initial = await window.ataraxia.conversation.get(projectName, sessionId);
  const originalCandidateId = [...initial.entries].reverse().find((entry) => entry.kind === 'user_query')?.active_candidate_id;
  let compareModelsButton = comparisonButton();
  const comparisonRequestId = compareModelsButton?.dataset.compareModelsRequestId;
  const comparisonFocusTarget = () => [...document.querySelectorAll('#conversation-entries button[data-compare-models-entry-index]')]
    .find(button => button.dataset.compareModelsRequestId === comparisonRequestId);
  compareModelsButton?.focus();
  compareModelsButton?.click();
  const comparisonDialog = document.querySelector('#model-comparison-dialog');
  await waitForDom(() => comparisonDialog?.open, { timeoutMs: 5000, characterData: false });
  let comparisonProfiles = [...document.querySelectorAll('#model-comparison-profiles input[type="checkbox"]')];
  for (const checkbox of comparisonProfiles.slice(0, 2)) {
    checkbox.checked = true;
    checkbox.dispatchEvent(new Event('change', { bubbles: true }));
  }
  const comparisonSelectedTwo = comparisonProfiles.filter((checkbox) => checkbox.checked).length === 2
    && !document.querySelector('#model-comparison-run').disabled;
  document.querySelector('#model-comparison-cancel').click();
  await waitForDom(() => !comparisonDialog.open && document.activeElement === comparisonFocusTarget(),
    { timeoutMs: 3000, characterData: false, events: ['focusin'] });
  const conversationAfterComparisonCancel = await window.ataraxia.conversation.get(projectName, sessionId);
  const comparisonCancelChecks = {
    dialogClosed: !comparisonDialog.open,
    focusReturned: Boolean(comparisonFocusTarget()) && document.activeElement === comparisonFocusTarget(),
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
  await waitForDom(() => comparisonDialog.open, { timeoutMs: 3000, characterData: false });
  comparisonProfiles = [...document.querySelectorAll('#model-comparison-profiles input[type="checkbox"]')];
  for (const checkbox of comparisonProfiles.slice(0, 2)) {
    checkbox.checked = true;
    checkbox.dispatchEvent(new Event('change', { bubbles: true }));
  }
  document.querySelector('#model-comparison-run').click();
  const comparisonFinishedDeadline = Date.now() + 10000;
  let afterModelComparison;
  while (Date.now() < comparisonFinishedDeadline) {
    afterModelComparison = await window.ataraxia.conversation.get(projectName, sessionId);
    const latest = [...afterModelComparison.entries].reverse().find((entry) => entry.kind === 'user_query');
    const candidates = latest?.response_candidates?.filter((item) => item.generation_metadata?.operation === 'model_comparison') ?? [];
    const navigationCount = document.querySelector('.conversation-candidate-count')?.textContent;
    const active = latest?.response_candidates?.find(item => item.id === latest.active_candidate_id);
    if (candidates.length === 2 && navigationCount?.endsWith(`/ ${latest.response_candidates.length}`)
        && isAnswerRendered(active?.response_text)) break;
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  afterModelComparison ??= await window.ataraxia.conversation.get(projectName, sessionId);
  const comparedRequest = [...afterModelComparison.entries].reverse().find((entry) => entry.kind === 'user_query');
  const comparedCandidates = comparedRequest?.response_candidates?.filter((item) => item.generation_metadata?.operation === 'model_comparison') ?? [];
  const modelComparisonDetails = { dialogOpened: Boolean(comparisonDialog?.open === false),
    selectedTwo: comparisonSelectedTwo, cancelPreservedState: comparisonCancelPreservedState, comparisonCancelChecks,
    status: document.querySelector('#project-status').textContent,
    candidateCount: comparedCandidates.length, activeCandidateId: comparedRequest?.active_candidate_id ?? '',
    originalCandidateId: originalCandidateId ?? '', profileIds: comparedCandidates.map((item) => item.generation_metadata?.profile_id ?? ''),
    references: comparedCandidates.map((item) => ({ manifest: item.manifest ?? '', revision: item.snapshot_revision,
      metadata: item.generation_metadata?.profile_id ?? '' })),
    rendered: isAnswerRendered(comparedRequest?.response_candidates?.find(item => item.id === comparedRequest.active_candidate_id)?.response_text),
    navigationCount: document.querySelector('.conversation-candidate-count')?.textContent };
  const modelComparisonCandidatesSaved = modelComparisonDetails.dialogOpened && modelComparisonDetails.selectedTwo
    && modelComparisonDetails.cancelPreservedState
    && modelComparisonDetails.candidateCount === 2
    && modelComparisonDetails.activeCandidateId === modelComparisonDetails.originalCandidateId
    && modelComparisonDetails.references.every((reference) => /^snapshot-completed-\d{8}-[a-f0-9]{32}\.json$/u.test(reference.manifest)
      && Number.isSafeInteger(reference.revision) && Boolean(reference.metadata))
    && modelComparisonDetails.rendered && Boolean(modelComparisonDetails.navigationCount);
  if (!modelComparisonCandidatesSaved) throw new Error('Model comparison save failed: ' + JSON.stringify(modelComparisonDetails));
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
  const cancelDeadline = Date.now() + 5000;
  while (savedComparisonDialog?.open && Date.now() < cancelDeadline) {
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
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
      && (document.querySelector('#project-status').textContent !== messages.gui_answer_snapshot_restored
        || !isAnswerRendered(comparisonCandidateToSelect?.response_text))) {
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  const comparisonSelectedConversation = await window.ataraxia.conversation.get(projectName, sessionId);
  const comparisonSelectedRequest = [...comparisonSelectedConversation.entries].reverse().find((entry) => entry.kind === 'user_query');
  const modelComparisonSnapshotSelectedAndRestored = savedResponseComparisonOperation
    && comparisonSelectedRequest?.active_candidate_id === comparisonCandidateToSelect?.id
    && isAnswerRendered(comparisonCandidateToSelect?.response_text);
  const originalRestoreDeadline = Date.now() + 5000;
  let originalReselectedConversation;
  let originalReselectedRequest;
  while (Date.now() < originalRestoreDeadline) {
    originalReselectedConversation = await window.ataraxia.conversation.get(projectName, sessionId);
    originalReselectedRequest = [...originalReselectedConversation.entries].reverse().find((entry) => entry.kind === 'user_query');
    const originalIndex = originalReselectedRequest?.response_candidates?.findIndex(item => item.id === originalCandidateId) ?? -1;
    const selectedIndex = originalReselectedRequest?.response_candidates?.findIndex(item => item.id === originalReselectedRequest.active_candidate_id) ?? -1;
    if (selectedIndex === originalIndex && isAnswerRendered(originalReselectedRequest?.response_candidates?.[originalIndex]?.response_text)) break;
    const targetId = originalReselectedRequest?.response_candidates?.[selectedIndex + Math.sign(originalIndex - selectedIndex)]?.id;
    const button = [...document.querySelectorAll('#conversation-entries button[data-select-candidate-id]')]
      .find(item => item.dataset.selectCandidateId === targetId && !item.disabled);
    if (button && selectedIndex !== originalIndex) button.click();
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  const modelComparisonOriginalReselected = originalReselectedRequest?.active_candidate_id === originalCandidateId
    && isAnswerRendered(originalReselectedRequest?.response_candidates?.find(item => item.id === originalCandidateId)?.response_text);
  return { modelComparisonCandidatesSaved, modelComparisonCancelPreservedState: comparisonCancelPreservedState,
    modelComparisonSnapshotSelectedAndRestored, modelComparisonOriginalReselected, modelComparisonDetails };
}

export async function inspectWaitingTimeline(originalSessionId, fixtureSessionId, expectedWaiting, waitForDom) {
  const find = (id) => [...document.querySelectorAll('[data-session-select]')].find((button) => button.dataset.sessionId === id);
  const wait = (predicate) => waitForDom(predicate, { timeoutMs: 5000, events: ['toggle', 'focusin'] });
  const inspect = () => {
    const workflow = document.querySelector('#conversation-entries .conversation-workflow-details');
    const role = workflow?.querySelector('[data-workflow-role]');
    if (!role || workflow.querySelector('[data-workflow-timeline]')) return false;
    workflow.open = true;
    role.querySelector('summary')?.click();
    const valid = role.open && role.textContent.includes('Synthetic review')
      && role.textContent.includes('12 ms') && role.textContent.includes('4');
    role.querySelector('summary')?.click();
    workflow.open = false;
    return valid;
  };
  try {
    find(originalSessionId)?.click();
    if (!await wait(() => find(originalSessionId)?.getAttribute('aria-pressed') === 'true' && find(fixtureSessionId))) return false;
    find(fixtureSessionId).click();
    if (!await wait(() => find(fixtureSessionId)?.getAttribute('aria-pressed') === 'true'
      && document.querySelector('#conversation-entries')?.getAttribute('aria-busy') === 'false'
      && document.querySelector('#conversation-entries [data-workflow-role]'))) return false;
    return inspect();
  } finally { find(originalSessionId)?.click(); }
}

export async function inspectConversationPaging(originalSessionId, pagingSessionId, waitForDom) {
  const find = (id) => [...document.querySelectorAll('[data-session-select]')].find((button) => button.dataset.sessionId === id);
  const wait = (predicate) => waitForDom(predicate, { timeoutMs: 5000, events: ['scroll', 'toggle', 'focusin'] });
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

