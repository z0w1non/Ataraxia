import { createConversationQuoteInsertion } from '../domain/conversation-quote.js';
import { waitForGuiDomState, waitForGuiSmokeState } from './gui-smoke-state-wait.js';

export async function prepareConversationQuote(requestText, waitForDom) {
  const source = [...document.querySelectorAll('#conversation-entries [data-quote-source-id]')]
    .find(item => item.textContent.includes(requestText));
  const walker = source && document.createTreeWalker(source, NodeFilter.SHOW_TEXT);
  let textNode;
  while (walker?.nextNode()) {
    if (walker.currentNode.textContent.includes(requestText)) { textNode = walker.currentNode; break; }
  }
  if (!source || !textNode) return { targetFound: false };
  const composer = document.querySelector('#conversation-request');
  const originalComposerDraft = composer.value, draftBefore = 'Existing synthetic quote draft';
  composer.value = draftBefore;
  composer.dispatchEvent(new Event('input', { bubbles: true }));
  composer.focus({ preventScroll: true });
  composer.setSelectionRange(draftBefore.length, draftBefore.length);
  composer.dispatchEvent(new Event('select', { bubbles: true }));
  source.scrollIntoView({ block: 'center', behavior: 'instant' });
  const composerSelectionStart = composer.selectionStart, composerSelectionEnd = composer.selectionEnd;
  const range = document.createRange(), start = textNode.textContent.indexOf(requestText);
  range.setStart(textNode, start);
  range.setEnd(textNode, start + requestText.length);
  const selection = window.getSelection();
  selection.removeAllRanges();
  selection.addRange(range);
  const selectionRect = range.getBoundingClientRect();
  source.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true,
    clientX: Math.round(selectionRect.left), clientY: Math.round(selectionRect.bottom) }));
  await waitForDom(() => document.querySelector('[data-menu-operation="quote"]'), { timeoutMs: 1000 });
  const action = document.querySelector('[data-menu-operation="quote"]');
  action?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
  await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  globalThis.__ataraxiaSmokeQuoteAction = action;
  if (action) {
    action.__ataraxiaSmokeClicked = false;
    action.addEventListener('click', () => { action.__ataraxiaSmokeClicked = true; }, { once: true });
  }
  const rect = action?.getBoundingClientRect();
  const center = rect ? { x: Math.round(rect.left + rect.width / 2), y: Math.round(rect.top + rect.height / 2) } : null;
  const hit = center ? document.elementFromPoint(center.x, center.y) : null;
  return { targetFound: true, originalComposerDraft, draftBefore, composerSelectionStart, composerSelectionEnd,
    actionAvailable: Boolean(action && !action.disabled), targetHit: Boolean(action && (action === hit || action.contains(hit))), rect: center,
    hitTag: hit?.tagName?.toLowerCase() ?? null };
}

export function clickConversationQuote() {
  const action = document.querySelector('[data-menu-operation="quote"]');
  if (!action || action.disabled) return false;
  action.click();
  return true;
}

export async function wasConversationQuoteClicked(requestText, waitForState) {
  const action = globalThis.__ataraxiaSmokeQuoteAction ?? document.querySelector('[data-menu-operation="quote"]');
  if (!action) return false;
  const result = await waitForState(() => action.__ataraxiaSmokeClicked === true, Boolean, {
    timeoutMs: 1500, intervalMs: null,
    subscribe(notify) {
      action.addEventListener('click', notify);
      return () => action.removeEventListener('click', notify);
    },
  });
  return result.matched;
}

export async function finishConversationQuote(projectName, sessionId, target, expected, before, clicked, requestText, quoteErrorMessage) {
  const composer = document.querySelector('#conversation-request');
  const quoteTextMatchesExpectedResult = composer.value === expected.text;
  const caretMatchesExpectedResult = composer.selectionStart === expected.caret_index
    && composer.selectionEnd === expected.caret_index;
  const action = document.querySelector('[data-menu-operation="quote"]');
  const after = await window.ataraxia.conversation.get(projectName, sessionId);
  const conversationUnchanged = JSON.stringify(after) === JSON.stringify(before);
  const draftAfter = composer.value;
  const statusMessage = document.querySelector('#project-status').textContent;
  const mismatch = quoteTextMatchesExpectedResult ? undefined : { actual: draftAfter, expected: expected.text,
    actualCaret: composer.selectionStart, expectedCaret: expected.caret_index };
  composer.value = target.originalComposerDraft;
  composer.dispatchEvent(new Event('input', { bubbles: true }));
  composer.focus();
  return { quoteClickDispatched: clicked === true, quoteTextMatchesExpectedResult, caretMatchesExpectedResult,
    conversationUnchanged, draftRestored: composer.value === target.originalComposerDraft,
    quoteContentVisible: draftAfter.includes('> ' + requestText), quoteErrorNotShown: statusMessage !== quoteErrorMessage,
    quoteActionDismissed: !action, selectionMovedToComposer: document.activeElement === composer,
    ...(mismatch ? { mismatch } : {}) };
}

export async function runConversationQuoteSmoke(webContents, projectName, sessionId, sendPointer, quoteErrorMessage) {
  const requestText = 'Synthetic GUI conversation request';
  const execute = (fn, ...args) => webContents.executeJavaScript(
    `(${fn.toString()})(${args.map((arg) => typeof arg === 'function' ? '(' + arg.toString() + ')' : JSON.stringify(arg)).join(',')})`, true);
  const target = await execute(prepareConversationQuote, requestText, waitForGuiDomState);
  console.log('GUI smoke Conversation quote target: ' + JSON.stringify(target));
  if (!target?.targetFound || !target.actionAvailable || !target.rect) {
    throw new Error('Conversation quote target or action is unavailable: ' + JSON.stringify(target));
  }
  const before = await webContents.executeJavaScript(
    `window.ataraxia.conversation.get(${JSON.stringify(projectName)}, ${JSON.stringify(sessionId)})`, true);
  const expected = createConversationQuoteInsertion({ excerpt: requestText, draftText: target.draftBefore,
    selectionStart: target.composerSelectionStart, selectionLength: target.composerSelectionEnd - target.composerSelectionStart });
  if (sendPointer) await sendPointer(target.rect);
  const clicked = sendPointer ? await execute(wasConversationQuoteClicked, requestText, waitForGuiSmokeState)
    : await execute(clickConversationQuote, requestText);
  const result = await execute(finishConversationQuote, projectName, sessionId, target, expected, before, clicked, requestText, quoteErrorMessage);
  if (sendPointer) result.targetHit = target.targetHit === true;
  return { result, passed: Object.values(result).every((value) => value === true) };
}
