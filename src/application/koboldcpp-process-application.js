import { createKoboldCppLaunchPlan } from '../domain/koboldcpp-launch.js';

export function createKoboldCppProcessApplication({ getInstallation, getSettings, getModelDirectory, startProcess, waitUntilReady, stopProcess, writeLog } = {}) {
  for (const [name, port] of Object.entries({ getInstallation, getSettings, getModelDirectory, startProcess, waitUntilReady, stopProcess, writeLog })) {
    if (typeof port !== 'function') throw new TypeError(`KoboldCpp process application requires ${name}.`);
  }
  let active = null;
  let transition = Promise.resolve();
  const serialize = (operation) => {
    const result = transition.then(operation);
    transition = result.catch(() => undefined);
    return result;
  };
  return Object.freeze({
    getStatus: () => active ? { state: 'running', pid: active.pid } : { state: 'stopped' },
    start: () => serialize(async () => {
      if (active) return { state: 'running', pid: active.pid };
      let child;
      try {
        const installation = await getInstallation();
        if (!installation || typeof installation.executablePath !== 'string') throw new Error('KoboldCpp has not been installed.');
        const settings = await getSettings();
        const plan = createKoboldCppLaunchPlan({ settings, executablePath: installation.executablePath, modelDirectory: await getModelDirectory() });
        child = await startProcess(plan);
        if (!child || !Number.isSafeInteger(child.pid)) throw new Error('KoboldCpp process did not start.');
        active = child;
        child.onExit?.((code, signal) => {
          if (active === child) active = null;
          void writeLog({ event: 'koboldcpp-exit', pid: child.pid, exitCode: Number.isSafeInteger(code) ? code : null, signal: typeof signal === 'string' ? signal : null }).catch(() => {});
        });
        await waitUntilReady({ host: plan.host, port: plan.port, child, timeoutMs: 180_000 });
        if (active !== child) throw new Error('KoboldCpp exited before startup completed.');
        await writeLog({ event: 'koboldcpp-ready', pid: child.pid, port: plan.port });
        return { state: 'running', pid: child.pid, port: plan.port };
      } catch (error) {
        if (child) {
          try { await stopProcess(child); } catch {}
          if (active === child) active = null;
        }
        await writeLog({ event: 'koboldcpp-start-failed', pid: child?.pid ?? null, errorCode: typeof error?.code === 'string' ? error.code : null });
        throw new Error('KoboldCpp could not be started or did not become ready. See the application log.');
      }
    }),
    stop: () => serialize(async () => {
      if (!active) return { state: 'stopped' };
      const child = active;
      try {
        await stopProcess(child);
        if (active === child) active = null;
        await writeLog({ event: 'koboldcpp-stopped', pid: child.pid });
        return { state: 'stopped' };
      } catch (error) {
        await writeLog({ event: 'koboldcpp-stop-failed', pid: child.pid, errorCode: typeof error?.code === 'string' ? error.code : null });
        throw new Error('KoboldCpp could not be stopped. See the application log.');
      }
    }),
  });
}
