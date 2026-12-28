export function createElectronRestart(app, { onError = (error) => console.error('Application relaunch failed:', error),
  relaunch = () => app.relaunch() } = {}) {
  if (typeof app?.relaunch !== 'function' || typeof app?.quit !== 'function'
      || typeof app?.once !== 'function' || typeof app?.removeListener !== 'function' || typeof app?.exit !== 'function') {
    throw new TypeError('Electron restart requires relaunch and quit.');
  }
  let scheduled = false;
  const relaunchOnQuit = (event) => {
    scheduled = false;
    try {
      const result = relaunch();
      if (result && typeof result.then === 'function') {
        event.preventDefault();
        void result.then(() => app.exit(0), error => {
          try { onError(error); } finally { app.exit(1); }
        });
      }
    }
    catch (error) {
      event.preventDefault();
      try { onError(error); } finally { app.exit(1); }
    }
  };
  const restart = () => {
    if (scheduled) return;
    scheduled = true;
    // 終了が取り消された場合に再起動予約を残さない。
    app.once('will-quit', relaunchOnQuit);
    app.quit();
  };
  restart.cancel = () => {
    if (!scheduled) return;
    scheduled = false;
    app.removeListener('will-quit', relaunchOnQuit);
  };
  return restart;
}

export function registerElectronApplicationLifecycle({ app, BrowserWindow, platform, ready, start,
  stopOwnedProcess, disposeWindowResources, disposeRuntimeResources = () => {}, getPrimaryWindow,
  onQuitCancelled = () => {}, logger } = {}) {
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
  let closingForQuit = false;
  let startupFailed = false;
  let activationPending = false;
  let activationReadyWindow;

  function activatePrimaryWindow() {
    const window = getPrimaryWindow ? getPrimaryWindow() : BrowserWindow.getAllWindows()[0];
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
    if (closingForQuit) { event.preventDefault(); return; }
    const windows = BrowserWindow.getAllWindows().filter((window) =>
      typeof window.close === 'function' && typeof window.once === 'function');
    if (windows.length) {
      event.preventDefault();
      closingForQuit = true;
      const remaining = new Set(windows);
      const listeners = [];
      const cancelQuit = (cancelled = false) => {
        closingForQuit = false;
        for (const { window, contents, closed, prevented } of listeners) {
          window.removeListener('closed', closed);
          contents?.removeListener('will-prevent-unload', prevented);
        }
        if (cancelled) onQuitCancelled();
      };
      for (const window of windows) {
        const closed = () => {
          remaining.delete(window);
          if (!remaining.size) { cancelQuit(); app.quit(); }
        };
        const prevented = (unloadEvent) => queueMicrotask(() => {
          if (!unloadEvent.defaultPrevented && closingForQuit) cancelQuit(true);
        });
        const contents = window.webContents;
        listeners.push({ window, contents, closed, prevented });
        window.once('closed', closed);
        contents?.once('will-prevent-unload', prevented);
      }
      for (const window of windows) window.close();
      return;
    }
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
    if (platform !== 'darwin' && !closingForQuit) app.quit();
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
export function installWindowCloseGuard(contents, { confirmDiscard }) {
  if (typeof contents?.on !== 'function' || typeof contents?.removeListener !== 'function'
      || typeof confirmDiscard !== 'function') throw new TypeError('Window close guard requires a confirmation port.');
  const onPreventUnload = (event) => {
    // Electron は preventDefault により Renderer の終了拒否を解除する。
    try { if (confirmDiscard() === true) event.preventDefault(); } catch { /* 失敗時は終了を拒否する。 */ }
  };
  contents.on('will-prevent-unload', onPreventUnload);
  return () => contents.removeListener('will-prevent-unload', onPreventUnload);
}
