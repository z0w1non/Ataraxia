export async function inspectConversationContextVisibility(projectName, sessionId, requestText, answerText) {
  const entries = [...document.querySelectorAll('#conversation-entries li[data-entry-kind]')];
  const requestEntry = entries.find((entry) => entry.dataset.entryKind === 'user_query' && entry.textContent.includes(requestText));
  const reportEntry = entries.find((entry) => entry.dataset.entryKind === 'assistant_report' && entry.textContent.includes(answerText));
  if (!requestEntry || !reportEntry) throw new Error('Conversation context entries are missing.');
  const steps = [];
          const setConversationContextVisibility = async (item, included) => {
            const index = item?.dataset.entryIndex;
            const before = await window.ataraxia.conversation.get(projectName, sessionId);
            const originalCount = before.entries.length;
            const currentItem = document.querySelector('#conversation-entries li[data-entry-index="' + index + '"]');
            if (!included && currentItem) {
              if (currentItem.dataset.entryKind === 'assistant_report') {
                currentItem.focus();
                currentItem.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, cancelable: true,
                  key: 'F10', shiftKey: true }));
              } else {
                currentItem.focus();
                currentItem.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 2, pointerType: 'mouse' }));
                currentItem.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true,
                  clientX: 16, clientY: 16 }));
              }
            }
            const currentButton = !included
              ? currentItem?.querySelector('[role="menu"] button[data-set-context-visibility-index]')
              : currentItem?.querySelector('button[data-set-context-visibility-index]');
            if (!currentButton || currentButton.getAttribute('aria-pressed') === String(included)) {
              steps.push({ index, included, buttonFound: Boolean(currentButton), pressed: currentButton?.getAttribute('aria-pressed') });
              return false;
            }
            currentButton.click();
            const until = Date.now() + 5000;
            let updatedButton;
            while (Date.now() < until) {
              updatedButton = document.querySelector('#conversation-entries li[data-entry-index="' + index + '"] button[data-set-context-visibility-index]:not([role="menuitem"])');
              if (updatedButton?.getAttribute('aria-pressed') === String(included)
                  && document.activeElement === updatedButton) break;
              await new Promise((resolve) => setTimeout(resolve, 20));
            }
            const stored = await window.ataraxia.conversation.get(projectName, sessionId);
            steps.push({ index, included, pressed: updatedButton?.getAttribute('aria-pressed'),
              stored: stored.entries[Number(index)]?.included_in_context, originalCount, storedCount: stored.entries.length,
              focusRestored: document.activeElement === updatedButton, activeTag: document.activeElement?.tagName,
              activeIndex: document.activeElement?.dataset.setContextVisibilityIndex,
              activeId: document.activeElement?.id, activeLabel: document.activeElement?.getAttribute('aria-label'),
              activeData: Object.keys(document.activeElement?.dataset ?? {}),
              activeRole: document.activeElement?.getAttribute('role'), disabled: updatedButton?.disabled,
              rectCount: updatedButton?.getClientRects().length });
            return updatedButton?.getAttribute('aria-pressed') === String(included)
              && stored.entries.length === originalCount && stored.entries[Number(index)]?.included_in_context === included
              && document.activeElement === updatedButton;
          };
          const requestContextExcluded = await setConversationContextVisibility(requestEntry, false);
          const requestContextRestored = await setConversationContextVisibility(
            document.querySelector('#conversation-entries li[data-entry-index="' + requestEntry?.dataset.entryIndex + '"]'), true);
          const reportContextExcluded = await setConversationContextVisibility(reportEntry, false);
          const reportContextRestored = await setConversationContextVisibility(
            document.querySelector('#conversation-entries li[data-entry-index="' + reportEntry?.dataset.entryIndex + '"]'), true);
          console.info('GUI smoke conversation context visibility: ' + JSON.stringify({ requestContextExcluded,
            requestContextRestored, reportContextExcluded, reportContextRestored }));
  return { requestContextExcluded, requestContextRestored, reportContextExcluded, reportContextRestored, steps,
    passed: Boolean(requestContextExcluded && requestContextRestored && reportContextExcluded && reportContextRestored) };
}
