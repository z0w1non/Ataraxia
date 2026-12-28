export async function inspectTemporaryChat(projectName, sessionId) {
  const find = selector => document.querySelector(selector);
  const wait = async predicate => {
    const deadline = Date.now() + 20000;
    while (Date.now() < deadline) { if (predicate()) return true; await new Promise(resolve => setTimeout(resolve, 25)); }
    return false;
  };
  const before = await window.ataraxia.conversation.get(projectName, sessionId);
  const boundary = await window.ataraxiaGuiSmoke.getTemporaryChatBoundary(sessionId);
  const input = find('#conversation-request'), originalDraft = input.value;
  const setValue = (selector, value) => {
    if (window.__ataraxiaGuiSmokeSetValue) return window.__ataraxiaGuiSmokeSetValue(selector, value);
    const control = find(selector);
    if (!control || control.disabled) throw new Error('Temporary session input is unavailable.');
    control.value = value; control.dispatchEvent(new Event('input', { bubbles: true }));
  };
  const controls = find('#temporary-session-controls'), entries = find('#conversation-entries');
  find('#temporary-chat-open').click();
  if (!await wait(() => !controls.hidden)) return { passed: false };
  const startsEmpty = entries.children.length === 0;
  const details = find('#temporary-session-details'), discard = find('#temporary-session-close');
  if (!details.hidden || details.open || getComputedStyle(details).display !== 'none'
      || !getComputedStyle(discard, '::before').maskImage.includes('trash.svg')) {
    throw new Error('Empty temporary sessions must hide workflow details and show the discard icon.');
  }
  setValue('#conversation-request', 'Temporary session smoke request');
  find('#conversation-submit').click();
  const answered = await wait(() => entries.textContent.includes('合成GUIスモークの最終回答') && !input.disabled);
  find('#temporary-session-regenerate').click();
  const regenerated = await wait(() => !input.disabled && !find('#temporary-session-regenerate').disabled);
  find('#temporary-session-close').click();
  await wait(() => controls.hidden);
  const draftRestored = input.value === originalDraft;
  const sideButton = [...document.querySelectorAll('[data-session-side-chat]')]
    .find(button => button.dataset.sessionSideChat === sessionId);
  const row = sideButton?.closest('li'), trigger = row?.querySelector('[data-session-actions-trigger]');
  if (!trigger || !sideButton) return { passed: false };
  if (!row.querySelector('[data-session-actions]')?.matches(':popover-open')) trigger.click();
  const parents = [];
  for (let parent = sideButton.closest('[data-session-submenu]'); parent; parent = parent.parentElement.closest('[data-session-submenu]')) parents.unshift(parent);
  for (const parent of parents) if (!parent.matches(':popover-open')) parent.previousElementSibling.click();
  sideButton.click();
  if (!await wait(() => !controls.hidden)) return { passed: false };
  const seeded = entries.textContent.includes('Synthetic GUI conversation request')
    && entries.textContent.includes('合成GUIスモークの最終回答');
  setValue('#conversation-request', 'Branched session follow-up');
  find('#conversation-submit').click();
  const branchAnswered = await wait(() => entries.textContent.includes('Branched session follow-up') && !input.disabled);
  find('#temporary-session-close').click(); await wait(() => controls.hidden);
  const after = await window.ataraxia.conversation.get(projectName, sessionId);
  const afterBoundary = await window.ataraxiaGuiSmoke.getTemporaryChatBoundary(sessionId);
  const changedFiles = Object.keys(boundary.hashes).filter(name => boundary.hashes[name] !== afterBoundary.hashes[name]);
  const entriesPreserved = JSON.stringify(before.entries) === JSON.stringify(after.entries);
  const changedMetadata = Object.keys(boundary.metadataFields ?? {}).filter(key => boundary.metadataFields[key] !== afterBoundary.metadataFields?.[key]);
  const preserved = entriesPreserved && changedFiles.length === 0;
  if (!preserved) console.log('Temporary session boundary: ' + JSON.stringify({ changedFiles, entriesPreserved }));
  const passed = startsEmpty && answered && regenerated && draftRestored && seeded && branchAnswered && preserved;
  return { passed, changedFiles, changedMetadata, entriesPreserved, temporaryChatVisible: startsEmpty && answered, sideChatVisible: seeded && branchAnswered,
    temporaryChatPreservedConversation: preserved, temporaryChatPreservedSessionState: preserved,
    temporaryChatDidNotStartWorkflow: boundary.workflowExecutions === afterBoundary.workflowExecutions,
    temporaryChatContextReachedLocalModel: seeded && branchAnswered };
}
