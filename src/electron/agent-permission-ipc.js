// この IPC は利用者の設定画面専用。モデル用ツールには公開しない。
export function registerAgentPermissionIpc({ ipcMain, settings, getMainWindow }) {
  const operations = {
    get: scope => settings.get(scope), preview: (scope, layer) => settings.preview(scope, layer),
    previewTarget: (scope, layer, operation, target) => settings.previewTarget(scope, layer, operation, target),
    save: (scope, layer, revision) => settings.save(scope, layer, revision),
    savePreset: (name, layer, revision) => settings.savePreset(name, layer, revision),
    approvals: scope => settings.approvals(scope), approve: (id, options) => settings.approve(id, options),
    dismiss: id => settings.dismiss(id), revoke: id => settings.revoke(id),
  };
  for (const [name, operation] of Object.entries(operations)) {
    ipcMain.handle('ataraxia:agent-permissions:' + name, async (event, ...args) => {
      const window = getMainWindow();
      if (!window || event?.sender?.id !== window.webContents.id
          || event?.senderFrame?.url !== window.webContents.getURL() || event?.senderFrame?.parent !== null) {
        throw Object.assign(new Error('Untrusted permission settings sender.'), { code: 'IPC_UNTRUSTED_SENDER' });
      }
      return operation(...args);
    });
  }
  return () => { for (const name of Object.keys(operations)) ipcMain.removeHandler('ataraxia:agent-permissions:' + name); };
}
