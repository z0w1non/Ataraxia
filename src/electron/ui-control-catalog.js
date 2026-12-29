// モーダルの開閉に使うネイティブdialogの共通クラスを設定する。
export function createUiDialog(documentRef) {
  if (typeof documentRef?.createElement !== 'function') {
    throw new TypeError('ダイアログの生成にはdocumentが必要です。');
  }
  const dialog = documentRef.createElement('dialog');
  dialog.classList.add('ui-dialog');
  return dialog;
}

export function createUiMenuItem(documentRef, label) {
  const button = createUiButton(documentRef, label);
  button.setAttribute('role', 'menuitem');
  return button;
}

export function createUiButton(documentRef, label) {
  const button = documentRef.createElement('button');
  button.type = 'button';
  button.className = 'ui-button';
  button.textContent = label;
  return button;
}

export function createUiInput(documentRef, type = 'text') {
  const input = documentRef.createElement('input');
  input.type = type;
  input.className = 'ui-input';
  return input;
}
