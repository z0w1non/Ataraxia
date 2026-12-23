export async function inspectMessageTranslation(projectName, sessionId, requestText, answerText, messages) {
  if (!messages?.translationStatus) throw new Error('Translation status expectation is missing.');
  const entries = [...document.querySelectorAll('#conversation-entries li[data-entry-kind]')];
  const requestEntry = entries.find((entry) => entry.dataset.entryKind === 'user_query' && entry.textContent.includes(requestText));
  const reportEntry = entries.find((entry) => entry.dataset.entryKind === 'assistant_report' && entry.textContent.includes(answerText));
  if (!requestEntry || !reportEntry) throw new Error('Conversation translation entries are missing.');
  const setValue = (selector, value) => {
    const input = document.querySelector(selector);
    if (!input || input.disabled || input.readOnly) throw new Error('GUI smoke input is unavailable: ' + selector);
    input.value = value;
    input.dispatchEvent(new Event('input', { bubbles: true }));
  };
          const translationDialog = document.querySelector('#message-translation-dialog');
          const translateVisibleEntry = async (entry, language) => {
            entry.querySelector('button[data-translate-entry-index]')?.click();
            const openDeadline = Date.now() + 3000;
            while (Date.now() < openDeadline && !translationDialog.open) await new Promise((resolve) => setTimeout(resolve, 20));
            const entriesBeforeTranslation = await window.ataraxia.conversation.get(
              projectName, sessionId,
            );
            const entryIndex = Number(entry.dataset.entryIndex);
            const sourceShown = translationDialog.open
              && document.querySelector('#message-translation-source').textContent === entriesBeforeTranslation.entries[entryIndex]?.body
              && document.activeElement === document.querySelector('#message-translation-cancel');
            const expectedSourceText = entriesBeforeTranslation.entries[entryIndex]?.body ?? '';
            const shownSourceText = document.querySelector('#message-translation-source').textContent;
            const languageInput = document.querySelector('#message-translation-language');
            languageInput.focus();
            setValue('#message-translation-language', 'Unsupported language');
            const invalidRejected = !languageInput.checkValidity();
            setValue('#message-translation-language', '');
            const option = [...document.querySelectorAll('#message-translation-languages [data-language-value]')]
              .find((item) => item.dataset.languageValue === language);
            if (!option) throw new Error('Translation language is unavailable.');
            option.click();
            if (!invalidRejected || !languageInput.checkValidity()) throw new Error('Language selection validation failed.');
            document.querySelector('#message-translation-submit').click();
            const resultDeadline = Date.now() + 5000;
            while (Date.now() < resultDeadline && document.querySelector('#message-translation-result').hidden) {
              await new Promise((resolve) => setTimeout(resolve, 20));
            }
            const resultShown = !document.querySelector('#message-translation-result').hidden
              && document.querySelector('#message-translation-text').textContent === 'Synthetic translated answer'
              && document.querySelector('#message-translation-status').textContent === messages.translationStatus;
            document.querySelector('#message-translation-cancel').click();
            const closeDeadline = Date.now() + 3000;
            while (Date.now() < closeDeadline && translationDialog.open) await new Promise((resolve) => setTimeout(resolve, 20));
            const entriesAfterTranslation = await window.ataraxia.conversation.get(
              projectName, sessionId,
            );
            return { sourceShown, sourceTextsMatch: shownSourceText === expectedSourceText,
              shownSourceText: shownSourceText.slice(0, 120), expectedSourceText: expectedSourceText.slice(0, 120),
              resultShown, closed: !translationDialog.open,
              unchanged: JSON.stringify(entriesAfterTranslation.entries) === JSON.stringify(entriesBeforeTranslation.entries) };
          };
          const requestTranslation = await translateVisibleEntry(requestEntry, 'Japanese');
          const reportTranslation = await translateVisibleEntry(reportEntry, 'English');
          const conversationTranslationVisible = requestTranslation.sourceShown && requestTranslation.resultShown
            && requestTranslation.closed && requestTranslation.unchanged && reportTranslation.sourceShown
            && reportTranslation.resultShown && reportTranslation.closed && reportTranslation.unchanged;
          console.log('GUI smoke Conversation translation diagnostics: ' + JSON.stringify({ requestTranslation, reportTranslation }));
  return { conversationTranslationVisible, requestTranslation, reportTranslation, passed: Boolean(conversationTranslationVisible) };
}
