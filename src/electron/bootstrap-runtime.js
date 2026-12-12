export async function bootstrapElectronMain({ logger, processObject = process, app, loadMain,
  queueFatalError = queueMicrotask } = {}) {
  if (typeof logger?.write !== 'function' || typeof logger?.writeError !== 'function'
      || typeof processObject?.on !== 'function' || typeof app?.exit !== 'function' || typeof loadMain !== 'function'
      || typeof queueFatalError !== 'function') {
    throw new TypeError('Electron bootstrap dependencies are incomplete.');
  }

  processObject.on('uncaughtExceptionMonitor', (error, origin) => {
    try {
      logger.writeError('main-process-uncaught', error);
      logger.write('main-process-uncaught-origin', { origin });
    } catch {}
  });
  processObject.on('unhandledRejection', (reason) => {
    try { logger.writeError('main-process-unhandled-rejection', reason); } catch {}
    queueFatalError(() => {
      throw reason instanceof Error ? reason : new Error(String(reason));
    });
  });

  try {
    await loadMain();
    return true;
  } catch (error) {
    try { logger.writeError('application-bootstrap-failed', error); } catch {}
    app.exit(1);
    return false;
  }
}
