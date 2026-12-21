// GUIの観測状態を即時に確認し、通知または間隔を置いた再読取で待つ。
export function waitForGuiSmokeState(read, predicate, {
  timeoutMs = 3000, intervalMs = 25, subscribe, signal,
} = {}) {
  if (typeof read !== 'function' || typeof predicate !== 'function'
    || (subscribe !== undefined && typeof subscribe !== 'function')
    || !Number.isSafeInteger(timeoutMs) || timeoutMs < 0 || timeoutMs > 2 ** 31 - 1
    || (intervalMs === null ? typeof subscribe !== 'function' : !Number.isSafeInteger(intervalMs) || intervalMs < 1 || intervalMs > 2 ** 31 - 1)) {
    throw new TypeError('GUI状態待機の引数が不正です。');
  }
  return new Promise((resolve, reject) => {
    let state, poll, unsubscribe, finished = false, reading = false, pending = false;
    const finish = (result, error) => {
      if (finished) return;
      finished = true;
      clearTimeout(deadline);
      clearTimeout(poll);
      signal?.removeEventListener('abort', abort);
      try { unsubscribe?.(); } catch (cleanupError) { error ??= cleanupError; }
      if (error) reject(error);
      else resolve(result);
    };
    const abort = () => finish(null, signal.reason ?? new DOMException('取消', 'AbortError'));
    const evaluate = async () => {
      if (finished) return;
      if (reading) { pending = true; return; }
      clearTimeout(poll);
      reading = true;
      try {
        do {
          pending = false;
          state = await read();
          if (finished) return;
          if (predicate(state)) { finish({ matched: true, state }); return; }
        } while (pending && !finished);
      } catch (error) {
        finish(null, error);
      } finally {
        reading = false;
      }
      if (!finished && intervalMs !== null) poll = setTimeout(evaluate, intervalMs);
    };
    const deadline = setTimeout(() => finish({ matched: false, state }), timeoutMs);
    if (signal?.aborted) { abort(); return; }
    signal?.addEventListener('abort', abort, { once: true });
    try {
      unsubscribe = subscribe?.(() => { queueMicrotask(evaluate); });
      if (unsubscribe !== undefined && typeof unsubscribe !== 'function') {
        throw new TypeError('GUI状態待機の購読解除が不正です。');
      }
      void evaluate();
    } catch (error) {
      finish(null, error);
    }
  });
}
