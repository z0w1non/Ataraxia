export function registerRemoteMediaIpc({ ipcMain, getMainWindow, createRuntime, confirm } = {}) {
  if (![getMainWindow, createRuntime, confirm].every(fn => typeof fn === 'function')) throw new TypeError('Remote media IPC ports are required.');
  let active;
  function trusted(event) {
    const window = getMainWindow();
    if (!window || event?.sender?.id !== window.webContents.id || event?.senderFrame?.parent !== null
        || event.senderFrame.url !== window.webContents.getURL()) throw new Error('Untrusted remote media sender.');
    return window;
  }
  async function perform(event, action, input) {
    const window = trusted(event);
    if (action === 'submit' && JSON.stringify(input?.payload ?? null).length > 16000) throw new RangeError('Remote payload exceeds review limit.');
    if (active) throw new Error('Remote media operation is busy.');
    const controller = new AbortController(); active = controller;
    try {
      const runtime = createRuntime((details, { signal } = {}) => {
        signal?.throwIfAborted();
        return confirm(window, { ...details, operation: details.operation ?? 'submit' });
      });
      return action === 'list' ? await runtime.list(input ?? null)
        : action === 'submit' ? await runtime.start(input, { signal: controller.signal })
        : action === 'receive' ? await runtime.receive(input, { signal: controller.signal })
          : await runtime.inspect(input, { cancel: action === 'cancel', signal: controller.signal });
    } catch (error) { if (controller.signal.aborted) return null; throw error; }
    finally { if (active === controller) active = null; }
  }
  for (const action of ['submit', 'lookup', 'cancel', 'receive', 'list']) {
    ipcMain.handle('ataraxia:remote-media:' + action, (event, input) => perform(event, action, input));
  }
  ipcMain.handle('ataraxia:remote-media:abort', event => { trusted(event); active?.abort(); });
  return () => { active?.abort(); for (const action of ['submit', 'lookup', 'cancel', 'receive', 'list', 'abort']) ipcMain.removeHandler('ataraxia:remote-media:' + action); };
}
