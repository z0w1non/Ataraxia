export async function inspectRelatedConversationAndSummary(projectName, sessionId, inspectSummary) {
  const findSessionButton = () => [...document.querySelectorAll('#project-list [data-session-select]')]
    .find((button) => button.dataset.sessionId === sessionId);
  const setValue = (selector, value) => {
    const control = document.querySelector(selector);
    if (!control || control.disabled || control.readOnly) throw new Error('GUI smoke input is unavailable: ' + selector);
    control.value = String(value);
    control.dispatchEvent(new Event('input', { bubbles: true }));
  };
          const relatedConversationSearchBefore = await window.ataraxia.conversation.get(projectName, sessionId);
          const composerBeforeRelatedSearch = document.querySelector('#conversation-request').value;
          const relatedConversationSessionRow = findSessionButton()?.closest('li');
          const sessionActions = relatedConversationSessionRow?.querySelector('[data-session-actions]');
          if (sessionActions && !sessionActions.matches(':popover-open')) relatedConversationSessionRow.querySelector('[data-session-actions-trigger]')?.click();
          const relatedSearchButton = sessionActions?.querySelector('[data-related-conversation-search]');
          relatedSearchButton?.click();
          const relatedSearchDialog = document.querySelector('#related-conversation-search-dialog');
          const relatedSearchQuery = document.querySelector('#related-conversation-search-query');
          const relatedSearchOpen = Boolean(relatedSearchDialog?.open && document.activeElement === relatedSearchQuery);
          setValue('#related-conversation-search-query', 'Find semantically similar conversation');
          document.querySelector('#related-conversation-search-submit')?.click();
          const relatedSearchDeadline = Date.now() + 8000;
          const relatedSearchStatus = document.querySelector('#related-conversation-search-status');
          const relatedSearchSubmit = document.querySelector('#related-conversation-search-submit');
          while (Date.now() < relatedSearchDeadline && relatedSearchSubmit?.disabled) {
            await new Promise((resolve) => setTimeout(resolve, 25));
          }
          if (!relatedSearchSubmit || relatedSearchSubmit.disabled) throw new Error('Related conversation search did not finish.');
          const { targetLocale } = await window.ataraxia.ui.getLocale();
          const relatedSearchRows = [...(document.querySelector('#related-conversation-search-results')?.children ?? [])];
          const relatedSearchAfter = sessionId
            ? await window.ataraxia.conversation.get(projectName, sessionId) : null;
          const relatedConversationSearchDetails = {
            sessionActionFound: Boolean(relatedSearchButton), dialogOpened: Boolean(relatedSearchDialog?.open),
            queryFocused: document.activeElement === relatedSearchQuery,
            status: relatedSearchStatus?.textContent ?? '', resultCount: relatedSearchRows.length,
            resultBodies: relatedSearchRows.map((row) => row.querySelector('p')?.textContent ?? ''),
            beforeEntryCount: relatedConversationSearchBefore?.entries?.length ?? null,
            afterEntryCount: relatedSearchAfter?.entries?.length ?? null,
            conversationUnchanged: JSON.stringify(relatedSearchAfter) === JSON.stringify(relatedConversationSearchBefore),
            composerUnchanged: document.querySelector('#conversation-request').value === composerBeforeRelatedSearch,
          };
          const relatedConversationSearchPassed = relatedSearchOpen && relatedSearchRows.length === 2
            && relatedSearchRows[0].textContent.includes('Synthetic LibreChat question')
            && relatedSearchRows[1].textContent.includes('Synthetic LibreChat selected answer')
            && relatedSearchStatus?.textContent === targetLocale.gui_related_conversation_results.replace('{0}', '2')
            && JSON.stringify(relatedSearchAfter) === JSON.stringify(relatedConversationSearchBefore)
            && document.querySelector('#conversation-request').value === composerBeforeRelatedSearch;
          document.querySelector('#related-conversation-search-close')?.click();
          const relatedConversationSearchClosed = !relatedSearchDialog?.open;
          if (sessionActions && !sessionActions.matches(':popover-open')) {
            relatedConversationSessionRow?.querySelector('[data-session-actions-trigger]')?.click();
          }
          relatedSearchButton?.click();
          const relatedSearchCancellationDialogOpened = Boolean(relatedSearchDialog?.open);
          setValue('#related-conversation-search-query', 'cancel related conversation smoke');
          document.querySelector('#related-conversation-search-submit')?.click();
          const relatedSearchCancellationDeadline = Date.now() + 5000;
          while (Date.now() < relatedSearchCancellationDeadline && relatedSearchDialog?.open) {
            await new Promise((resolve) => setTimeout(resolve, 25));
          }
          const relatedConversationSearchCancellationPassed = relatedSearchCancellationDialogOpened
            && !relatedSearchDialog?.open && !document.querySelector('#related-conversation-search-submit')?.disabled;
          if (!relatedConversationSearchCancellationPassed) {
            throw new Error('Related conversation search cancellation did not close the reopened dialog.');
          }
  const summaryResult = await inspectSummary(projectName, sessionId);
  const sessionSummaryPassed = summaryResult.focusReturned && summaryResult.cancelPreserved && summaryResult.generatedUnsaved
    && summaryResult.saved && summaryResult.restored;
  return {
    relatedConversationSearchPassed, relatedConversationSearchClosed,
    relatedConversationSearchCancellationPassed, relatedConversationSearchDetails, sessionSummaryPassed,
    sessionSummaryDetails: summaryResult.details,
    passed: Boolean(relatedConversationSearchPassed && relatedConversationSearchClosed
      && relatedConversationSearchCancellationPassed && sessionSummaryPassed),
  };
}
