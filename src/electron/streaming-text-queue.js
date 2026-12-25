// 受信境界を表示境界に使わず、最後の書記素は次の受信まで保留する。
export function createStreamingTextQueue({ render, intervalMs = 20, enabled = () => true,
  schedule = setTimeout, cancel = clearTimeout } = {}) {
  if (typeof render !== 'function' || !Number.isSafeInteger(intervalMs) || intervalMs < 10 || intervalMs > 100
      || typeof enabled !== 'function' || typeof schedule !== 'function' || typeof cancel !== 'function') {
    throw new TypeError('Streaming text queue options are invalid.');
  }
  const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
  let source = '', displayed = '', segments = [], cursor = 0, timer, disposed = false;
  const clear = () => { if (timer !== undefined) cancel(timer); timer = undefined; };
  const tick = () => {
    timer = undefined;
    if (disposed) return;
    if (!enabled()) { displayed = source; cursor = segments.length; render(displayed, false); return; }
    const available = Math.max(0, segments.length - 1 - cursor);
    if (!available) return;
    const count = Math.min(available, Math.max(1, Math.ceil(available / 16)));
    const last = segments[cursor + count - 1];
    cursor += count;
    displayed = source.slice(0, last.index + last.segment.length);
    render(displayed, true);
    if (count < available) timer = schedule(tick, intervalMs);
  };
  return Object.freeze({
    update(text) {
      if (disposed || typeof text !== 'string') return;
      if (!text.startsWith(source)) { clear(); displayed = ''; cursor = 0; }
      source = text;
      segments = [...segmenter.segment(source)];
      cursor = segments.findIndex((part) => part.index + part.segment.length > displayed.length);
      if (cursor < 0) cursor = segments.length;
      if (!enabled()) { clear(); displayed = source; cursor = segments.length; render(displayed, false); }
      else if (timer === undefined) timer = schedule(tick, intervalMs);
    },
    finish() { if (disposed) return; clear(); displayed = source; render(displayed, false); },
    dispose() { disposed = true; clear(); },
  });
}
