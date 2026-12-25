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
    const systemKeys = ['system_total_us', 'system_busy_us'];
    const hasSystem = systemKeys.some((key) => Object.hasOwn(entry, key));
    const validSystem = systemKeys.every((key) => entry[key] === null)
      || systemKeys.every((key) => Number.isSafeInteger(entry[key]) && entry[key] >= 0)
        && entry.system_busy_us <= entry.system_total_us;
    if (hasSystem && !validSystem || !Number.isSafeInteger(entry.exit_code) || metrics.some((key) =>
      !Number.isSafeInteger(entry[key]) || entry[key] < 0) || entry.samples < 1) return null;
    return entry;
  } catch { return null; }
}

// Job 外の CPU 使用量の概算。OS・計測器の負荷も含み、個別プロセスには帰属できない。
export function estimateExternalCpuFraction(profile) {
  const { system_total_us: total, system_busy_us: busy, cpu_us: job } = profile ?? {};
  if (![total, busy, job].every((value) => Number.isSafeInteger(value) && value >= 0)
      || total === 0 || busy > total || job > busy) return null;
  return (busy - job) / total;
}

// 両側のログに同じ逐次実行記録がある場合だけ交互測定として扱う。
export function validateResourcePairing(baseline, current) {
  const a = baseline.pairing, b = current.pairing;
  if (!a || !b || a.side !== 'baseline' || b.side !== 'current'
      || typeof a.session_id !== 'string' || !/^[a-f0-9-]{36}$/u.test(a.session_id)
      || a.session_id !== b.session_id || JSON.stringify(a.events) !== JSON.stringify(b.events)
      || a.sources?.baseline !== baseline.context.source_sha256 || b.sources?.current !== current.context.source_sha256
      || JSON.stringify(a.sources) !== JSON.stringify(b.sources)
      || baseline.profiles.length !== current.profiles.length || !Array.isArray(a.events)
      || a.events.length !== 2 * (baseline.profiles.length + 1)) return false;
  let end = -1;
  for (let run = 0; run <= baseline.profiles.length; run++) {
    const order = run === 0 || run % 2 === 1 ? ['baseline', 'current'] : ['current', 'baseline'];
    for (let offset = 0; offset < 2; offset++) {
      const event = a.events[run * 2 + offset];
      if (event?.side !== order[offset] || event.run !== run || event.warmup !== (run === 0)
          || !Number.isFinite(event.start_ms) || !Number.isFinite(event.end_ms)
          || event.start_ms < 0 || event.start_ms < end || event.end_ms < event.start_ms) return false;
      end = event.end_ms;
    }
  }
  return true;
}

export function summarizeResourceProfiles(profiles) {
  const passed = profiles.filter((entry) => entry?.exit_code === 0
    && metrics.every((key) => Number.isSafeInteger(entry[key]) && entry[key] >= 0) && entry.samples > 0);
  const external = passed.map(estimateExternalCpuFraction).filter((value) => value !== null);
  return { count: passed.length, external_cpu_fraction: { ...summarizeDurations(external),
    missing: passed.length - external.length }, metrics: Object.fromEntries(metrics.map((key) => {
    const values = passed.map((entry) => entry[key]);
    return [key, { ...summarizeDurations(values), min: values.length ? Math.min(...values) : null }];
  })) };
}
