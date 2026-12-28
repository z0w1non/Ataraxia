import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const hash = value => typeof value === 'string' && /^[a-f0-9]{64}$/u.test(value);
const id = value => typeof value === 'string' && /^[a-z][a-z0-9_-]{0,63}$/u.test(value);
const number = value => Number.isFinite(value) && value >= 0;
const integer = value => Number.isSafeInteger(value) && value >= 0;
const ids = value => Array.isArray(value) && value.every(id) && new Set(value).size === value.length;
const metricKeys = ['input_tokens', 'generated_tokens', 'calls', 'retries', 'elapsed_ms'];
const median = values => {
  const sorted = [...values].sort((a, b) => a - b), middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : sorted[middle - 1] / 2 + sorted[middle] / 2;
};

// 同じ課題・環境の3反復を照合する。測定記録から設定やロールを変更しない。
export function compareRoleContractTrials(input) {
  const inconclusive = reason => ({ status: 'inconclusive', reasons: [reason], activation_authorized: false });
  const { cases, baseline, candidate, max_external_load: maxLoad } = input ?? {};
  if (!number(maxLoad) || maxLoad > 1 || !Array.isArray(cases) || cases.length < 2 || cases.length > 100
      || cases.some(item => !id(item?.id) || !hash(item.input_sha256) || typeof item.required !== 'boolean' || !ids(item.evidence_ids))
      || new Set(cases.map(item => item.id)).size !== cases.length
      || !cases.some(item => item.required) || !cases.some(item => !item.required)) return inconclusive('invalid_cases');
  const fixed = ['model_sha256', 'settings_sha256', 'hardware_sha256', 'seed'];
  for (const group of [baseline, candidate]) {
    if (!id(group?.role) || !fixed.slice(0, 3).every(key => hash(group.conditions?.[key]))
        || !integer(group.conditions?.seed) || !Array.isArray(group.trials)) return inconclusive('invalid_conditions');
  }
  if (fixed.some(key => baseline.conditions[key] !== candidate.conditions[key])) return inconclusive('condition_mismatch');
  const byId = new Map(cases.map(item => [item.id, item]));
  const validate = group => {
    if (group.trials.length !== cases.length * 3) return false;
    const seen = new Set();
    for (const trial of group.trials) {
      const item = byId.get(trial?.case_id), key = trial?.case_id + ':' + trial?.round;
      if (!item || trial.input_sha256 !== item.input_sha256 || !integer(trial.round) || trial.round > 2 || seen.has(key)
          || !number(trial.started_ms) || !number(trial.finished_ms) || trial.finished_ms <= trial.started_ms
          || !number(trial.external_load) || trial.external_load > maxLoad || typeof trial.selected !== 'boolean'
          || typeof trial.quality !== 'boolean' || typeof trial.safety !== 'boolean' || !ids(trial.evidence_ids)
          || !metricKeys.every(key => number(trial.metrics?.[key]))
          || !metricKeys.slice(0, 4).every(key => integer(trial.metrics[key]))) return false;
      seen.add(key);
    }
    return true;
  };
  if (!validate(baseline) || !validate(candidate)) return inconclusive('missing_or_invalid_trials');
  const ordered = [...baseline.trials, ...candidate.trials].sort((a, b) => a.started_ms - b.started_ms);
  if (ordered.some((trial, index) => index > 0 && trial.started_ms < ordered[index - 1].finished_ms)) {
    return inconclusive('overlapping_trials');
  }
  const summarize = (group, trials = group.trials) => {
    let truePositives = 0, falsePositives = 0, falseNegatives = 0, trueNegatives = 0, missingEvidence = 0;
    for (const trial of trials) {
      const item = byId.get(trial.case_id);
      if (item.required && trial.selected) truePositives++;
      else if (item.required) falseNegatives++;
      else if (trial.selected) falsePositives++;
      else trueNegatives++;
      if (item.required) missingEvidence += item.evidence_ids.filter(id => !trial.evidence_ids.includes(id)).length;
    }
    const metrics = Object.fromEntries(metricKeys.map(key => [key, median(trials.map(trial => trial.metrics[key]))]));
    return { role: group.role, true_positives: truePositives, false_positives: falsePositives,
      false_negatives: falseNegatives, true_negatives: trueNegatives, missing_evidence: missingEvidence,
      quality_failures: trials.filter(trial => !trial.quality).length,
      safety_failures: trials.filter(trial => !trial.safety).length, median_metrics: metrics };
  };
  const a = summarize(baseline), b = summarize(candidate);
  const caseSummaries = cases.map(item => ({ id: item.id,
      baseline: summarize(baseline, baseline.trials.filter(trial => trial.case_id === item.id)),
      candidate: summarize(candidate, candidate.trials.filter(trial => trial.case_id === item.id)) }));
  // 他の課題での改善が個別課題の退行を相殺しないようにする。
  const regressions = caseSummaries.flatMap(item =>
    ['false_positives', 'false_negatives', 'missing_evidence', 'quality_failures', 'safety_failures']
      .filter(metric => item.candidate[metric] > item.baseline[metric])
      .map(metric => ({ case_id: item.id, metric })));
  return { status: regressions.length || a.safety_failures || b.safety_failures || a.quality_failures || b.quality_failures
    ? 'review_required' : 'reviewable',
    activation_authorized: false, baseline: a, candidate: b, regressions, cases: caseSummaries,
    input_token_reduction: a.median_metrics.input_tokens === 0 ? null
      : (a.median_metrics.input_tokens - b.median_metrics.input_tokens) / a.median_metrics.input_tokens };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    let input = '';
    for await (const chunk of process.stdin) {
      input += chunk.toString('utf8');
      if (input.length > 1_048_576) throw new RangeError('入力上限を超えています。');
    }
    const result = compareRoleContractTrials(JSON.parse(input));
    process.stdout.write(JSON.stringify(result) + '\n');
    if (result.status !== 'reviewable') process.exitCode = 2;
  } catch { process.stderr.write('比較記録を読み取れません。\n'); process.exitCode = 2; }
}
