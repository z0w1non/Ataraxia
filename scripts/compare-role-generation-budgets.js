import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { compareDevelopmentWorkTrials } from './development-work-measurement.js';

const fields = ['role', 'model_sha256', 'input_sha256', 'settings_sha256', 'seed', 'max_generated_tokens'];
const metrics = ['elapsed_ms', 'retries', 'measured_input_tokens', 'measured_generated_tokens'];

// 設定指紋は生成上限を除いた設定から作成する。比較結果は設定変更を許可しない。
export function compareRoleGenerationBudgets(input) {
  const { baseline, candidate } = input ?? {};
  const valid = (conditions) => conditions && Object.keys(conditions).length === fields.length
    && /^[A-Za-z][A-Za-z0-9_-]{0,31}$/u.test(conditions.role ?? '')
    && ['model_sha256', 'input_sha256', 'settings_sha256'].every((key) => /^[a-f0-9]{64}$/u.test(conditions[key] ?? ''))
    && Number.isSafeInteger(conditions.seed) && conditions.seed >= 0
    && Number.isSafeInteger(conditions.max_generated_tokens) && conditions.max_generated_tokens > 0;
  if (!valid(baseline?.conditions) || !valid(candidate?.conditions)
      || fields.filter((key) => key !== 'max_generated_tokens').some((key) => baseline.conditions[key] !== candidate.conditions[key])) {
    return { status: 'incomparable', settings_change_authorized: false };
  }
  const comparison = compareDevelopmentWorkTrials({ baseline_trials: baseline.trials, candidate_trials: candidate.trials });
  if (comparison.status !== 'comparable') return { status: comparison.status, settings_change_authorized: false, comparison };
  for (const group of [baseline, candidate]) {
    if (group.trials.flat().some((record) => record.metrics.measured_generated_tokens > group.conditions.max_generated_tokens)) {
      return { status: 'incomparable', settings_change_authorized: false };
    }
  }
  const records = [...baseline.trials, ...candidate.trials].flat();
  const missing = records.some((record) => record.checks.quality !== true || record.checks.safety !== true
    || metrics.some((key) => typeof record.metrics[key] !== 'number' || !Number.isFinite(record.metrics[key]) || record.metrics[key] < 0));
  return { status: missing ? 'incomplete' : 'reviewable', settings_change_authorized: false, comparison };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    let input = '';
    for await (const chunk of process.stdin) {
      input += chunk.toString('utf8');
      if (input.length > 1_048_576) throw new RangeError('入力上限を超えています。');
    }
    const result = compareRoleGenerationBudgets(JSON.parse(input));
    process.stdout.write(`${JSON.stringify(result)}\n`);
    if (result.status !== 'reviewable') process.exitCode = 2;
  } catch { process.stderr.write('比較記録を読み取れません。\n'); process.exitCode = 2; }
}
