export function confirmPendingQueueDiscard({ dialog, owner, locale }) {
  if (typeof dialog?.showMessageBoxSync !== 'function') throw new TypeError('A native confirmation dialog is required.');
  const english = locale === 'en';
  return dialog.showMessageBoxSync(owner, {
    type: 'warning', title: english ? 'Pending requests' : '順番待ちの依頼',
    message: english ? 'Discard pending requests and close?' : '順番待ちの依頼を破棄して終了しますか？',
    detail: english ? 'Pending requests from all sessions will be lost.' : 'すべてのセッションの順番待ちは失われます。',
    buttons: english ? ['Cancel', 'Discard and close'] : ['キャンセル', '破棄して終了'],
    defaultId: 0, cancelId: 0, noLink: true,
  }) === 1;
}
