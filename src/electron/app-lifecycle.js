export function registerElectronApplicationLifecycle({ app, BrowserWindow, platform, ready, start,
  stopOwnedProcess, disposeWindowResources, disposeRuntimeResources = () => {}, logger } = {}) {
  if (typeof app?.on !== 'function' || typeof app?.quit !== 'function' || typeof app?.exit !== 'function'
      || typeof BrowserWindow?.getAllWindows !== 'function'
      || !['win32', 'darwin', 'linux'].includes(platform)
      || !ready || typeof start !== 'function' || typeof stopOwnedProcess !== 'function'
      || typeof disposeWindowResources !== 'function' || typeof disposeRuntimeResources !== 'function'
      || typeof logger?.writeError !== 'function') {
    throw new TypeError('Electron application lifecycle requires app, platform, startup, shutdown, and logging ports.');
  }

  if (typeof app.hasSingleInstanceLock === 'function' && !app.hasSingleInstanceLock()) {
    app.quit();
    return false;
  }

  let shutdownStarted = false;
  let startupFailed = false;
  let activationPending = false;
  let activationReadyWindow;

  function activatePrimaryWindow() {
    const window = BrowserWindow.getAllWindows()[0];
    if (!window) return false;
    if (window.isMinimized?.()) window.restore();
    if (window.isVisible?.() === false) {
      if (typeof window.once === 'function') {
        if (activationReadyWindow === window) return true;
        activationReadyWindow = window;
        window.once('ready-to-show', () => {
          activationReadyWindow = undefined;
          if (!activationPending) return;
          activationPending = false;
          window.show();
          window.focus();
        });
        return true;
      }
    }
    activationPending = false;
    window.show();
    window.focus();
    return true;
  }

  function flushPendingActivation() {
    if (activationPending) activatePrimaryWindow();
  }

  app.on('second-instance', () => {
    activationPending = true;
    activatePrimaryWindow();
  });

  Promise.resolve(ready).then(() => start()).then(() => {
    flushPendingActivation();
  }).catch((error) => {
    startupFailed = true;
    try { logger.writeError('application-start-failed', error); } catch {}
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
    }).then(async () => {
      try { await disposeRuntimeResources(); }
      catch (error) { try { logger.writeError('application-runtime-dispose-failed', error); } catch {} }
      if (!startupFailed) {
        app.quit();
        return;
      }
      try { await disposeWindowResources(); }
      catch (error) { try { logger.writeError('application-startup-cleanup-failed', error); } catch {} }
      app.exit(1);
    });
  });

  app.on('window-all-closed', () => {
    try { void Promise.resolve(disposeWindowResources()).catch((error) => {
      try { logger.writeError('window-resource-dispose-failed', error); } catch {}
    }); }
    catch (error) { try { logger.writeError('window-resource-dispose-failed', error); } catch {} }
    try { void Promise.resolve(disposeRuntimeResources()).catch((error) => {
      try { logger.writeError('application-runtime-dispose-failed', error); } catch {}
    }); }
    catch (error) { try { logger.writeError('application-runtime-dispose-failed', error); } catch {} }
    if (platform !== 'darwin') app.quit();
  });

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length !== 0) return;
    void Promise.resolve().then(() => start()).then(() => flushPendingActivation()).catch((error) => {
      startupFailed = true;
      try { logger.writeError('application-reactivation-failed', error); } catch {}
      app.quit();
    });
  });
  return true;
}
