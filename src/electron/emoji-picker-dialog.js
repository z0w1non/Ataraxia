// 取消時も入力位置を維持し、キーボード操作を入力欄へ戻す。
export function connectEmojiPickerDialog({ openButton, dialog, closeButton, composer, firstOption }) {
  let selection;
  const open = () => {
    if (openButton.disabled || dialog.open) return;
    selection = [composer.selectionStart, composer.selectionEnd];
    dialog.showModal();
    firstOption()?.focus();
  };
  const cancel = (event) => {
    event?.preventDefault();
    if (!dialog.open) return;
    dialog.close('cancelled');
    composer.focus();
    if (selection) composer.setSelectionRange(...selection);
  };
  openButton.addEventListener('click', open);
  closeButton.addEventListener('click', cancel);
  dialog.addEventListener('cancel', cancel);
  return () => {
    openButton.removeEventListener('click', open);
    closeButton.removeEventListener('click', cancel);
    dialog.removeEventListener('cancel', cancel);
  };
}
