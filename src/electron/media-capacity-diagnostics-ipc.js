// @ts-check
/** @typedef {{ sender?: { id: number }, senderFrame?: { parent: unknown, url: string } | null }} DiagnosticEvent */
/** @typedef {{ webContents: { id: number, getURL: () => string } }} DiagnosticWindow */
/** @typedef {{ ipcMain: { handle: (channel: string, listener: (event: DiagnosticEvent, ...args: unknown[]) => Promise<unknown>) => void, removeHandler: (channel: string) => void },
 * getMainWindow: () => DiagnosticWindow | null, observe: (paths: unknown) => unknown,
 * observeSession?: (identity: unknown, paths: unknown) => unknown, getPaths: () => unknown }} DiagnosticPorts */
/** @param {DiagnosticPorts} ports */
export function registerMediaCapacityDiagnosticsIpc({ ipcMain, getMainWindow, observe, observeSession, getPaths }) {
  if (![getMainWindow, observe, getPaths].every(port => typeof port === 'function')) {
    throw new TypeError('Media capacity diagnostic ports are required.');
  }
  const channel = 'ataraxia:diagnostics:media-capacity';
  ipcMain.handle(channel, async (event, ...args) => {
    const window = getMainWindow();
    if (!window || event?.sender?.id !== window.webContents.id || event?.senderFrame?.parent !== null
        || event.senderFrame.url !== window.webContents.getURL()) {
      throw Object.assign(new Error('Untrusted diagnostic sender.'), { code: 'IPC_UNTRUSTED_SENDER' });
    }
    if (args.length === 1 && observeSession && args[0] && typeof args[0] === 'object'
        && !Array.isArray(args[0]) && Object.keys(args[0]).length === 2
        && Object.hasOwn(args[0], 'projectName') && Object.hasOwn(args[0], 'sessionId')) {
      return observeSession(args[0], getPaths());
    }
    if (args.length) throw new TypeError('Diagnostic paths are determined by the application.');
    return observe(getPaths());
  });
  return () => ipcMain.removeHandler(channel);
}
