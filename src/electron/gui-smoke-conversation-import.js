export async function inspectConversationImports(projectName, originalSessionId, importCompletedStatus) {
  if (typeof importCompletedStatus !== 'string' || !importCompletedStatus) throw new Error('Import status translation is missing.');
  const branchRow = [...document.querySelectorAll('#project-list > li[data-project-name]')]
    .find((row) => row.dataset.projectName === projectName);
  if (!branchRow) throw new Error('Import project row is missing.');
  const importConversationButton = branchRow?.querySelector('[data-import-conversation]');
  importConversationButton?.click();
  const importChoiceDeadline = Date.now() + 8000;
  while (Date.now() < importChoiceDeadline
      && !document.querySelector('#conversation-import-choice-dialog').open) {
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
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
  const importDeadline = Date.now() + 8000;
  while (Date.now() < importDeadline
      && document.querySelector('#project-status').textContent !== importCompletedStatus) {
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  const importedSessionDeadline = Date.now() + 5000;
  let importedSessionRecord;
  while (Date.now() < importedSessionDeadline) {
    importedSessionRecord = (await window.ataraxia.sessions.list(projectName))
      .find((session) => session.title === 'Imported smoke' && session.archived === true);
    if (importedSessionRecord) break;
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  const importedSessionId = importedSessionRecord?.id ?? '';
  const importedSessionAbsentFromActiveList = importedSessionId
    ? !branchRow?.querySelector(':scope > .project-sessions > ul [data-session-select="' + importedSessionId + '"]') : false;
  const conversationImported = document.querySelector('#project-status').textContent === importCompletedStatus
    && Boolean(importedSessionRecord) && importedSessionAbsentFromActiveList;
  const sillyTavernJsonlImportButton = branchRow?.querySelector('[data-import-conversation]');
  sillyTavernJsonlImportButton?.click();
  const sillyTavernJsonlDeadline = Date.now() + 8000;
  const sillyTavernJsonlSessionButton = () => [...(branchRow?.querySelectorAll('[data-session-select]') ?? [])]
    .find((button) => button.querySelector('span')?.textContent === 'Smoke Character');
  while (Date.now() < sillyTavernJsonlDeadline
      && (document.querySelector('#project-status').textContent !== importCompletedStatus
        || !sillyTavernJsonlSessionButton())) {
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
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
  const importedRenderDeadline = Date.now() + 8000;
  const importedSessionSelected = () => document.querySelector('#selected-session')?.textContent
    === projectName + ' / Smoke Character'
    && importedEntry()?.querySelector('[data-quote-primary-body]')?.textContent === 'Synthetic selected swipe'
    && document.querySelector('#project-list [data-session-select="' + CSS.escape(sillyTavernJsonlSessionId) + '"]')
      ?.getAttribute('aria-pressed') === 'true';
  while (Date.now() < importedRenderDeadline && !importedSessionSelected()) {
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  const importedSessionSelectedAndRendered = importedSessionSelected();
  const openImportedOptions = () => {
    importedEntry()?.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 10, clientY: 10 }));
  };
  openImportedOptions();
  const importedDeadline = Date.now() + 8000;
  while (Date.now() < importedDeadline && !importedOptions()) {
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  const selectionsBefore = window.__ataraxiaGuiSmokeSessionSelections ?? 0;
  const selectImported = async (candidateId, expectedText) => {
    if (!importedOptions()) openImportedOptions();
    const button = importedOptions()?.querySelector('[data-select-candidate-id="' + candidateId + '"]');
    if (!button || button.disabled) return false;
    button.click();
    const deadline = Date.now() + 8000;
    while (Date.now() < deadline) {
      const selected = importedOptions()?.querySelector('[data-select-candidate-id="' + candidateId + '"]');
      const body = document.querySelector('#conversation-entries li[data-entry-index="1"] [data-quote-primary-body]');
      if (selected?.getAttribute('aria-pressed') === 'true' && body?.textContent === expectedText) {
        const saved = await window.ataraxia.conversation.get(projectName, sillyTavernJsonlSessionId);
        importedOptions()?.remove();
        return saved.entries[1].active_candidate_id === candidateId && saved.entries[1].body === expectedText;
      }
      if (!importedOptions() && body?.textContent === expectedText) openImportedOptions();
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
    return false;
  };
  const importedFirstText = sillyTavernJsonlConversation?.entries[1]?.response_candidates[0]?.response_text;
  const importedFirstSelected = await selectImported('import-00001-00', importedFirstText);
  const importedOriginalSelected = importedFirstSelected
    && await selectImported('import-00001-01', 'Synthetic selected swipe');
  const importedCandidateTranscriptOnly = importedFirstSelected && importedOriginalSelected
    && window.__ataraxiaGuiSmokeSessionSelections === selectionsBefore;
  if (previousSessionId) {
    document.querySelector('#project-list [data-session-select="' + CSS.escape(previousSessionId) + '"]')?.click();
    const restoreDeadline = Date.now() + 8000;
    while (Date.now() < restoreDeadline
        && !document.querySelector('#project-list [data-session-select="' + CSS.escape(previousSessionId) + '"][aria-pressed="true"]')) {
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
  }
  const ataraxiaJsonlImportButton = branchRow?.querySelector('[data-import-conversation]');
  ataraxiaJsonlImportButton?.click();
  const ataraxiaJsonlDeadline = Date.now() + 8000;
  const ataraxiaJsonlSessionButton = () => [...(branchRow?.querySelectorAll('[data-session-select]') ?? [])]
    .find((button) => button.querySelector('span')?.textContent === 'Ataraxia JSONL smoke');
  while (Date.now() < ataraxiaJsonlDeadline
      && (document.querySelector('#project-status').textContent !== importCompletedStatus
        || !ataraxiaJsonlSessionButton())) {
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  const ataraxiaJsonlSessionId = ataraxiaJsonlSessionButton()?.dataset.sessionId ?? '';
  const ataraxiaJsonlConversation = ataraxiaJsonlSessionId
    ? await window.ataraxia.conversation.get(projectName, ataraxiaJsonlSessionId) : null;
  const ataraxiaJsonlImportedAndReadBack = document.querySelector('#project-status').textContent === importCompletedStatus
    && ataraxiaJsonlConversation?.entries?.map((entry) => entry.body).join('|')
      === 'Synthetic Ataraxia JSONL question|Synthetic Ataraxia JSONL answer'
    && ataraxiaJsonlConversation?.entries?.length === 2;
  const libreChatJsonImportButton = branchRow?.querySelector('[data-import-conversation]');
  libreChatJsonImportButton?.click();
  const libreChatJsonDeadline = Date.now() + 8000;
  const libreChatJsonSessionButton = () => [...(branchRow?.querySelectorAll('[data-session-select]') ?? [])]
    .find((button) => button.querySelector('span')?.textContent === 'LibreChat GUI smoke');
  while (Date.now() < libreChatJsonDeadline
      && (document.querySelector('#project-status').textContent !== importCompletedStatus
        || !libreChatJsonSessionButton())) {
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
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
  const originalDeadline = Date.now() + 8000;
  while (Date.now() < originalDeadline
      && (findOriginalButton()?.getAttribute('aria-pressed') !== 'true'
        || !document.querySelector('#conversation-entries button[data-compare-models-entry-index]'))) {
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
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

export async function inspectChatGptZipImport(projectName, restoreSessionId, importCompletedStatus, importCancelledStatus) {
  if (typeof importCompletedStatus !== 'string' || !importCompletedStatus) throw new Error('Import status translation is missing.');
  if (typeof importCancelledStatus !== 'string' || !importCancelledStatus) throw new Error('Import cancellation translation is missing.');
  const branchRow = [...document.querySelectorAll('#project-list > li[data-project-name]')]
    .find((row) => row.dataset.projectName === projectName);
  if (!branchRow) throw new Error('ZIP import project row is missing.');
  const zipImportButton = branchRow?.querySelector('[data-import-conversation]');
  const conversationSessionTitles = () => [...(branchRow?.querySelectorAll('[data-session-select]') ?? [])]
    .map((button) => button.querySelector('span')?.textContent ?? button.textContent).filter((title) => title !== 'プロンプトを取り込む').sort();
  const chatGptZipSessionsBeforeCancel = conversationSessionTitles();
  zipImportButton?.click();
  const zipChoiceDeadline = Date.now() + 8000;
  while (Date.now() < zipChoiceDeadline
      && !document.querySelector('#conversation-import-choice-dialog').open) {
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  const chatGptZipCancelShown = document.querySelector('#conversation-import-choice-dialog').open
    && document.querySelectorAll('#conversation-import-choice-options input[data-conversation-import-choice]').length === 2
    && [...document.querySelectorAll('#conversation-import-choice-options label')].some((label) => label.textContent.includes('Other ZIP smoke'))
    && [...document.querySelectorAll('#conversation-import-choice-options label')].some((label) => label.textContent.includes('ZIP imported smoke'));
  document.querySelector('#conversation-import-choice-cancel')?.click();
  const zipCancelDeadline = Date.now() + 8000;
  while (Date.now() < zipCancelDeadline
      && (document.querySelector('#conversation-import-choice-dialog').open
        || document.querySelector('#project-status').textContent !== importCancelledStatus)) {
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  const chatGptZipCancelPreservedSessions = document.querySelector('#project-status').textContent === importCancelledStatus
    && JSON.stringify(conversationSessionTitles()) === JSON.stringify(chatGptZipSessionsBeforeCancel)
    && !conversationSessionTitles().includes('ZIP imported smoke') && !conversationSessionTitles().includes('Other ZIP smoke');
  zipImportButton?.click();
  const zipChoiceSelectionDeadline = Date.now() + 8000;
  while (Date.now() < zipChoiceSelectionDeadline && !document.querySelector('#conversation-import-choice-dialog').open) {
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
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
  const zipImportDeadline = Date.now() + 8000;
  const zipImportedSessionButton = () => [...(branchRow?.querySelectorAll('[data-session-select]') ?? [])]
    .find((button) => button.querySelector('span')?.textContent === 'ZIP imported smoke');
  while (Date.now() < zipImportDeadline
      && (document.querySelector('#project-status').textContent !== importCompletedStatus || !zipImportedSessionButton())) {
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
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
    const importSelectionDeadline = Date.now() + 8000;
    while (Date.now() < importSelectionDeadline
        && ![...document.querySelectorAll('#project-list [data-session-select]')]
          .some((button) => button.dataset.sessionId === chatGptZipImportedSessionId && button.getAttribute('aria-pressed') === 'true')) {
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
    const findOriginal = () => [...document.querySelectorAll('#project-list [data-session-select]')]
      .find((button) => button.dataset.sessionId === restoreSessionId);
    const original = findOriginal();
    if (original?.getAttribute('aria-pressed') !== 'true') original?.click();
    const deadline = Date.now() + 8000;
    while (Date.now() < deadline && (findOriginal()?.getAttribute('aria-pressed') !== 'true'
        || !document.querySelector('#conversation-entries button[data-compare-models-entry-index]'))) {
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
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
