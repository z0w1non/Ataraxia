export function registerRoleplayIpc({ ipcMain, getMainWindow, application, chooseIcon }) {
  const decodePng = (value) => {
    if (typeof value !== 'string' || value.length > 8_000_000
        || !/^data:image\/png;base64,[A-Za-z0-9+/]+=*$/u.test(value)) throw new TypeError('Invalid icon.');
    return Buffer.from(value.split(',')[1], 'base64');
  };
  const operations = {
    list: () => application.list(),
    save: (value) => {
      if (!value || typeof value !== 'object') throw new TypeError('Invalid profile.');
      let iconPng;
      if (value.icon === null) iconPng = null;
      else if (value.icon !== undefined) {
        iconPng = decodePng(value.icon);
      }
      const sourcePng = value.source === undefined ? undefined : decodePng(value.source);
      return application.save({ id: value.id, copyFromId: value.copyFromId, kind: value.kind, name: value.name,
        description: value.description, iconPng, sourcePng });
    },
    remove: (kind, id) => application.remove(kind, id),
    icon: (kind, id) => application.icon(kind, id),
    iconSource: (kind, id) => application.iconSource(kind, id),
    chooseIcon: () => chooseIcon(),
    getSession: (project, session) => application.getSession(project, session),
    setSession: (project, session, selection) => application.setSession(project, session, selection),
  };
  for (const [name, operation] of Object.entries(operations)) {
    ipcMain.handle('ataraxia:roleplay:' + name, (event, ...args) => {
      const window = getMainWindow();
      if (!window || event?.sender?.id !== window.webContents.id
          || event?.senderFrame?.url !== window.webContents.getURL() || event?.senderFrame?.parent !== null) {
        throw new Error('Untrusted roleplay IPC sender.');
      }
      return operation(...args);
    });
  }
  return () => Object.keys(operations).forEach((name) => ipcMain.removeHandler('ataraxia:roleplay:' + name));
}
