function list(value) { return Array.isArray(value) && value.length ? value.join(', ') : 'なし'; }

export function createJsonRepairDialogAdapter({ dialog, getMainWindow } = {}) {
  if (typeof dialog?.showMessageBox !== 'function' || typeof getMainWindow !== 'function') {
    throw new TypeError('JSON repair dialog adapter requires Electron dialog and window ports.');
  }
  return Object.freeze({
    async requestApproval(proposal) {
      if (!proposal || typeof proposal.path !== 'string' || typeof proposal.backup_path !== 'string'
          || !Array.isArray(proposal.recovered) || !Array.isArray(proposal.defaulted)) {
        throw new TypeError('JSON repair proposal metadata is invalid.');
      }
      const options = {
        type: 'warning', title: 'JSON ファイルの修復',
        message: 'JSON ファイルの破損が見つかりました。修復を承認しますか？',
        detail: `検出した問題: ${proposal.problem === 'invalid_utf8' ? 'UTF-8文字コードの破損' : 'JSON構文の破損'}\n対象: ${proposal.path}\n保持できる項目: ${list(proposal.recovered)}\n既定値で補う項目: ${list(proposal.defaulted)}\n修復前バックアップ: ${proposal.backup_path}\n完全に復元できない値は失われる場合があります。`,
        buttons: ['修復する', 'キャンセル'], defaultId: 1, cancelId: 1, noLink: true,
      };
      const window = getMainWindow();
      const result = window
        ? await dialog.showMessageBox(window, options)
        : await dialog.showMessageBox(options);
      return result?.response === 0;
    },
  });
}
