import { createConversationQuoteInsertion } from '../domain/conversation-quote.js';
import { waitForGuiDomState, waitForGuiSmokeState } from './gui-smoke-state-wait.js';

export async function prepareConversationQuote(requestText, waitForDom) {
      const source = [...document.querySelectorAll('#conversation-entries [data-quote-source-id]')]
        .find((item) => item.textContent.includes(requestText));
      const walker = source && document.createTreeWalker(source, NodeFilter.SHOW_TEXT);
      const textNodes = [];
      while (walker?.nextNode()) textNodes.push(walker.currentNode);
      const textNode = textNodes.find((node) => node.textContent.includes(requestText));
      if (!source || !textNode) {
        return { targetFound: false, sourceCount: document.querySelectorAll('#conversation-entries [data-quote-source-id]').length,
          actionCount: document.querySelectorAll('#conversation-entries button[data-quote-selection="true"]').length };
      }
      const composer = document.querySelector('#conversation-request');
      const originalComposerDraft = composer.value;
      const draftBefore = 'Existing synthetic quote draft';
      composer.value = draftBefore;
      composer.dispatchEvent(new Event('input', { bubbles: true }));
      composer.focus({ preventScroll: true });
      composer.setSelectionRange(draftBefore.length, draftBefore.length);
      composer.dispatchEvent(new Event('select', { bubbles: true }));
      source.scrollIntoView({ block: 'center', behavior: 'instant' });
      const composerSelectionStart = composer.selectionStart;
      const composerSelectionEnd = composer.selectionEnd;
      const start = textNode.textContent.indexOf(requestText);
      const range = document.createRange();
      range.setStart(textNode, start);
      range.setEnd(textNode, start + requestText.length);
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      const action = source.parentElement.querySelector('button[data-quote-selection="true"]');
      if (action) {
        action.__ataraxiaSmokeClicked = false;
        action.addEventListener('click', () => { action.__ataraxiaSmokeClicked = true; }, { once: true });
      }
      if (action?.hidden) await waitForDom(() => !action.hidden, { timeoutMs: 1000 });
      const actionRect = action?.getBoundingClientRect();
      const actionCenter = actionRect ? { x: Math.round(actionRect.left + actionRect.width / 2),
        y: Math.round(actionRect.top + actionRect.height / 2) } : null;
      const hit = actionCenter ? document.elementFromPoint(actionCenter.x, actionCenter.y) : null;
      const actionStyle = action ? getComputedStyle(action) : null;
      return { targetFound: true, originalComposerDraft, draftBefore,
        composerSelectionStart, composerSelectionEnd,
        actionAvailable: action && !action.hidden && !action.disabled,
        targetHit: Boolean(action && (action === hit || action.contains(hit))), rect: actionCenter,
        hitTag: hit?.tagName?.toLowerCase() ?? null, hitClass: typeof hit?.className === 'string' ? hit.className.slice(0, 80) : '',
        actionPointerEvents: actionStyle?.pointerEvents ?? null, actionDisplay: actionStyle?.display ?? null,
        actionRect: actionRect ? { left: actionRect.left, top: actionRect.top, width: actionRect.width, height: actionRect.height } : null,
        viewport: { width: window.innerWidth, height: window.innerHeight } };
}

export function clickConversationQuote(requestText) {
  const source = [...document.querySelectorAll('#conversation-entries [data-quote-source-id]')]
    .find((item) => item.textContent.includes(requestText));
  const action = source?.parentElement.querySelector('button[data-quote-selection="true"]');
  if (!action || action.hidden || action.disabled) return false;
  action.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true, button: 0 }));
  action.click();
  return true;
}

export async function wasConversationQuoteClicked(requestText, waitForState) {
  const source = [...document.querySelectorAll('#conversation-entries [data-quote-source-id]')]
    .find((item) => item.textContent.includes(requestText));
  const action = source?.parentElement.querySelector('button[data-quote-selection="true"]');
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
  const action = [...document.querySelectorAll('#conversation-entries button[data-quote-selection="true"]')]
    .find((item) => !item.hidden);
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
