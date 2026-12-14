export function connectDialogFocusReturn(dialog, resolveTarget) {
  if (typeof dialog?.addEventListener !== 'function' || typeof resolveTarget !== 'function') {
    throw new TypeError('Dialog focus return requires a dialog and a focus target resolver.');
  }
  const ownerDocument = dialog.ownerDocument;
  let userInputRevision = 0;
  const report = (state, target) => {
    const active = ownerDocument?.activeElement;
    const targetRect = target?.getBoundingClientRect?.();
    ownerDocument?.defaultView?.__ataraxiaGuiSmokeRecordDialogFocus?.({
      dialogId: dialog.id || null, targetId: target?.id || null,
      activeId: active?.id || null, activeTag: active?.tagName?.toLowerCase() || null, state,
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
    const inputRevisionAtClose = userInputRevision;
    const restoreFocus = () => {
      if (userInputRevision !== inputRevisionAtClose) { report('suppressed-user-input'); return; }
      const target = resolveTarget();
      const activeNow = ownerDocument?.activeElement;
      if (!target || target.isConnected === false || target.disabled || target.hidden || typeof target.focus !== 'function') {
        report('target-unavailable', target);
        return;
      }
      if (activeNow !== target) target.focus();
      report(ownerDocument?.activeElement === target ? 'focused' : 'focus-not-active', target);
    };
    setTimeout(restoreFocus, 50);
    setTimeout(restoreFocus, 100);
  };
  dialog.addEventListener('close', onClose);
  return Object.freeze({ dispose: () => {
    dialog.removeEventListener?.('close', onClose);
    ownerDocument?.removeEventListener?.('keydown', recordUserInput, true);
    ownerDocument?.removeEventListener?.('pointerdown', recordUserInput, true);
    ownerDocument?.removeEventListener?.('mousedown', recordUserInput, true);
  } });
}
