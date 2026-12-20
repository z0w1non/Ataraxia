import { installWindowCloseGuard } from './app-lifecycle.js';

function waitForWindowEvent(emitter, eventName, action, timeoutMs) {
  return new Promise((resolve, reject) => {
    const cleanup = () => { clearTimeout(timer); emitter.removeListener(eventName, onEvent); };
    const onEvent = () => { cleanup(); resolve(); };
    const timer = setTimeout(() => { cleanup(); reject(new Error(`Close guard timed out: ${eventName}`)); }, timeoutMs);
    emitter.once(eventName, onEvent);
    try { action(); } catch (error) { cleanup(); reject(error); }
  });
}

export async function verifyElectronCloseGuard({ BrowserWindow, timeoutMs = 5000 }) {
  const window = new BrowserWindow({ show: false, webPreferences: {
    contextIsolation: true, nodeIntegration: false, sandbox: true, webSecurity: true,
  } });
  let discard = false;
  let confirmationCount = 0;
  let removeGuard;
  try {
    await window.loadURL('data:text/html,<html><body>Close guard smoke</body></html>');
    await window.webContents.executeJavaScript('window.onbeforeunload = () => false; true', true);
    removeGuard = installWindowCloseGuard(window.webContents, { confirmDiscard: () => { confirmationCount++; return discard; } });
    await waitForWindowEvent(window.webContents, 'will-prevent-unload', () => window.close(), timeoutMs);
    const cancelled = !window.isDestroyed() && confirmationCount === 1;
    // 拒否後もRendererが応答することを確認してから次のclose要求を送る。
    const readyState = await window.webContents.executeJavaScript('document.readyState', true);
    if (readyState !== 'complete') throw new Error('Close guard renderer did not remain ready.');
    discard = true;
    try { await waitForWindowEvent(window, 'closed', () => window.close(), timeoutMs); }
    catch (error) { throw new Error(`Close guard discard failed (confirmations=${confirmationCount}, destroyed=${window.isDestroyed()}): ${error.message}`); }
    const discarded = window.isDestroyed() && confirmationCount === 2;
    return { cancelled, discarded };
  } finally {
    if (!window.isDestroyed()) { removeGuard?.(); window.destroy(); }
  }
}
