import { summarizeDurations } from '../tests-node/test-infrastructure/test-performance-observation.js';

const metrics = ['startup_ms', 'css_update_ms', 'js_update_ms', 'build_ms'];
const gatesRequired = ['offline_start', 'communication_restricted', 'public_scope_restricted'];

// 同一条件で交互順に逐次実行した比較と、配布・公開境界の確認を分けて判定する。
export function assessViteTrial({ trials, gates } = {}) {
  const hold = (reason) => ({ status: 'hold', reason });
  if (gatesRequired.some((key) => gates?.[key] === false)) return { status: 'retain', reason: 'boundary-failed' };
  if (gatesRequired.some((key) => gates?.[key] !== true)) return hold('boundary-unverified');
  if (!Array.isArray(trials) || trials.length < 6 || trials.length % 2) return hold('incomplete');
  const conditions = trials[0]?.conditions_sha256;
  if (typeof conditions !== 'string' || !/^[a-f0-9]{64}$/u.test(conditions)
      || trials.some((trial) => trial?.conditions_sha256 !== conditions || trial.passed !== true
        || metrics.some((key) => !Number.isFinite(trial[key]) || trial[key] <= 0)
        || ['baseline_busy_fraction', 'system_busy_fraction', 'post_busy_fraction'].some((key) =>
          !Number.isFinite(trial[key]) || trial[key] < 0 || trial[key] > 0.85))) return hold('invalid-or-noisy');
  const ambient = trials.flatMap((trial) => [trial.baseline_busy_fraction, trial.post_busy_fraction]);
  if (Math.max(...ambient) - Math.min(...ambient) > 0.25) return hold('variable-load');
  let previousFirst;
  for (let index = 0; index < trials.length; index += 2) {
    const pair = trials.slice(index, index + 2);
    if (pair.some((trial) => trial.round !== index / 2 + 1)
        || new Set(pair.map((trial) => trial.mode)).size !== 2
        || pair.some((trial) => !['current', 'vite'].includes(trial.mode))) return hold('invalid-order');
    if (pair[0].mode === previousFirst) return hold('unbalanced-order');
    previousFirst = pair[0].mode;
  }
  const summaries = Object.fromEntries(metrics.map((key) => [key, Object.fromEntries(['current', 'vite'].map((mode) =>
    [mode, summarizeDurations(trials.filter((trial) => trial.mode === mode).map((trial) => trial[key]))]))]));
  const faster = ['css_update_ms', 'js_update_ms'].every((key) => summaries[key].vite.p50 < summaries[key].current.p50);
  return { status: faster ? 'adopt' : 'retain', reason: faster ? 'updates-faster' : 'updates-not-faster', metrics: summaries };
}
