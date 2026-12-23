import { summarizeDurations } from './test-performance-observation.js';
import { createHash } from 'node:crypto';

// 事前実行は記録するが、OSキャッシュの状態は外部の明示申告がある場合だけ区別する。
export function createResourceProfileContext(context, phase = 'after-warmup') {
  if (!context || !['first', 'after-warmup'].includes(phase)) throw new TypeError('資源計測の段階が不正です。');
  const declared = context.cache_state === 'warm' || phase === 'first' && context.cache_state === 'cold';
  return { ...context, cache_state: declared ? context.cache_state : 'unknown',
    observation_phase: phase, cache_state_source: declared ? 'declared' : 'unverified' };
}

export function resourceProfileFingerprint(sourceDigest, files) {
  const hash = createHash('sha256').update(sourceDigest).update('\\n');
  for (const [name, contents] of [...files].sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)) {
    hash.update(JSON.stringify([name, contents.length])).update('\\n').update(contents);
  }
  return hash.digest('hex');
}

const metrics = ['elapsed_ms', 'cpu_us', 'peak_working_set_bytes', 'read_bytes', 'write_bytes', 'read_ops', 'write_ops', 'samples'];

export function parseWindowsResourceProfile(output) {
  const lines = output.split(/\r?\n/u).filter((line) => line.startsWith('RESOURCE_PROFILE:'));
  if (lines.length !== 1) return null;
  try {
    const entry = JSON.parse(lines[0].slice('RESOURCE_PROFILE:'.length));
    if (!Number.isSafeInteger(entry.exit_code) || metrics.some((key) =>
      !Number.isSafeInteger(entry[key]) || entry[key] < 0) || entry.samples < 1) return null;
    return entry;
  } catch { return null; }
}

export function summarizeResourceProfiles(profiles) {
  const passed = profiles.filter((entry) => entry?.exit_code === 0
    && metrics.every((key) => Number.isSafeInteger(entry[key]) && entry[key] >= 0) && entry.samples > 0);
  return { count: passed.length, metrics: Object.fromEntries(metrics.map((key) => {
    const values = passed.map((entry) => entry[key]);
    return [key, { ...summarizeDurations(values), min: values.length ? Math.min(...values) : null }];
  })) };
}
