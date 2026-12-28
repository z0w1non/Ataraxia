import { compareMediaExecutionVariants } from '../src/domain/media-execution-comparison.js';

// 全体資源の上限観測を使用する。欠測や機器の変更がある場合は推奨しない。
export function assessMediaMemoryComparison(records, limits) {
  if (!Array.isArray(records) || records.length > 6) throw new TypeError('Invalid memory comparison records.');
  const modes = ['automatic', 'low_memory'];
  const variants = modes.map(mode => ({ id: mode, kind: mode === 'automatic' ? 'baseline' : 'cpu_offload', trials: [] }));
  const seen = new Set();
  for (const record of records) {
    if (!record || !modes.includes(record.mode) || !Number.isInteger(record.round) || record.round < 0 || record.round > 2
        || typeof record.workload !== 'string' || !record.workload || typeof record.device !== 'string' || !record.device
        || !['complete', 'failed', 'interrupted'].includes(record.status)
        || !['pass', 'fail', 'unknown'].includes(record.quality)
        || ![record.elapsedMs, record.ramBytes, record.vramBytes].every(value => Number.isSafeInteger(value) && value >= 0)) {
      throw new TypeError('Invalid memory comparison observation.');
    }
    const key = record.mode + ':' + record.round;
    if (seen.has(key)) throw new TypeError('Duplicate memory comparison observation.');
    seen.add(key);
    variants[modes.indexOf(record.mode)].trials.push({ ...record, workload: JSON.stringify([record.workload, record.device]) });
  }
  // 比較器は基準の観測が存在する場合に使う。欠測を成功に変換しない。
  if (!variants[0].trials.length) return { results: [], recommendedId: null, reason: 'missing_baseline' };
  return compareMediaExecutionVariants(variants, limits);
}
