export function initializeOperationToast(element, window, { durationMs = 3000, setTimer = window.setTimeout,
  clearTimer = window.clearTimeout, document = element?.ownerDocument, container, copyButton,
  writeClipboard, onCopyError = () => {} } = {}) {
  if (!element || typeof element.textContent !== 'string' || !Number.isFinite(durationMs) || durationMs <= 0
      || typeof setTimer !== 'function' || typeof clearTimer !== 'function'
      || typeof window?.MutationObserver !== 'function' || !document?.body) {
    throw new TypeError('Operation toast dependencies are invalid.');
  }
  if (copyButton && (!container || typeof writeClipboard !== 'function')) throw new TypeError('Toast copy dependencies are invalid.');
  let timer;
  let displayedMessage = '';
  let hovered = false;
  let focused = false;
  const previousSourceText = new WeakMap();
  const sourceTimers = new WeakMap();
  const showToast = (message) => {
    displayedMessage = message;
    element.textContent = message;
    element.hidden = false;
    if (container) container.hidden = false;
    if (timer !== undefined) clearTimer(timer);
    timer = hovered || focused ? undefined : setTimer(dismiss, durationMs);
  };
  const dismiss = () => {
    if (timer !== undefined) clearTimer(timer);
    timer = undefined;
    displayedMessage = '';
    hovered = false;
    focused = false;
    element.textContent = '';
    element.hidden = true;
    if (container) container.hidden = true;
  };
  const pause = () => { if (timer !== undefined) clearTimer(timer); timer = undefined; };
  const resume = () => { if (displayedMessage && !hovered && !focused) { pause(); timer = setTimer(dismiss, durationMs); } };
  const enter = () => { hovered = true; pause(); };
  const leave = () => { hovered = false; resume(); };
  const focusIn = () => { focused = true; pause(); };
  const focusOut = (event) => { focused = Boolean(container?.contains(event.relatedTarget)); resume(); };
  const copy = async () => {
    const message = displayedMessage;
    if (!message) return;
    try {
      await writeClipboard(message);
      if (displayedMessage === message) dismiss();
    } catch { onCopyError(); }
  };
  if (copyButton) {
    container.addEventListener('pointerenter', enter);
    container.addEventListener('pointerleave', leave);
    container.addEventListener('focusin', focusIn);
    container.addEventListener('focusout', focusOut);
    copyButton.addEventListener('click', copy);
  }
  const observer = new window.MutationObserver((records) => {
    const changedStatuses = new Set();
    for (const record of records) {
      if ((record.target === element || element.contains(record.target)) && element.textContent.trim() !== displayedMessage) {
        const message = element.textContent.trim();
        if (message) showToast(message);
        else dismiss();
      }
    }
    const collect = (node) => {
      const target = node?.nodeType === 1 ? node : node?.parentElement;
      if (!target) return;
      const ancestor = target.closest?.('[role="status"]');
      if (ancestor) changedStatuses.add(ancestor);
      if (target.matches?.('[role="status"]')) changedStatuses.add(target);
      for (const descendant of target.querySelectorAll?.('[role="status"]') ?? []) changedStatuses.add(descendant);
    };
    for (const record of records) {
      if (element === record.target || element.contains(record.target)) continue;
      collect(record.target);
      for (const node of record.addedNodes ?? []) collect(node);
    }
    for (const status of changedStatuses) {
      if (status === element || status.closest('dialog') || status.dataset.persistentStatus === 'true') continue;
      const message = status.textContent.trim();
      if (!message) {
        previousSourceText.delete(status);
        status.hidden = false;
        status.removeAttribute('aria-hidden');
        continue;
      }
      if (previousSourceText.get(status) === message) continue;
      previousSourceText.set(status, message);
      status.hidden = true;
      status.setAttribute('aria-hidden', 'true');
      const previousTimer = sourceTimers.get(status);
      if (previousTimer !== undefined) clearTimer(previousTimer);
      sourceTimers.set(status, setTimer(() => previousSourceText.delete(status), durationMs));
      showToast(message);
    }
  });
  for (const status of document.querySelectorAll('[role="status"]')) {
    previousSourceText.set(status, status.textContent.trim());
  }
  observer.observe(document.body, { childList: true, characterData: true, subtree: true });
  dismiss();
  return Object.freeze({ dismiss, dispose() {
    pause();
    observer.disconnect();
    if (copyButton) {
      container.removeEventListener('pointerenter', enter);
      container.removeEventListener('pointerleave', leave);
      container.removeEventListener('focusin', focusIn);
      container.removeEventListener('focusout', focusOut);
      copyButton.removeEventListener('click', copy);
    }
  } });
}
