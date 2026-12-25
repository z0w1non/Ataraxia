// GUIの観測状態を即時に確認し、通知または間隔を置いた再読取で待つ。
export function waitForGuiSmokeState(read, predicate, {
  timeoutMs = 3000, intervalMs = 25, subscribe, signal, trace = globalThis.__ataraxiaGuiWaitTrace?.begin(),
} = {}) {
  if (typeof read !== 'function' || typeof predicate !== 'function'
    || (subscribe !== undefined && typeof subscribe !== 'function')
    || !Number.isSafeInteger(timeoutMs) || timeoutMs < 0 || timeoutMs > 2 ** 31 - 1
    || (intervalMs === null ? typeof subscribe !== 'function' : !Number.isSafeInteger(intervalMs) || intervalMs < 1 || intervalMs > 2 ** 31 - 1)) {
    throw new TypeError('GUI状態待機の引数が不正です。');
  }
  return new Promise((resolve, reject) => {
    let state, poll, unsubscribe, finished = false, reading = false, pending = false, evaluated = false;
    const finish = (result, error, cancelled = false) => {
      if (finished) return;
      finished = true;
      clearTimeout(deadline);
      clearTimeout(poll);
      signal?.removeEventListener('abort', abort);
      try { unsubscribe?.(); } catch (cleanupError) { error ??= cleanupError; }
      if (error) { if (!cancelled) trace?.('error'); reject(error); }
      else resolve(result);
    };
    const abort = () => { trace?.('aborted'); finish(null, signal.reason ?? new DOMException('取消', 'AbortError'), true); };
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
          const matched = Boolean(predicate(state));
          trace?.(evaluated ? (matched ? 'reevaluated-match' : 'reevaluated-miss')
            : (matched ? 'initial-match' : 'initial-miss'));
          evaluated = true;
          if (matched) { finish({ matched: true, state }); return; }
        } while (pending && !finished);
      } catch (error) {
        finish(null, error);
      } finally {
        reading = false;
      }
      if (!finished && intervalMs !== null) poll = setTimeout(evaluate, intervalMs);
    };
    const deadline = setTimeout(() => { trace?.('timeout'); finish({ matched: false, state }); }, timeoutMs);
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

// 真偽値を返す操作待機はDOM通知を利用し、通知されない状態には再読取を残す。
export function createGuiSmokeBooleanWait(waitForState, { root = globalThis.document?.documentElement,
  Observer = globalThis.MutationObserver } = {}) {
  return async (predicate, timeoutMs = 6000) => {
    const trace = globalThis.__ataraxiaGuiWaitTrace?.begin();
    const subscribe = root && typeof Observer === 'function' ? (notify) => {
      const observer = new Observer(notify);
      try { observer.observe(root, { subtree: true, childList: true, attributes: true, characterData: true }); }
      catch (error) { observer.disconnect(); throw error; }
      return () => observer.disconnect();
    } : undefined;
    const result = await waitForState(predicate, Boolean, { timeoutMs, intervalMs: 100, subscribe, trace });
    return result.matched;
  };
}

// DOM通知で再評価し、通知されない保存状態も低頻度で再取得する。
export function createGuiObservedWait(waitForState, { root = globalThis.document?.documentElement,
  Observer = globalThis.MutationObserver } = {}) {
  return async (predicate, { timeoutMs = 8000, message = 'GUI状態待機の期限を超えました。' } = {}) => {
    const trace = globalThis.__ataraxiaGuiWaitTrace?.begin();
    const subscribe = root && typeof Observer === 'function' ? (notify) => {
      const observer = new Observer(notify);
      const events = ['input', 'change', 'toggle', 'focusin'];
      const subscribed = [];
      const close = () => {
        observer.disconnect();
        for (const event of subscribed) root.removeEventListener?.(event, notify, true);
      };
      try {
        observer.observe(root, { subtree: true, childList: true, attributes: true, characterData: true });
        for (const event of events) {
          if (!root.addEventListener) break;
          root.addEventListener(event, notify, true);
          subscribed.push(event);
        }
      } catch (error) { close(); throw error; }
      return close;
    } : undefined;
    const result = await waitForState(predicate, Boolean, { timeoutMs, intervalMs: 250, subscribe, trace });
    if (!result.matched) throw new Error(message);
    return result.state;
  };
}
// DOMの変更通知で同期的な表示条件を確認する。期限到達時は未達を返す。
export function waitForGuiDomState(predicate, { root = globalThis.document?.documentElement,
  Observer = globalThis.MutationObserver, timeoutMs = 5000, attributeFilter, characterData = true, events = [],
  trace = globalThis.__ataraxiaGuiWaitTrace?.begin() } = {}) {
  if (typeof predicate !== 'function' || !root || typeof Observer !== 'function'
      || !Number.isSafeInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 2 ** 31 - 1
      || typeof characterData !== 'boolean'
      || !Array.isArray(events) || events.some((event) => typeof event !== 'string' || !event)
      || new Set(events).size !== events.length || events.length && (typeof root.addEventListener !== 'function'
        || typeof root.removeEventListener !== 'function')
      || attributeFilter !== undefined && (!Array.isArray(attributeFilter) || !attributeFilter.length
        || attributeFilter.some((name) => typeof name !== 'string' || !name))) {
    throw new TypeError('GUIのDOM状態待機の引数が不正です。');
  }
  return new Promise((resolve, reject) => {
    let observer, deadline, finished = false, evaluated = false;
    const subscribed = [];
    const finish = (matched, error) => {
      if (finished) return;
      finished = true;
      clearTimeout(deadline);
      observer?.disconnect();
      for (const event of subscribed) root.removeEventListener(event, check, { capture: true });
      if (error) { trace?.('error'); reject(error); }
      else resolve(matched);
    };
    const check = () => {
      if (finished) return;
      try {
        const state = predicate();
        if (state && typeof state.then === 'function') {
          Promise.resolve(state).catch(() => {});
          throw new TypeError('GUIのDOM状態条件は同期的に評価してください。');
        }
        trace?.(evaluated ? (state ? 'reevaluated-match' : 'reevaluated-miss')
          : (state ? 'initial-match' : 'initial-miss'));
        evaluated = true;
        if (state) finish(true);
      }
      catch (error) { finish(false, error); }
    };
    try {
      observer = new Observer(check);
      deadline = setTimeout(() => { trace?.('timeout'); finish(false); }, timeoutMs);
      observer.observe(root, { subtree: true, childList: true, attributes: true, characterData,
        ...(attributeFilter ? { attributeFilter } : {}) });
      for (const event of events) {
        root.addEventListener(event, check, { capture: true });
        subscribed.push(event);
      }
      check();
    } catch (error) { finish(false, error); }
  });
}
