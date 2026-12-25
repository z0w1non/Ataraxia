export async function inspectTemporaryChat(projectName, sessionId, messages) {
  if (!messages?.sideChat) throw new Error('Side chat title expectation is missing.');
  const selectedConversationBeforeTemporaryChat = await window.ataraxia.conversation.get(projectName, sessionId);
  const setValue = (selector, value) => {
    const input = document.querySelector(selector);
    if (!input || input.disabled || input.readOnly) throw new Error('GUI smoke input is unavailable: ' + selector);
    input.value = value;
    input.dispatchEvent(new Event('input', { bubbles: true }));
  };
          const temporaryBoundaryBefore = await window.ataraxiaGuiSmoke.getTemporaryChatBoundary(sessionId);
          const temporaryDialog = document.querySelector('#temporary-chat-dialog');
          document.querySelector('#temporary-chat-open').click();
          const temporaryOpenDeadline = Date.now() + 3000;
          while (Date.now() < temporaryOpenDeadline && !temporaryDialog.open) await new Promise((resolve) => setTimeout(resolve, 20));
          const temporaryStartsEmpty = temporaryDialog.open && document.querySelector('#temporary-chat-messages').children.length === 0;
          setValue('#temporary-chat-request', 'Temporary chat smoke request');
          document.querySelector('#temporary-chat-send').click();
          const temporaryReplyDeadline = Date.now() + 5000;
          while (Date.now() < temporaryReplyDeadline && document.querySelector('#temporary-chat-messages').children.length < 2) {
            await new Promise((resolve) => setTimeout(resolve, 20));
          }
          const temporaryReplyShown = document.querySelector('#temporary-chat-messages').textContent.includes('Synthetic temporary chat reply 1');
          document.querySelector('#temporary-chat-close').click();
          const temporaryCloseDeadline = Date.now() + 3000;
          while (Date.now() < temporaryCloseDeadline && temporaryDialog.open) await new Promise((resolve) => setTimeout(resolve, 20));
          const temporaryBoundaryAfter = await window.ataraxiaGuiSmoke.getTemporaryChatBoundary(sessionId);
          const sideButton = [...document.querySelectorAll('[data-session-side-chat]')]
            .find((button) => button.dataset.sessionSideChat === sessionId);
          const sideRow = sideButton?.closest('li');
          const sideTrigger = sideRow?.querySelector('[data-session-actions-trigger]');
          if (!sideTrigger || !sideButton) throw new Error('Side chat session menu is unavailable.');
          if (!sideRow.querySelector('[data-session-actions]')?.matches(':popover-open')) sideTrigger.click();
          const sideParents = [];
          for (let parent = sideButton.closest('[data-session-submenu]'); parent;
            parent = parent.parentElement.closest('[data-session-submenu]')) sideParents.unshift(parent);
          for (const parent of sideParents) if (!parent.matches(':popover-open')) parent.previousElementSibling.click();
          const sideButtonEnabled = !sideButton.disabled && sideButton.getClientRects().length > 0;
          sideButton.click();
          const sideOpenDeadline = Date.now() + 3000;
          while (Date.now() < sideOpenDeadline && !temporaryDialog.open) await new Promise((resolve) => setTimeout(resolve, 20));
          const sideChatSeeded = temporaryDialog.open
            && document.querySelector('#temporary-chat-title').textContent === messages.sideChat
            && document.querySelector('#temporary-chat-messages').textContent.includes('Synthetic GUI conversation request')
            && document.querySelector('#temporary-chat-messages').textContent.includes('合成GUIスモークの最終回答');
          setValue('#temporary-chat-request', 'Side chat follow-up');
          document.querySelector('#temporary-chat-send').click();
          const sideReplyDeadline = Date.now() + 5000;
          while (Date.now() < sideReplyDeadline && !document.querySelector('#temporary-chat-messages').textContent.includes('Synthetic temporary chat reply 2')) {
            await new Promise((resolve) => setTimeout(resolve, 20));
          }
          const sideChatReplyShown = document.querySelector('#temporary-chat-messages').textContent.includes('Synthetic temporary chat reply 2');
          document.querySelector('#temporary-chat-close').click();
          const sideCloseDeadline = Date.now() + 3000;
          while (Date.now() < sideCloseDeadline && temporaryDialog.open) await new Promise((resolve) => setTimeout(resolve, 20));
          const sideBoundaryAfter = await window.ataraxiaGuiSmoke.getTemporaryChatBoundary(sessionId);
          const temporaryChatPreservedSessionState = JSON.stringify(temporaryBoundaryBefore.hashes)
            === JSON.stringify(temporaryBoundaryAfter.hashes)
            && JSON.stringify(temporaryBoundaryBefore.hashes) === JSON.stringify(sideBoundaryAfter.hashes);
          const temporaryChatDidNotStartWorkflow = temporaryBoundaryBefore.workflowExecutions === temporaryBoundaryAfter.workflowExecutions
            && temporaryBoundaryBefore.workflowExecutions === sideBoundaryAfter.workflowExecutions;
          const selectedConversationAfterTemporaryChat = await window.ataraxia.conversation.get(
            projectName, sessionId,
          );
          const temporaryChatPreservedConversation = JSON.stringify(selectedConversationAfterTemporaryChat.entries)
            === JSON.stringify(selectedConversationBeforeTemporaryChat.entries);
  const temporaryChatVisible = temporaryStartsEmpty && temporaryReplyShown && !temporaryDialog.open;
  const sideChatVisible = sideButtonEnabled && sideChatSeeded && sideChatReplyShown && !temporaryDialog.open;
  return { temporaryChatVisible, sideChatVisible, temporaryChatPreservedConversation, temporaryChatPreservedSessionState,
    temporaryChatDidNotStartWorkflow, temporaryChatContextReachedLocalModel: sideChatReplyShown,
    passed: Boolean(temporaryChatVisible && sideChatVisible && temporaryChatPreservedConversation
      && temporaryChatPreservedSessionState && temporaryChatDidNotStartWorkflow) };
}
