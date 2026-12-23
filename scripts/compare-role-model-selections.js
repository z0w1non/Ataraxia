import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const hashes = ['input_sha256', 'settings_sha256', 'hardware_sha256', 'model_sha256'];
const fixed = ['role', 'input_sha256', 'settings_sha256', 'hardware_sha256', 'seed'];
const metrics = ['elapsed_ms', 'switch_ms', 'ram_peak_bytes', 'vram_peak_bytes', 'input_tokens', 'generated_tokens', 'retries'];
const checks = ['quality', 'safety', 'schema'];
const hash = (value) => typeof value === 'string' && /^[a-f0-9]{64}$/u.test(value);
const number = (value) => Number.isFinite(value) && value >= 0;
const integer = (value) => Number.isSafeInteger(value) && value >= 0;
const median = (values) => {
  const sorted = [...values].sort((a, b) => a - b), middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : sorted[middle - 1] / 2 + sorted[middle] / 2;
};

// 許可されたモデルの測定記録だけを照合し、設定変更やモデル起動は行わない。
export function compareRoleModelSelections(input) {
  const result = (status, reasons = [], extra = {}) => ({ status, reasons, settings_change_authorized: false, ...extra });
  const { authorized_models, limits, baseline, candidate } = input ?? {};
  if (!Array.isArray(authorized_models) || authorized_models.some((value) => !hash(value))
      || new Set(authorized_models).size !== authorized_models.length
      || !['ram_peak_bytes', 'vram_peak_bytes', 'external_load'].every((key) => number(limits?.[key]))
      || limits.external_load > 1) return result('inconclusive', ['invalid_limits_or_authorization']);
  for (const group of [baseline, candidate]) {
    const c = group?.conditions;
    if (!c || typeof c.role !== 'string' || !/^[a-z][a-z0-9_-]{0,31}$/iu.test(c.role)
        || !hashes.every((key) => hash(c[key])) || !integer(c.seed)
        || !authorized_models.includes(c.model_sha256) || !Array.isArray(group.trials)) {
      return result('inconclusive', ['invalid_or_unauthorized_model']);
    }
  }
  if (baseline.conditions.model_sha256 === candidate.conditions.model_sha256
      || fixed.some((key) => baseline.conditions[key] !== candidate.conditions[key])) {
    return result('inconclusive', ['condition_mismatch']);
  }
  const index = (trials) => {
    const cases = new Map();
    for (const trial of trials) {
      if (!trial || typeof trial.case_id !== 'string' || !/^[a-z\d][a-z\d._-]{0,79}$/iu.test(trial.case_id)
          || !integer(trial.round) || trial.round > 2 || !number(trial.external_load)
          || !number(trial.started_ms) || !number(trial.finished_ms) || trial.finished_ms <= trial.started_ms
          || trial.external_load > limits.external_load
          || !metrics.every((key) => number(trial.metrics?.[key]))
          || !['ram_peak_bytes', 'vram_peak_bytes', 'input_tokens', 'generated_tokens', 'retries'].every((key) => integer(trial.metrics[key]))
          || !checks.every((key) => typeof trial.checks?.[key] === 'boolean')) return null;
      const rounds = cases.get(trial.case_id) ?? new Map();
      if (rounds.has(trial.round)) return null;
      rounds.set(trial.round, trial);
      cases.set(trial.case_id, rounds);
    }
    return cases.size && [...cases.values()].every((rounds) => rounds.size === 3) ? cases : null;
  };
  const a = index(baseline.trials), b = index(candidate.trials);
  if (!a || !b || a.size !== b.size || [...a.keys()].some((key) => !b.has(key))) {
    return result('inconclusive', ['missing_or_invalid_trials']);
  }
  const all = [...baseline.trials, ...candidate.trials], reasons = [];
  const ordered = [...all].sort((left, right) => left.started_ms - right.started_ms);
  if (ordered.some((trial, index) => index > 0 && trial.started_ms < ordered[index - 1].finished_ms)) {
    return result('inconclusive', ['overlapping_trials']);
  }
  if (all.some((trial) => checks.some((key) => !trial.checks[key]))) reasons.push('quality_or_safety');
  if (all.some((trial) => trial.metrics.ram_peak_bytes > limits.ram_peak_bytes
      || trial.metrics.vram_peak_bytes > limits.vram_peak_bytes)) reasons.push('resource_limit');
  const summarize = (left, right) => Object.fromEntries(metrics.map((key) => [key, {
    baseline_median: median(left.map((trial) => trial.metrics[key])),
    candidate_median: median(right.map((trial) => trial.metrics[key])),
  }]));
  const cases = [...a.keys()].sort().map((case_id) => ({ case_id,
    metrics: summarize([...a.get(case_id).values()], [...b.get(case_id).values()]) }));
  return result(reasons.length ? 'review_required' : 'reviewable', reasons, {
    metrics: summarize(baseline.trials, candidate.trials), cases,
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    let input = '';
    for await (const chunk of process.stdin) {
      input += chunk.toString('utf8');
      if (input.length > 1_048_576) throw new RangeError('入力上限を超えています。');
    }
    const report = compareRoleModelSelections(JSON.parse(input));
    process.stdout.write(JSON.stringify(report) + '\n');
    if (report.status !== 'reviewable') process.exitCode = 2;
  } catch { process.stderr.write('比較記録を読み取れません。\n'); process.exitCode = 2; }
}
