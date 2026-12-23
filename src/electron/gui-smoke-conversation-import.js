export async function inspectConversationImports(projectName, originalSessionId, importCompletedStatus, waitForDom, waitForState) {
  if (typeof importCompletedStatus !== 'string' || !importCompletedStatus) throw new Error('Import status translation is missing.');
  const branchRow = [...document.querySelectorAll('#project-list > li[data-project-name]')]
    .find((row) => row.dataset.projectName === projectName);
  if (!branchRow) throw new Error('Import project row is missing.');
  const importConversationButton = branchRow?.querySelector('[data-import-conversation]');
  importConversationButton?.click();
  await waitForDom(() => document.querySelector('#conversation-import-choice-dialog').open, { timeoutMs: 8000 });
  const conversationImportChoiceShown = document.querySelector('#conversation-import-choice-dialog').open
    && document.querySelectorAll('#conversation-import-choice-options input[data-conversation-import-choice]').length === 2;
  const selectedImportChoice = [...document.querySelectorAll('#conversation-import-choice-options input[data-conversation-import-choice]')]
    .find((input) => input.closest('label')?.textContent.includes('Imported smoke'));
  selectedImportChoice?.click();
  const importRadios = [...document.querySelectorAll('#conversation-import-choice-options input[data-conversation-import-choice]')];
  const importRadioStyles = importRadios.length === 2 && importRadios.every((input) =>
    input.classList.contains('ui-input') && getComputedStyle(input).appearance === 'none'
    && getComputedStyle(input).maskImage.includes(input.checked ? 'radio-checked.svg' : 'radio-unchecked.svg'));
  document.querySelector('#conversation-import-choice-confirm')?.click();
  const conversationImportChoiceSelected = Boolean(selectedImportChoice?.checked) && importRadioStyles;
  await waitForDom(() => document.querySelector('#project-status').textContent === importCompletedStatus, { timeoutMs: 8000 });
  const importedSessionResult = await waitForState(async () => (await window.ataraxia.sessions.list(projectName))
    .find((session) => session.title === 'Imported smoke' && session.archived === true), Boolean,
  { timeoutMs: 5000, intervalMs: 250 });
  const importedSessionRecord = importedSessionResult.state;
  const importedSessionId = importedSessionRecord?.id ?? '';
  const importedSessionAbsentFromActiveList = importedSessionId
    ? !branchRow?.querySelector(':scope > .project-sessions > ul [data-session-select="' + importedSessionId + '"]') : false;
  const conversationImported = document.querySelector('#project-status').textContent === importCompletedStatus
    && Boolean(importedSessionRecord) && importedSessionAbsentFromActiveList;
  const sillyTavernJsonlImportButton = branchRow?.querySelector('[data-import-conversation]');
  sillyTavernJsonlImportButton?.click();
  const sillyTavernJsonlSessionButton = () => [...(branchRow?.querySelectorAll('[data-session-select]') ?? [])]
    .find((button) => button.querySelector('span')?.textContent === 'Smoke Character');
  await waitForDom(() => !((document.querySelector('#project-status').textContent !== importCompletedStatus
        || !sillyTavernJsonlSessionButton())), { timeoutMs: 8000 });
  const sillyTavernJsonlSession = sillyTavernJsonlSessionButton();
  const sillyTavernJsonlSessionId = sillyTavernJsonlSession?.dataset.sessionId ?? '';
  const sillyTavernJsonlConversation = sillyTavernJsonlSessionId
    ? await window.ataraxia.conversation.get(projectName, sillyTavernJsonlSessionId) : null;
  const sillyTavernJsonlImportedAndReadBack = document.querySelector('#project-status').textContent === importCompletedStatus
    && sillyTavernJsonlConversation?.entries[0]?.body === 'Synthetic SillyTavern JSONL question'
    && sillyTavernJsonlConversation?.entries[1]?.response_candidates?.length === 2
    && sillyTavernJsonlConversation.entries[1].response_candidates[1]?.response_text === 'Synthetic selected swipe'
    && sillyTavernJsonlConversation.entries[1]?.active_candidate_id === 'import-00001-01';
  const previousSessionButton = document.querySelector('#project-list [data-session-select][aria-pressed="true"]');
  const previousSessionId = previousSessionButton?.dataset.sessionId;
  sillyTavernJsonlSession?.click();
  const importedEntry = () => document.querySelector('#conversation-entries li[data-entry-index="1"]');
  const importedOptions = () => document.querySelector('[data-conversation-entry-context-menu="true"]');
  const importedSessionSelected = () => document.querySelector('#selected-session')?.textContent
    === projectName + ' / Smoke Character'
    && importedEntry()?.querySelector('[data-quote-primary-body]')?.textContent === 'Synthetic selected swipe'
    && document.querySelector('#project-list [data-session-select="' + CSS.escape(sillyTavernJsonlSessionId) + '"]')
      ?.getAttribute('aria-pressed') === 'true';
  await waitForDom(() => importedSessionSelected(), { timeoutMs: 8000 });
  const importedSessionSelectedAndRendered = importedSessionSelected();
  const openImportedOptions = () => {
    importedEntry()?.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 10, clientY: 10 }));
  };
  openImportedOptions();
  await waitForDom(() => importedOptions(), { timeoutMs: 8000 });
  const selectionsBefore = window.__ataraxiaGuiSmokeSessionSelections ?? 0;
  const selectImported = async (candidateId, expectedText) => {
    if (!importedOptions()) openImportedOptions();
    const button = importedOptions()?.querySelector('[data-select-candidate-id="' + candidateId + '"]');
    if (!button || button.disabled) return false;
    button.click();
    const result = await waitForState(() => {
      const selected = importedOptions()?.querySelector('[data-select-candidate-id="' + candidateId + '"]');
      const body = document.querySelector('#conversation-entries li[data-entry-index="1"] [data-quote-primary-body]');
      if (selected?.getAttribute('aria-pressed') === 'true' && body?.textContent === expectedText) {
        return true;
      }
      if (!importedOptions() && body?.textContent === expectedText) openImportedOptions();
      return false;
    }, Boolean, { timeoutMs: 8000, intervalMs: 25 });
    if (!result.matched) return false;
    const saved = await window.ataraxia.conversation.get(projectName, sillyTavernJsonlSessionId);
    importedOptions()?.remove();
    return saved.entries[1].active_candidate_id === candidateId && saved.entries[1].body === expectedText;
  };
  const importedFirstText = sillyTavernJsonlConversation?.entries[1]?.response_candidates[0]?.response_text;
  const importedFirstSelected = await selectImported('import-00001-00', importedFirstText);
  const importedOriginalSelected = importedFirstSelected
    && await selectImported('import-00001-01', 'Synthetic selected swipe');
  const importedCandidateTranscriptOnly = importedFirstSelected && importedOriginalSelected
    && window.__ataraxiaGuiSmokeSessionSelections === selectionsBefore;
  if (previousSessionId) {
    document.querySelector('#project-list [data-session-select="' + CSS.escape(previousSessionId) + '"]')?.click();
    await waitForDom(() => document.querySelector('#project-list [data-session-select="' + CSS.escape(previousSessionId) + '"][aria-pressed="true"]'), { timeoutMs: 8000 });
  }
  const ataraxiaJsonlImportButton = branchRow?.querySelector('[data-import-conversation]');
  ataraxiaJsonlImportButton?.click();
  const ataraxiaJsonlSessionButton = () => [...(branchRow?.querySelectorAll('[data-session-select]') ?? [])]
    .find((button) => button.querySelector('span')?.textContent === 'Ataraxia JSONL smoke');
  await waitForDom(() => !((document.querySelector('#project-status').textContent !== importCompletedStatus
        || !ataraxiaJsonlSessionButton())), { timeoutMs: 8000 });
  const ataraxiaJsonlSessionId = ataraxiaJsonlSessionButton()?.dataset.sessionId ?? '';
  const ataraxiaJsonlConversation = ataraxiaJsonlSessionId
    ? await window.ataraxia.conversation.get(projectName, ataraxiaJsonlSessionId) : null;
  const ataraxiaJsonlImportedAndReadBack = document.querySelector('#project-status').textContent === importCompletedStatus
    && ataraxiaJsonlConversation?.entries?.map((entry) => entry.body).join('|')
      === 'Synthetic Ataraxia JSONL question|Synthetic Ataraxia JSONL answer'
    && ataraxiaJsonlConversation?.entries?.length === 2;
  const libreChatJsonImportButton = branchRow?.querySelector('[data-import-conversation]');
  libreChatJsonImportButton?.click();
  const libreChatJsonSessionButton = () => [...(branchRow?.querySelectorAll('[data-session-select]') ?? [])]
    .find((button) => button.querySelector('span')?.textContent === 'LibreChat GUI smoke');
  await waitForDom(() => !((document.querySelector('#project-status').textContent !== importCompletedStatus
        || !libreChatJsonSessionButton())), { timeoutMs: 8000 });
  const libreChatJsonSessionId = libreChatJsonSessionButton()?.dataset.sessionId ?? '';
  const libreChatJsonConversation = libreChatJsonSessionId
    ? await window.ataraxia.conversation.get(projectName, libreChatJsonSessionId) : null;
  const libreChatJsonImportedAndReadBack = document.querySelector('#project-status').textContent === importCompletedStatus
    && libreChatJsonConversation?.entries?.map((entry) => entry.body).join('|')
      === 'Synthetic LibreChat question|Synthetic LibreChat selected answer'
    && libreChatJsonConversation?.import_metadata?.omitted_branch_count === 1;
  const findOriginalButton = () => [...document.querySelectorAll('#project-list [data-session-select]')]
    .find((button) => button.dataset.sessionId === originalSessionId);
  const originalButton = findOriginalButton();
  if (!originalButton) throw new Error('Original session is missing after import.');
  if (originalButton.getAttribute('aria-pressed') !== 'true') originalButton.click();
  await waitForDom(() => !((findOriginalButton()?.getAttribute('aria-pressed') !== 'true'
        || !document.querySelector('#conversation-entries button[data-compare-models-entry-index]'))), { timeoutMs: 8000 });
  const originalRestored = findOriginalButton()?.getAttribute('aria-pressed') === 'true'
    && Boolean(document.querySelector('#conversation-entries button[data-compare-models-entry-index]'));
  const passed = conversationImportChoiceShown && conversationImportChoiceSelected && conversationImported
    && importedSessionAbsentFromActiveList && sillyTavernJsonlImportedAndReadBack && importedSessionSelectedAndRendered
    && importedCandidateTranscriptOnly && ataraxiaJsonlImportedAndReadBack && libreChatJsonImportedAndReadBack
    && importedSessionRecord?.tags?.join('|') === 'smoke|imported' && importedSessionRecord?.pinned === true
    && sillyTavernJsonlConversation?.import_metadata?.source_format === 'sillytavern_jsonl'
    && ataraxiaJsonlConversation?.import_metadata?.source_format === 'ataraxia_jsonl'
    && libreChatJsonConversation?.import_metadata?.source_format === 'librechat_json' && originalRestored;
  return { passed, originalRestored, conversationImportChoiceShown, conversationImportChoiceSelected, conversationImported,
    importedSessionAbsentFromActiveList, importedSessionId, sillyTavernJsonlSessionId,
    sillyTavernJsonlImportedAndReadBack, importedSessionSelectedAndRendered, importedCandidateTranscriptOnly,
    ataraxiaJsonlSessionId, ataraxiaJsonlImportedAndReadBack, libreChatJsonSessionButton,
    libreChatJsonSessionId, libreChatJsonConversation, libreChatJsonImportedAndReadBack };
}

export async function inspectChatGptZipImport(projectName, restoreSessionId, importCompletedStatus, importCancelledStatus, waitForDom) {
  if (typeof importCompletedStatus !== 'string' || !importCompletedStatus) throw new Error('Import status translation is missing.');
  if (typeof importCancelledStatus !== 'string' || !importCancelledStatus) throw new Error('Import cancellation translation is missing.');
  const branchRow = [...document.querySelectorAll('#project-list > li[data-project-name]')]
    .find((row) => row.dataset.projectName === projectName);
  if (!branchRow) throw new Error('ZIP import project row is missing.');
  const zipImportButton = branchRow?.querySelector('[data-import-conversation]');
  const conversationSessionIds = () => [...(branchRow?.querySelectorAll('[data-session-select]') ?? [])]
    .map((button) => button.dataset.sessionId).sort();
  const conversationSessionTitles = () => [...(branchRow?.querySelectorAll('[data-session-select]') ?? [])]
    .map((button) => button.querySelector('span')?.textContent ?? button.textContent);
  const chatGptZipSessionsBeforeCancel = conversationSessionIds();
  zipImportButton?.click();
  await waitForDom(() => document.querySelector('#conversation-import-choice-dialog').open, { timeoutMs: 8000 });
  const chatGptZipCancelShown = document.querySelector('#conversation-import-choice-dialog').open
    && document.querySelectorAll('#conversation-import-choice-options input[data-conversation-import-choice]').length === 2
    && [...document.querySelectorAll('#conversation-import-choice-options label')].some((label) => label.textContent.includes('Other ZIP smoke'))
    && [...document.querySelectorAll('#conversation-import-choice-options label')].some((label) => label.textContent.includes('ZIP imported smoke'));
  document.querySelector('#conversation-import-choice-cancel')?.click();
  await waitForDom(() => !((document.querySelector('#conversation-import-choice-dialog').open
        || document.querySelector('#project-status').textContent !== importCancelledStatus)), { timeoutMs: 8000 });
  const chatGptZipCancelPreservedSessions = document.querySelector('#project-status').textContent === importCancelledStatus
    && JSON.stringify(conversationSessionIds()) === JSON.stringify(chatGptZipSessionsBeforeCancel)
    && !conversationSessionTitles().includes('ZIP imported smoke') && !conversationSessionTitles().includes('Other ZIP smoke');
  zipImportButton?.click();
  await waitForDom(() => document.querySelector('#conversation-import-choice-dialog').open, { timeoutMs: 8000 });
  const zipChoiceInputs = [...document.querySelectorAll('#conversation-import-choice-options input[data-conversation-import-choice]')];
  const zipChoiceInput = zipChoiceInputs
    .find((input) => input.closest('label')?.textContent.includes('ZIP imported smoke'));
  const zipOtherChoiceInput = zipChoiceInputs
    .find((input) => input.closest('label')?.textContent.includes('Other ZIP smoke'));
  const chatGptZipChoiceShown = document.querySelector('#conversation-import-choice-dialog').open
    && zipChoiceInputs.length === 2 && Boolean(zipChoiceInput && zipOtherChoiceInput);
  zipOtherChoiceInput?.click();
  zipChoiceInput?.click();
  const chatGptZipChoiceSelected = Boolean(zipChoiceInput?.checked && !zipOtherChoiceInput?.checked
    && document.querySelectorAll('#conversation-import-choice-options input:checked').length === 1);
  document.querySelector('#conversation-import-choice-confirm')?.click();
  const zipImportedSessionButton = () => [...(branchRow?.querySelectorAll('[data-session-select]') ?? [])]
    .find((button) => button.querySelector('span')?.textContent === 'ZIP imported smoke');
  await waitForDom(() => !((document.querySelector('#project-status').textContent !== importCompletedStatus || !zipImportedSessionButton())), { timeoutMs: 8000 });
  const chatGptZipSessionButton = zipImportedSessionButton();
  const chatGptZipImported = chatGptZipChoiceSelected
    && document.querySelector('#project-status').textContent === importCompletedStatus
    && Boolean(chatGptZipSessionButton);
  const chatGptZipImportedSessionId = chatGptZipSessionButton?.dataset.sessionId ?? '';
  const conversation = chatGptZipImportedSessionId
    ? await window.ataraxia.conversation.get(projectName, chatGptZipImportedSessionId) : null;
  const zipImportDiagnostics = {
    sourceFormatMatches: conversation?.import_metadata?.source_format === 'chatgpt_export_json',
    messagesMatch: conversation?.entries.map((entry) => entry.body).join('|')
      === 'Question from synthetic ChatGPT ZIP|Answer from synthetic ChatGPT ZIP',
    otherConversationExcluded: !conversationSessionTitles().includes('Other ZIP smoke'),
    originalRestored: false,
  };
  const passed = chatGptZipCancelShown && chatGptZipCancelPreservedSessions && chatGptZipChoiceShown && chatGptZipChoiceSelected
    && chatGptZipImported && zipImportDiagnostics.sourceFormatMatches && zipImportDiagnostics.messagesMatch
    && zipImportDiagnostics.otherConversationExcluded;
  let restored = true;
  if (restoreSessionId) {
    // インポート通知後もセッション切替が進行中の場合がある。
    await waitForDom(() => !(![...document.querySelectorAll('#project-list [data-session-select]')]
          .some((button) => button.dataset.sessionId === chatGptZipImportedSessionId && button.getAttribute('aria-pressed') === 'true')), { timeoutMs: 8000 });
    const findOriginal = () => [...document.querySelectorAll('#project-list [data-session-select]')]
      .find((button) => button.dataset.sessionId === restoreSessionId);
    const original = findOriginal();
    if (original?.getAttribute('aria-pressed') !== 'true') original?.click();
    const deadline = Date.now() + 8000;
    await waitForDom(() => !((findOriginal()?.getAttribute('aria-pressed') !== 'true'
        || !document.querySelector('#conversation-entries button[data-compare-models-entry-index]'))), { timeoutMs: 8000 });
    restored = findOriginal()?.getAttribute('aria-pressed') === 'true'
      && Boolean(document.querySelector('#conversation-entries button[data-compare-models-entry-index]'));
  }
  zipImportDiagnostics.originalRestored = restored;
  if (!passed || !restored) {
    const liveRow = [...document.querySelectorAll('#project-list > li[data-project-name]')]
      .find((row) => row.dataset.projectName === projectName);
    const stored = await window.ataraxia.sessions.list(projectName);
    throw new Error('ZIP import smoke failed: ' + JSON.stringify({ chatGptZipCancelShown, chatGptZipCancelPreservedSessions,
      chatGptZipChoiceShown, chatGptZipChoiceSelected, chatGptZipImported, zipImportDiagnostics,
      status: document.querySelector('#project-status')?.textContent, rowConnected: branchRow.isConnected,
      liveRowMatches: liveRow === branchRow, storedTitles: stored.map((session) => [session.title, session.archived]) }));
  }
  return { passed: passed && restored, chatGptZipImported, chatGptZipCancelShown, chatGptZipCancelPreservedSessions, chatGptZipChoiceShown,
    chatGptZipChoiceSelected, chatGptZipImportedSessionId, zipImportDiagnostics };
}
