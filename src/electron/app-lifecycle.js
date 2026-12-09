export function registerElectronApplicationLifecycle({ app, BrowserWindow, platform, ready, start,
  stopOwnedProcess, disposeWindowResources, logger } = {}) {
  if (typeof app?.on !== 'function' || typeof app?.quit !== 'function'
      || typeof BrowserWindow?.getAllWindows !== 'function'
      || !['win32', 'darwin', 'linux'].includes(platform)
      || !ready || typeof start !== 'function' || typeof stopOwnedProcess !== 'function'
      || typeof disposeWindowResources !== 'function' || typeof logger?.writeError !== 'function') {
    throw new TypeError('Electron application lifecycle requires app, platform, startup, shutdown, and logging ports.');
  }

  let shutdownStarted = false;
  Promise.resolve(ready).then(() => start()).catch((error) => {
    logger.writeError('application-start-failed', error);
    app.quit();
  });

  app.on('before-quit', (event) => {
    if (shutdownStarted) return;
    event.preventDefault();
    shutdownStarted = true;
    let stopping;
    try { stopping = stopOwnedProcess(); }
    catch (error) { stopping = Promise.reject(error); }
    void Promise.resolve(stopping).catch((error) => {
      logger.writeError('koboldcpp-shutdown-failed', error);
    }).finally(() => app.quit());
  });

  app.on('window-all-closed', () => {
    disposeWindowResources();
    if (platform !== 'darwin') app.quit();
  });

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length !== 0) return;
    void Promise.resolve().then(() => start()).catch((error) => {
      logger.writeError('application-reactivation-failed', error);
      app.quit();
    });
  });
}
