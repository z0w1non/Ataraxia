import { summarizeDurations } from './test-performance-observation.js';

export function createLegacySessionViewSource(source) {
  const remove = [
    "import { createReactTextRenderer } from './react-text-renderer.js';",
    'const selectedSessionView = createReactTextRenderer(selectedSessionStatus, reactRuntime);',
    'selectedSessionView.update(selectedSessionStatus.textContent);',
    "window.addEventListener('pagehide', () => selectedSessionView.dispose(), { once: true });",
  ];
  for (const line of remove) {
    if (source.split(line).length !== 2) throw new Error('旧描画の比較元が想定と異なります。');
    source = source.replace(line, '');
  }
  source = source.replace(/selectedSessionView\.update\((formatUi\x60[^\r\n]*\x60|translate\('[^'\r\n]*'\))\);/gu,
    'selectedSessionStatus.textContent = $1;');
  if (source.includes('selectedSessionView')) throw new Error('旧描画への変換に未対応の更新があります。');
  return source;
}

// 許容幅は測定前に固定する。外部負荷や欠測がある場合は採否を保留する。
export function assessReactMigration(samples) {
  const hold = (reason) => ({ status: 'hold', reason });
  const metrics = ['startup_ms', 'switch_ms', 'render_ms', 'memory_kb'];
  if (!Array.isArray(samples) || samples.length < 6 || samples.length % 2) return hold('incomplete');
  const conditions = samples[0]?.conditions;
  if (!conditions || !Number.isSafeInteger(conditions.width) || conditions.width <= 0
      || !Number.isSafeInteger(conditions.height) || conditions.height <= 0
      || typeof conditions.language !== 'string' || !conditions.language
      || !['light', 'dark'].includes(conditions.theme) || conditions.history !== 30) return hold('conditions');
  for (let i = 0; i < samples.length; i += 2) {
    const pair = samples.slice(i, i + 2);
    const round = i / 2 + 1;
    const order = round % 2 ? ['legacy', 'react'] : ['react', 'legacy'];
    if (pair.some((sample, index) => sample.round !== round || sample.mode !== order[index] || sample.measurement_kind !== 'style-layout'
        || JSON.stringify(sample.conditions) !== JSON.stringify(conditions)
        || sample.passed !== true || metrics.some((key) => !Number.isFinite(sample[key]) || sample[key] <= 0)
        || !Number.isFinite(sample.busy) || sample.busy < 0 || sample.busy > 0.85)) return hold('invalid-or-noisy');
  }
  const busy = samples.map((sample) => sample.busy);
  if (Math.max(...busy) - Math.min(...busy) > 0.25) return hold('variable-load');
  const summaries = Object.fromEntries(metrics.map((key) => [key, Object.fromEntries(['legacy', 'react'].map((mode) =>
    [mode, summarizeDurations(samples.filter((sample) => sample.mode === mode).map((sample) => sample[key]))]))]));
  const regressions = metrics.filter((key) => {
    const { legacy, react } = summaries[key];
    return react.p50 > (key === 'memory_kb' ? legacy.p50 * 1.2 + 16384 : legacy.p50 * 1.25 + 10);
  });
  return { status: regressions.length ? 'retain' : 'pass', regressions, metrics: summaries };
}
