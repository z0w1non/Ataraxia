export function registerMixedMediaGoalIpc({ ipcMain, getMainWindow, goal, confirm } = {}) {
  if (![getMainWindow, goal?.read, goal?.save, goal?.reconcile, goal?.run, goal?.retry, confirm].every(p => typeof p === 'function')) {
    throw new TypeError('Mixed media goal ports are required.');
  }
  let active;
  const channels = ['read', 'save', 'check', 'run', 'retry', 'cancel'];
  function trusted(event) {
    const window = getMainWindow();
    if (!window || event?.sender?.id !== window.webContents.id || event?.senderFrame?.parent !== null
        || event.senderFrame.url !== window.webContents.getURL()) throw new Error('Untrusted media goal sender.');
    return window;
  }
  async function execute(window, input, retry) {
    if (active) throw new Error('Media goal is busy.');
    const state = await goal.read();
    if (!state || state.revision !== input?.revision || state.plan.mode !== 'active') throw new Error('Media goal changed.');
    const controller = new AbortController();
    if (active) throw new Error('Media goal is busy.');
    active = controller;
    try {
      const assessment = await goal.reconcile(state.plan, { signal: controller.signal });
      if (!await confirm(window, { retry, itemId: input?.itemId, assessment })) return null;
      controller.signal.throwIfAborted();
      return retry ? await goal.retry(input.itemId, input.revision, { signal: controller.signal })
        : await goal.run({ revision: input.revision, signal: controller.signal });
    }
    catch (error) { if (controller.signal.aborted) return null; throw error; }
    finally { if (active === controller) active = null; }
  }
  ipcMain.handle('ataraxia:mixed-goal:read', event => { trusted(event); return goal.read(); });
  ipcMain.handle('ataraxia:mixed-goal:save', (event, input) => {
    trusted(event); if (active) throw new Error('Media goal is busy.');
    return goal.save(input?.plan, input?.revision);
  });
  ipcMain.handle('ataraxia:mixed-goal:check', (event, plan) => { trusted(event); return goal.reconcile(plan); });
  ipcMain.handle('ataraxia:mixed-goal:run', (event, input) => execute(trusted(event), input, false));
  ipcMain.handle('ataraxia:mixed-goal:retry', (event, input) => execute(trusted(event), input, true));
  ipcMain.handle('ataraxia:mixed-goal:cancel', event => { trusted(event); active?.abort(); });
  return () => { active?.abort(); for (const channel of channels) ipcMain.removeHandler('ataraxia:mixed-goal:' + channel); };
}
