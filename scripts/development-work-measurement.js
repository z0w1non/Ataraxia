import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const metricNames = ['elapsed_ms', 'tool_calls', 'output_bytes', 'retries'];
const usageSources = new Set(['goal_tokens', 'account_quota']);
const isNumber = (value) => typeof value === 'number' && Number.isFinite(value) && value >= 0;
const isLabel = (value) => typeof value === 'string' && /^[a-z\d][a-z\d._:-]{0,119}$/iu.test(value);

function indexRecords(records) {
  if (!Array.isArray(records)) throw new TypeError('測定記録は配列にしてください。');
  const index = new Map();
  for (const record of records) {
    if (!record || !isLabel(record.case_id) || !isLabel(record.conditions) || index.has(record.case_id)) {
      throw new TypeError('ケースIDまたは条件が不正か重複しています。');
    }
    const checks = record.checks;
    if (!checks || Array.isArray(checks) || typeof checks !== 'object' || !Object.keys(checks).length
        || Object.entries(checks).some(([key, value]) => !isLabel(key) || typeof value !== 'boolean')) {
      throw new TypeError('検証結果が不正です。');
    }
    if (!record.metrics || metricNames.some((key) => record.metrics[key] != null && !isNumber(record.metrics[key]))) {
      throw new TypeError('測定値が不正です。');
    }
    if (record.usage != null && (!usageSources.has(record.usage.source) || !isNumber(record.usage.value))) {
      throw new TypeError('利用量の出典または値が不正です。');
    }
    index.set(record.case_id, record);
  }
  return index;
}

function difference(before, after) {
  if (before == null || after == null) return null;
  return { baseline: before, candidate: after, change: after - before,
    change_percent: before === 0 ? null : 100 * (after - before) / before };
}

export function compareDevelopmentWorkRecords({ baseline, candidate }) {
  const before = indexRecords(baseline);
  const after = indexRecords(candidate);
  const ids = [...new Set([...before.keys(), ...after.keys()])].sort();
  const cases = ids.map((id) => {
    const a = before.get(id);
    const b = after.get(id);
    const checks = (record) => Object.keys(record.checks).sort();
    const reason = !a || !b ? '記録不足' : a.conditions !== b.conditions ? '条件不一致'
      : JSON.stringify(checks(a)) !== JSON.stringify(checks(b)) ? '検証範囲不一致'
        : [...Object.values(a.checks), ...Object.values(b.checks)].some((value) => !value) ? '検証失敗' : null;
    if (reason) return { case_id: id, comparable: false, reason };
    return { case_id: id, comparable: true, metrics: Object.fromEntries(metricNames.map((key) =>
      [key, difference(a.metrics[key], b.metrics[key])])),
    usage: a.usage && b.usage && a.usage.source === b.usage.source
      ? { source: a.usage.source, ...difference(a.usage.value, b.usage.value) } : null };
  });
  return { status: cases.length && cases.every((item) => item.comparable) ? 'comparable' : 'incomparable', cases };
}

function distribution(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return { count: sorted.length, min: sorted[0],
    median: sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2,
    p90: sorted[Math.ceil(sorted.length * 0.9) - 1], max: sorted.at(-1) };
}

// 各試行の条件と検証範囲を照合し、欠測をゼロとして集計しない。
export function compareDevelopmentWorkTrials({ baseline_trials, candidate_trials }) {
  if (!Array.isArray(baseline_trials) || !Array.isArray(candidate_trials)) {
    throw new TypeError('反復測定は試行の配列にしてください。');
  }
  const before = baseline_trials.map(indexRecords);
  const after = candidate_trials.map(indexRecords);
  if (before.length < 3 || after.length < 3 || !before[0].size) {
    return { status: 'insufficient', cases: [] };
  }
  const reference = baseline_trials[0];
  for (const trial of [...baseline_trials, ...candidate_trials]) {
    if (compareDevelopmentWorkRecords({ baseline: reference, candidate: trial }).status !== 'comparable') {
      return { status: 'incomparable', cases: [] };
    }
  }
  const summarize = (a, b) => {
    if ([...a, ...b].some((value) => value == null)) return null;
    const baseline = distribution(a);
    const candidate = distribution(b);
    return { baseline, candidate, median_change: difference(baseline.median, candidate.median) };
  };
  const cases = [...before[0].keys()].sort().map((id) => {
    const a = before.map((trial) => trial.get(id));
    const b = after.map((trial) => trial.get(id));
    const sources = new Set([...a, ...b].map((record) => record.usage?.source));
    const source = sources.size === 1 ? [...sources][0] : null;
    const usage = source ? summarize(a.map((record) => record.usage.value), b.map((record) => record.usage.value)) : null;
    return { case_id: id, metrics: Object.fromEntries(metricNames.map((key) =>
      [key, summarize(a.map((record) => record.metrics[key]), b.map((record) => record.metrics[key]))])),
    usage: usage ? { source, ...usage } : null };
  });
  return { status: 'comparable', cases };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    let input = '';
    for await (const chunk of process.stdin) {
      input += chunk.toString('utf8');
      if (input.length > 1024 * 1024) throw new Error('入力が上限を超えました。');
    }
    const data = JSON.parse(input);
    const result = Object.hasOwn(data, 'baseline_trials') || Object.hasOwn(data, 'candidate_trials')
      ? compareDevelopmentWorkTrials(data) : compareDevelopmentWorkRecords(data);
    process.stdout.write(JSON.stringify(result) + '\n');
    process.exitCode = result.status === 'comparable' ? 0 : 2;
  } catch (error) {
    process.stderr.write(error.message + '\n');
    process.exitCode = 2;
  }
}
