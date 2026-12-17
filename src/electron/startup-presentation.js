export function resolveElectronStartupPresentation(argv = []) {
  if (!Array.isArray(argv)) throw new TypeError('Startup arguments must be an array.');
  const flags = new Set(argv.filter((value) => typeof value === 'string').map((value) => value.toLowerCase()));
  const suppressed = flags.has('--no-splash') || flags.has('-nosplash')
    || (flags.has('--ataraxia-gui-smoke') && !flags.has('--ataraxia-cold-start-smoke'));
  return { showSplash: !suppressed, minimumMilliseconds: 1100 };
}

export function createElectronStartupSplash({ BrowserWindow, documentPath, plan, now = Date.now,
  wait = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds)), onError = () => {},
  verifyContent = false }) {
  if (!plan?.showSplash) return { finish: async () => ({ shown: false, closed: true }) };
  let window;
  let shownAt;
  let contentVerified = false;
  let closed = false;
  let finishPromise;
  let resolveReady;
  const ready = new Promise((resolve) => { resolveReady = resolve; });
  const close = () => {
    if (!closed && window && !window.isDestroyed()) window.destroy();
    closed = true;
    resolveReady();
  };
  try {
    window = new BrowserWindow({ width: 560, height: 315, frame: false, resizable: false,
      show: false, skipTaskbar: true, alwaysOnTop: true, backgroundColor: '#101010',
      webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, webSecurity: true } });
    window.setMenu(null);
    window.once('closed', () => { closed = true; resolveReady(); });
    window.once('ready-to-show', async () => {
      if (closed || window.isDestroyed()) return;
      if (typeof window.showInactive === 'function') window.showInactive();
      else window.show();
      shownAt = now();
      if (verifyContent) {
        try {
          contentVerified = await window.webContents.executeJavaScript(`(() => {
            const image = document.querySelector('img');
            const bounds = image?.getBoundingClientRect();
            return Boolean(image?.complete && image.naturalWidth > 0 && bounds?.width > 0 && bounds?.height > 0);
          })()`);
        } catch (error) { onError(error); }
      }
      resolveReady();
    });
    void Promise.resolve(window.loadFile(documentPath)).catch((error) => { onError(error); close(); });
  } catch (error) {
    onError(error);
    close();
  }
  return { finish() {
    finishPromise ??= (async () => {
      // 描画できない場合も主画面の起動を無期限に待たせない。
      let timer;
      try {
        await Promise.race([ready, new Promise((resolve) => { timer = setTimeout(resolve, 3000); })]);
      } finally { clearTimeout(timer); }
      if (shownAt !== undefined && !closed) {
        const remaining = Math.max(0, plan.minimumMilliseconds - (now() - shownAt));
        if (remaining) await wait(remaining);
      }
      close();
      return { shown: shownAt !== undefined, closed, ...(verifyContent ? { contentVerified: contentVerified === true } : {}) };
    })();
    return finishPromise;
  } };
}
