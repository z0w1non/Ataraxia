export function registerSessionGoalInstructionsIpc({ ipcMain, application, getMainWindow }) {
  const operations = ['get', 'save'];
  for (const name of operations) ipcMain.handle('ataraxia:goal-instructions:' + name, (event, ...args) => {
    const window = getMainWindow();
    if (!window || event?.sender?.id !== window.webContents.id || event?.senderFrame?.url !== window.webContents.getURL()
        || event?.senderFrame?.parent !== null) {
      throw Object.assign(new Error('Untrusted goal instruction request.'), { code: 'GOAL_INSTRUCTIONS_DENIED' });
    }
    return application[name](...args);
  });
  return () => { for (const name of operations) ipcMain.removeHandler('ataraxia:goal-instructions:' + name); };
}
