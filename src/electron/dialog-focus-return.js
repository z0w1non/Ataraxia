export function connectDialogFocusReturn(dialog, resolveTarget) {
  if (typeof dialog?.addEventListener !== 'function' || typeof resolveTarget !== 'function') {
    throw new TypeError('Dialog focus return requires a dialog and a focus target resolver.');
  }
  const ownerDocument = dialog.ownerDocument;
  let lastOutsideFocus;
  const rememberOutsideFocus = (event) => {
    if (!dialog.open && !dialog.contains?.(event.target)) lastOutsideFocus = event.target;
  };
  ownerDocument?.addEventListener?.('focusin', rememberOutsideFocus);
  const onClose = () => {
    const closeTarget = resolveTarget();
    const activeAtClose = ownerDocument?.activeElement;
    const openingTarget = lastOutsideFocus;
    setTimeout(() => {
      const target = closeTarget?.hidden ? resolveTarget() : closeTarget;
      const activeNow = ownerDocument?.activeElement;
      const focusWasNotRedirected = !activeNow || activeNow === activeAtClose || activeNow === dialog
        || activeNow === target || activeNow === openingTarget || activeNow === ownerDocument?.body || dialog.contains?.(activeNow);
      if (!focusWasNotRedirected) return;
      if (target && target.isConnected !== false && !target.disabled && !target.hidden
          && typeof target.focus === 'function') target.focus();
    }, 50);
  };
  dialog.addEventListener('close', onClose);
  return Object.freeze({ dispose: () => {
    dialog.removeEventListener?.('close', onClose);
    ownerDocument?.removeEventListener?.('focusin', rememberOutsideFocus);
  } });
}
