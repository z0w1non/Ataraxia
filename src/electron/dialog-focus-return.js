const documentDialogCloseRevisions = new WeakMap();
const dialogFocusRetryDelays = [50, 100, 200, 350, 500, 750];
export const DIALOG_FOCUS_RELEASE_DELAY_MS = dialogFocusRetryDelays.at(-1) + 250;

export function connectDialogFocusReturn(dialog, resolveTarget) {
  if (typeof dialog?.addEventListener !== 'function' || typeof resolveTarget !== 'function') {
    throw new TypeError('Dialog focus return requires a dialog and a focus target resolver.');
  }
  const ownerDocument = dialog.ownerDocument;
  const revisionOwner = ownerDocument && (typeof ownerDocument === 'object' || typeof ownerDocument === 'function')
    ? ownerDocument : dialog;
  let userInputRevision = 0;
  let disposed = false;
  const pendingFocusTimers = new Set();
  const cancelFocusRetries = () => {
    for (const timer of pendingFocusTimers) clearTimeout(timer);
    pendingFocusTimers.clear();
  };
  const report = (state, target) => {
    const active = ownerDocument?.activeElement;
    const targetRect = target?.getBoundingClientRect?.();
    const safeDataAttributeNames = (element) => [...(element?.attributes ?? [])]
      .map((attribute) => attribute.name).filter((name) => name.startsWith('data-')).sort();
    const safeClassNames = (element) => [...(element?.classList ?? [])].filter((name) => /^[a-z0-9_-]{1,48}$/iu.test(name)).sort();
    ownerDocument?.defaultView?.__ataraxiaGuiSmokeRecordDialogFocus?.({
      dialogId: dialog.id || null, targetId: target?.id || null,
      activeId: active?.id || null, activeTag: active?.tagName?.toLowerCase() || null, state,
      targetDataAttributes: safeDataAttributeNames(target), activeDataAttributes: safeDataAttributeNames(active),
      targetClassNames: safeClassNames(target), activeClassNames: safeClassNames(active),
      modalDialogIds: [...(ownerDocument?.querySelectorAll?.('dialog[open]') ?? [])].filter((item) => item.matches(':modal'))
        .map((item) => item.id || null),
      targetInert: Boolean(target?.closest?.('[inert]')),
      targetBounds: targetRect ? [targetRect.left, targetRect.top, targetRect.width, targetRect.height] : null,
      documentHasFocus: ownerDocument?.hasFocus?.() ?? null,
    });
  };
  const recordUserInput = (event) => {
    if (dialog.contains?.(event?.target)) return;
    userInputRevision += 1;
  };
  ownerDocument?.addEventListener?.('keydown', recordUserInput, true);
  ownerDocument?.addEventListener?.('pointerdown', recordUserInput, true);
  ownerDocument?.addEventListener?.('mousedown', recordUserInput, true);
  const onClose = () => {
    if (disposed || dialog.open) return;
    cancelFocusRetries();
    const inputRevisionAtClose = userInputRevision;
    const closeRevision = (documentDialogCloseRevisions.get(revisionOwner) ?? 0) + 1;
    documentDialogCloseRevisions.set(revisionOwner, closeRevision);
    const restoreFocus = () => {
      if (dialog.open) { report('suppressed-active-dialog'); return; }
      if (userInputRevision !== inputRevisionAtClose) { report('suppressed-user-input'); return; }
      if (documentDialogCloseRevisions.get(revisionOwner) !== closeRevision) { report('superseded-dialog-close'); return; }
      const anotherModalIsOpen = [...(ownerDocument?.querySelectorAll?.('dialog[open]') ?? [])]
        .some((openDialog) => openDialog !== dialog && openDialog.matches?.(':modal'));
      if (anotherModalIsOpen) { report('suppressed-active-dialog'); return; }
      const target = resolveTarget();
      const activeNow = ownerDocument?.activeElement;
      if (!target || target.isConnected === false || target.disabled || target.hidden || typeof target.focus !== 'function') {
        report('target-unavailable', target);
        return;
      }
      if (activeNow !== target) target.focus();
      report(ownerDocument?.activeElement === target ? 'focused' : 'focus-not-active', target);
    };
    for (const delay of dialogFocusRetryDelays) {
      const timer = setTimeout(() => { pendingFocusTimers.delete(timer); if (!disposed) restoreFocus(); }, delay);
      pendingFocusTimers.add(timer);
    }
  };
  dialog.addEventListener('close', onClose);
  return Object.freeze({ dispose: () => {
    disposed = true;
    cancelFocusRetries();
    dialog.removeEventListener?.('close', onClose);
    ownerDocument?.removeEventListener?.('keydown', recordUserInput, true);
    ownerDocument?.removeEventListener?.('pointerdown', recordUserInput, true);
    ownerDocument?.removeEventListener?.('mousedown', recordUserInput, true);
  } });
}
