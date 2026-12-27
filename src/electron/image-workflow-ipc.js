export function registerImageWorkflowIpc({ ipcMain, getMainWindow, catalog, chooseWorkflow = async () => null }) {
  if (![getMainWindow, catalog?.list, catalog?.save, catalog?.inspect].every(port => typeof port === 'function')) throw new TypeError('Workflow IPC ports required.');
  function trusted(event) {
    const window = getMainWindow();
    if (!window || event?.sender?.id !== window.webContents.id || event?.senderFrame?.parent !== null
        || event.senderFrame.url !== window.webContents.getURL()) throw new Error('Untrusted workflow sender.');
    return window;
  }
  ipcMain.handle('ataraxia:image-workflows:list', event => { trusted(event); return catalog.list(); });
  ipcMain.handle('ataraxia:image-workflows:inspect', (event, input) => { trusted(event); return catalog.inspect(input); });
  ipcMain.handle('ataraxia:image-workflows:import', event => chooseWorkflow(trusted(event)));
  ipcMain.handle('ataraxia:image-workflows:save', (event, input, options) => {
    trusted(event);
    if (options != null && (typeof options !== 'object' || Array.isArray(options))) throw new TypeError('Invalid workflow options.');
    return catalog.save(input, { id: options?.id, version: options?.version });
  });
  return () => {
    ipcMain.removeHandler('ataraxia:image-workflows:list');
    ipcMain.removeHandler('ataraxia:image-workflows:inspect');
    ipcMain.removeHandler('ataraxia:image-workflows:import');
    ipcMain.removeHandler('ataraxia:image-workflows:save');
  };
}
