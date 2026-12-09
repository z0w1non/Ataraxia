import { connectDialogFocusReturn } from './dialog-focus-return.js';

export function connectExpandedComposer({ draft, expandButton, dialog, editor, closeButton } = {}) {
  if (![draft, expandButton, dialog, editor, closeButton].every((element) => element?.addEventListener)
      || typeof dialog.showModal !== 'function' || typeof dialog.close !== 'function') {
    throw new TypeError('Expanded composer requires its draft, button, dialog, editor, and close control.');
  }

  const updateVisibility = () => {
    expandButton.hidden = draft.disabled || !/[\r\n]/.test(draft.value);
    expandButton.disabled = draft.disabled;
  };
  const MutationObserver = draft.ownerDocument?.defaultView?.MutationObserver;
  const observer = MutationObserver ? new MutationObserver(updateVisibility) : null;
  observer?.observe(draft, { attributes: true, attributeFilter: ['disabled'] });
  draft.addEventListener('input', updateVisibility);
  expandButton.addEventListener('click', () => {
    if (expandButton.hidden || draft.disabled) return;
    editor.value = draft.value;
    dialog.showModal();
    editor.focus();
  });
  editor.addEventListener('input', () => {
    if (draft.disabled) return;
    draft.value = editor.value;
    draft.dispatchEvent(new Event('input', { bubbles: true }));
    updateVisibility();
  });
  closeButton.addEventListener('click', () => {
    if (dialog.open) dialog.close();
  });
  connectDialogFocusReturn(dialog, () => !expandButton.hidden && !expandButton.disabled ? expandButton : draft);
  updateVisibility();
  return Object.freeze({ updateVisibility, dispose: () => observer?.disconnect() });
}
