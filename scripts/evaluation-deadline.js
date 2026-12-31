// 休止・復帰などでタイマー通知が遅れても、次の処理前に実時刻の期限を確認する。
export function createEvaluationWindow(parent, durationMs, { now = Date.now, timeout = AbortSignal.timeout } = {}) {
  if (!(parent instanceof AbortSignal) || !Number.isSafeInteger(durationMs) || durationMs < 1 || durationMs > 2_147_483_647) {
    throw new TypeError('A parent signal and valid duration are required.');
  }
  const deadline = now() + durationMs, controller = new AbortController();
  const signal = AbortSignal.any([parent, controller.signal, timeout(durationMs)]);
  const check = () => {
    if (now() >= deadline && !controller.signal.aborted) {
      controller.abort(new DOMException('Evaluation time limit reached.', 'TimeoutError'));
    }
    signal.throwIfAborted();
  };
  return { signal, check };
}
