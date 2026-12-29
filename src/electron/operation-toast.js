const persistentFeedback = new WeakMap();
const notificationFeedback = new WeakMap();

// 対応が必要な状態は、その操作箇所で次の更新まで表示する。
export function setPersistentOperationFeedback(status, message) {
  const CustomEvent = status.ownerDocument?.defaultView?.CustomEvent;
  if (CustomEvent && !status.dispatchEvent(new CustomEvent('operation-notification', {
    bubbles: true, cancelable: true, detail: String(message).trim(),
  }))) {
    notificationFeedback.set(status, String(message).trim());
    status.hidden = true;
    status.setAttribute('aria-hidden', 'true');
    status.textContent = message;
    return;
  }
  persistentFeedback.set(status, String(message).trim());
  status.hidden = false;
  status.removeAttribute?.('aria-hidden');
  status.textContent = message;
}

export function initializeOperationToast(element, window, { durationMs = 3000, setTimer = window.setTimeout,
  clearTimer = window.clearTimeout, document = element?.ownerDocument, container, copyButton,
  writeClipboard, undoButton = null, actionButton = null, onCopyError = () => {}, onUndoError = () => {} } = {}) {
  if (!element || typeof element.textContent !== 'string' || !Number.isFinite(durationMs) || durationMs <= 0
      || typeof setTimer !== 'function' || typeof clearTimer !== 'function'
      || typeof window?.MutationObserver !== 'function' || !document?.body) {
    throw new TypeError('Operation toast dependencies are invalid.');
  }
  if (copyButton && (!container || typeof writeClipboard !== 'function')) throw new TypeError('Toast copy dependencies are invalid.');
  let timer;
  let displayedMessage = '';
  let undoAction;
  let notificationAction;
  let persistent = false;
  let hovered = false;
  let focused = false;
  const originalParent = container?.parentElement;
  let modalHost;
  const previousSourceText = new WeakMap();
  const sourceTimers = new Map();
  const restoreHost = () => {
    if (!modalHost) return;
    if (container.matches?.(':popover-open')) container.hidePopover();
    container.removeAttribute('popover');
    originalParent?.append(container);
    modalHost = undefined;
  };
  const showToast = (message) => {
    undoAction = undefined;
    notificationAction = undefined;
    persistent = false;
    if (actionButton) actionButton.hidden = true;
    if (undoButton) undoButton.hidden = true;
    const dialog = document.querySelector?.('dialog:modal');
    if (container && dialog && originalParent && container.showPopover && modalHost !== dialog) {
      restoreHost();
      dialog.append(container);
      container.setAttribute('popover', 'manual');
      modalHost = dialog;
    } else if (!dialog) restoreHost();
    displayedMessage = message;
    element.textContent = message;
    element.hidden = false;
    if (container) container.hidden = false;
    if (modalHost && !container.matches(':popover-open')) container.showPopover();
    if (timer !== undefined) clearTimer(timer);
    timer = hovered || focused ? undefined : setTimer(dismiss, durationMs);
  };
  const onNotification = (event) => {
    if (typeof event.detail !== 'string' || !event.detail.trim()) return;
    event.preventDefault();
    showToast(event.detail);
  };
  document.addEventListener?.('operation-notification', onNotification);
  const dismiss = () => {
    if (timer !== undefined) clearTimer(timer);
    timer = undefined;
    displayedMessage = '';
    undoAction = undefined;
    notificationAction = undefined;
    persistent = false;
    if (actionButton) actionButton.hidden = true;
    if (undoButton) undoButton.hidden = true;
    hovered = false;
    focused = false;
    element.textContent = '';
    element.hidden = true;
    if (container) container.hidden = true;
    restoreHost();
  };
  const pause = () => { if (timer !== undefined) clearTimer(timer); timer = undefined; };
  const resume = () => { if (displayedMessage && !persistent && !hovered && !focused) { pause(); timer = setTimer(dismiss, durationMs); } };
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
  const undo = async () => {
    const action = undoAction;
    if (!action) return;
    dismiss();
    try { await action(); } catch { onUndoError(); }
  };
  undoButton?.addEventListener('click', undo);
  const runAction = async () => {
    const action = notificationAction;
    if (!action) return;
    dismiss();
    try { await action(); } catch { onUndoError(); }
  };
  actionButton?.addEventListener('click', runAction);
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
      const ancestor = target.closest?.('[role="status"], [role="alert"]');
      if (ancestor) changedStatuses.add(ancestor);
    };
    for (const record of records) {
      if (element === record.target || element.contains(record.target)) continue;
      collect(record.target);
      for (const node of record.addedNodes ?? []) {
        collect(node);
        for (const status of node.querySelectorAll?.('[role="status"], [role="alert"]') ?? []) changedStatuses.add(status);
      }
    }
    for (const status of changedStatuses) {
      if (status === element || container?.contains(status) || status.dataset.persistentStatus === 'true'
          || status.getAttribute?.('role') === 'alert') continue;
      const dialog = status.closest('dialog');
      if (dialog && !dialog.open) continue;
      const message = status.textContent.trim();
      if (message && notificationFeedback.get(status) === message) {
        status.hidden = true;
        status.setAttribute('aria-hidden', 'true');
        continue;
      }
      notificationFeedback.delete(status);
      if (message && persistentFeedback.get(status) === message) {
        previousSourceText.delete(status);
        const previousTimer = sourceTimers.get(status);
        if (previousTimer !== undefined) clearTimer(previousTimer);
        sourceTimers.delete(status);
        status.hidden = false;
        status.removeAttribute('aria-hidden');
        continue;
      }
      persistentFeedback.delete(status);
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
  for (const status of document.querySelectorAll('[role="status"], [role="alert"]')) {
    previousSourceText.set(status, status.textContent.trim());
  }
  observer.observe(document.body, { childList: true, characterData: true, subtree: true });
  const onDialogClose = (event) => { if (event.target === modalHost) dismiss(); };
  document.addEventListener?.('close', onDialogClose, true);
  dismiss();
  return Object.freeze({ dismiss, notify(message) { if (String(message).trim()) showToast(String(message).trim()); }, offerAction(message, action) {
    if (!actionButton || typeof action !== 'function' || !message) return;
    showToast(message); persistent = true; pause(); notificationAction = action; actionButton.hidden = false;
  }, offerUndo(message, action) {
    if (!undoButton || typeof action !== 'function' || !message) return;
    showToast(message); undoAction = action; undoButton.hidden = false;
  }, dispose() {
    document.removeEventListener?.('operation-notification', onNotification);
    undoButton?.removeEventListener('click', undo);
    actionButton?.removeEventListener('click', runAction);
    pause();
    restoreHost();
    for (const sourceTimer of sourceTimers.values()) clearTimer(sourceTimer);
    sourceTimers.clear();
    document.removeEventListener?.('close', onDialogClose, true);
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
