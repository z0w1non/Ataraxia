export function registerTextModelAcquisitionIpc({ ipcMain, getMainWindow, acquisition, openExternal, registerInstalled }) {
  const channels = ['list', 'recommend', 'preview', 'catalog-preview', 'install', 'cancel', 'link'];
  function trusted(event) {
    const window = getMainWindow();
    if (!window || event?.sender?.id !== window.webContents.id || event?.senderFrame?.parent !== null
        || event.senderFrame.url !== window.webContents.getURL()) throw new Error('Untrusted model sender.');
    return window;
  }
  const handlers = {
    list: () => acquisition.list(),
    recommend: (_event, options) => acquisition.recommend(options),
    preview: (_event, input) => acquisition.preview(input?.repository, input?.file),
    'catalog-preview': (_event, index) => acquisition.previewCatalog(index),
    install: (event, input) => {
      let last = 0;
      return acquisition.install(input?.id, { allowUnverified: input?.allowUnverified === true,
        onInstalled: input?.select === true && typeof registerInstalled === 'function' ? registerInstalled : null,
        onProgress: progress => {
          const now = Date.now();
          if ((now - last >= 100 || progress.received === progress.total) && !event.sender.isDestroyed()) {
            last = now; event.sender.send('ataraxia:text-models:progress', progress);
          }
        } });
    },
    cancel: () => { acquisition.cancel(); },
    link: (_event, input) => {
      const url = new URL(acquisition.link(input?.id, input?.kind));
      if (url.origin !== 'https://huggingface.co') throw new Error('Invalid model link.');
      return openExternal(url.href);
    },
  };
  for (const channel of channels) ipcMain.handle('ataraxia:text-models:' + channel, (event, input) => {
    trusted(event); return handlers[channel](event, input);
  });
  return () => {
    acquisition.cancel();
    for (const channel of channels) ipcMain.removeHandler('ataraxia:text-models:' + channel);
  };
}
