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
// DOMの変更通知で同期的な表示条件を確認する。期限到達時は未達を返す。
export function waitForGuiDomState(predicate, { root = globalThis.document?.documentElement,
  Observer = globalThis.MutationObserver, timeoutMs = 5000, attributeFilter, characterData = true } = {}) {
  if (typeof predicate !== 'function' || !root || typeof Observer !== 'function'
      || !Number.isSafeInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 2 ** 31 - 1
      || typeof characterData !== 'boolean'
      || attributeFilter !== undefined && (!Array.isArray(attributeFilter) || !attributeFilter.length
        || attributeFilter.some((name) => typeof name !== 'string' || !name))) {
    throw new TypeError('GUIのDOM状態待機の引数が不正です。');
  }
  return new Promise((resolve, reject) => {
    let observer, deadline, finished = false;
    const finish = (matched, error) => {
      if (finished) return;
      finished = true;
      clearTimeout(deadline);
      observer?.disconnect();
      if (error) reject(error);
      else resolve(matched);
    };
    const check = () => {
      try {
        const state = predicate();
        if (state && typeof state.then === 'function') {
          Promise.resolve(state).catch(() => {});
          throw new TypeError('GUIのDOM状態条件は同期的に評価してください。');
        }
        if (state) finish(true);
      }
      catch (error) { finish(false, error); }
    };
    try {
      observer = new Observer(check);
      deadline = setTimeout(() => finish(false), timeoutMs);
      observer.observe(root, { subtree: true, childList: true, attributes: true, characterData,
        ...(attributeFilter ? { attributeFilter } : {}) });
      check();
    } catch (error) { finish(false, error); }
  });
}
