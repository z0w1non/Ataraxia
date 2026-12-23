// 合成プロセスの出力通知を待ち、成功・終了・失敗の全経路で購読と期限を解除する。
export function waitForChildOutputMarker(child, marker, timeoutMs) {
  if (!child?.stdout || typeof marker !== 'string' || !marker.length
      || !Number.isSafeInteger(timeoutMs) || timeoutMs < 1) {
    throw new TypeError('子プロセスの出力待機条件が不正です。');
  }
  if (child.exitCode != null || child.signalCode != null) return Promise.reject(new Error('子プロセスは終了しました。'));
  const expected = Buffer.from(marker);
  return new Promise((resolve, reject) => {
    let tail = Buffer.alloc(0);
    const finish = (error) => {
      clearTimeout(timer);
      child.stdout.removeListener('data', onData);
      child.stdout.removeListener('error', onError);
      child.removeListener('exit', onExit);
      child.removeListener('error', onError);
      if (error) reject(error);
      else resolve();
    };
    const onData = (chunk) => {
      const data = Buffer.concat([tail, Buffer.from(chunk)]);
      if (data.includes(expected)) { finish(); return; }
      tail = Buffer.from(data.subarray(Math.max(0, data.length - expected.length + 1)));
    };
    const onError = () => finish(new Error('子プロセスの出力待機に失敗しました。'));
    const onExit = () => finish(new Error('通知前に子プロセスは終了しました。'));
    const timer = setTimeout(() => finish(new Error('子プロセスの出力通知が期限を超えました。')), timeoutMs);
    child.stdout.on('data', onData);
    child.stdout.once('error', onError);
    child.once('exit', onExit);
    child.once('error', onError);
  });
}
