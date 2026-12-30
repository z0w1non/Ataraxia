import { validateMediaOriginSession } from '../domain/media-checkpoint.js';

export function registerAgentMediaIpc({ ipcMain, getMainWindow, agent, confirmConnection, confirmGeneration,
  authorizeOrigin = async () => false }) {
  if (![getMainWindow, agent?.describeConnection, agent?.propose, agent?.run, agent?.validate,
    confirmConnection, confirmGeneration].every(port => typeof port === 'function')) throw new TypeError('Agent media IPC ports are required.');
  let active;
  const trusted = event => {
    const window = getMainWindow();
    if (!window || event?.sender?.id !== window.webContents.id || event?.senderFrame?.parent !== null
        || event.senderFrame.url !== window.webContents.getURL()) throw new Error('Untrusted agent media sender.');
    return window;
  };
  async function operation(action) {
    if (active) throw new Error('Agent media is busy.');
    const controller = new AbortController(); active = controller;
    try { return await action(controller.signal); }
    catch (error) { if (controller.signal.aborted) return null; throw error; }
    finally { if (active === controller) active = undefined; }
  }
  ipcMain.handle('ataraxia:agent-media:propose', (event, instruction) => {
    const window = trusted(event);
    if (typeof instruction !== 'string' || !instruction.trim() || instruction.length > 8000) throw new TypeError('Invalid instruction.');
    return operation(async signal => {
      const connection = await agent.describeConnection();
      if (!await confirmConnection(window, connection, instruction)) return null;
      signal.throwIfAborted();
      return agent.propose(instruction, { signal, connection });
    });
  });
  ipcMain.handle('ataraxia:agent-media:run', (event, input, origin) => {
    const window = trusted(event), request = agent.validate(input);
    const originSession = validateMediaOriginSession(origin);
    return operation(async signal => {
      if (originSession && !await authorizeOrigin(originSession)) throw new Error('Media origin is not authorized.');
      if (!await confirmGeneration(window, request)) return null;
      signal.throwIfAborted();
      return agent.run(request, { signal, ...(originSession ? { originSession } : {}) });
    });
  });
  ipcMain.handle('ataraxia:agent-media:cancel', event => { trusted(event); active?.abort(); });
  return () => {
    active?.abort();
    for (const channel of ['propose', 'run', 'cancel']) ipcMain.removeHandler('ataraxia:agent-media:' + channel);
  };
}
