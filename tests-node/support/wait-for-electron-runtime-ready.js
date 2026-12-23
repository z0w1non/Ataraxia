export function waitForElectronRuntimeReady(child, role, { timeoutMs = 12000, onEarlyExit = () => {} } = {}) {
  if (!child?.stdout || !Number.isSafeInteger(timeoutMs) || timeoutMs <= 0) {
    throw new TypeError('Electron準備待機の引数が不正です。');
  }
  return new Promise((resolve, reject) => {
    let pending = '';
    let discarding = false;
    const cleanup = () => {
      clearTimeout(timer);
      child.stdout.removeListener('data', onData);
      child.removeListener('exit', onExit);
      child.removeListener('error', onError);
    };
    const onError = (error) => { cleanup(); reject(error); };
    const onExit = (code, signal) => {
      onEarlyExit({ code, signal });
      onError(new Error(`Electron ${role} が準備前に終了しました（code=${code ?? 'null'}, signal=${signal ?? 'null'}）。`));
    };
    const onData = (chunk) => {
      const parts = String(chunk).split('\n');
      for (let index = 0; index < parts.length; index++) {
        if (!discarding) {
          pending += parts[index];
          if (pending.length > 65536) { pending = ''; discarding = true; }
        }
        if (index === parts.length - 1) break;
        if (!discarding) {
          try {
            const record = JSON.parse(pending);
            if (record?.runtimeSmoke === 'ready' && record.role === role) {
              cleanup(); resolve(record); return;
            }
          } catch { /* 準備通知以外の出力は読み飛ばす。 */ }
        }
        pending = ''; discarding = false;
      }
    };
    const timer = setTimeout(() => onError(new Error(`Electron ${role} の準備通知が期限を超過しました。`)), timeoutMs);
    child.stdout.on('data', onData);
    child.once('exit', onExit);
    child.once('error', onError);
  });
}
