import { randomUUID } from 'node:crypto';
import { lstat, mkdir, realpath, readFile, writeFile } from 'node:fs/promises';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const metricNames = ['elapsed_ms', 'tool_calls', 'output_bytes', 'retries', 'measured_input_tokens', 'measured_generated_tokens'];
const usageSources = new Set(['goal_tokens', 'account_quota']);
const isNumber = (value) => typeof value === 'number' && Number.isFinite(value) && value >= 0;
const isLabel = (value) => typeof value === 'string' && /^[a-z\d][a-z\d._:-]{0,119}$/iu.test(value);

// 利用枠はアカウント共有の期間集計として扱い、個別作業への帰属は行わない。
export function measureAccountQuotaChange(before, after) {
  const valid = (sample) => sample && isNumber(sample.used_percent) && sample.used_percent <= 100
    && Number.isSafeInteger(sample.window_minutes) && sample.window_minutes > 0
    && Number.isSafeInteger(sample.resets_at) && sample.resets_at > 0;
  if (!valid(before) || !valid(after) || before.window_minutes !== after.window_minutes
      || before.resets_at !== after.resets_at || after.used_percent < before.used_percent) {
    return { status: 'unavailable', percentage_points: null, scope: 'shared-account' };
  }
  return { status: 'observed', percentage_points: after.used_percent - before.used_percent, scope: 'shared-account' };
}

// 作業側が観測した数値イベントだけを受け付ける。本文やコマンドは記録しない。
export function summarizeDevelopmentWorkEvents({ case_id, conditions, events }) {
  if (!isLabel(case_id) || !isLabel(conditions) || !Array.isArray(events) || events.length < 2) {
    throw new TypeError('作業イベントの識別子または件数が不正です。');
  }
  const fields = {
    start: ['type', 'at_ms', 'goal', 'quota'], finish: ['type', 'at_ms', 'goal', 'quota'],
    tool: ['type', 'at_ms', 'output_bytes'], retry: ['type', 'at_ms'], check: ['type', 'at_ms', 'id', 'passed'],
  };
  const ownFields = (value, allowed) => value && typeof value === 'object' && !Array.isArray(value)
    && Object.keys(value).every((key) => allowed.includes(key));
  const integer = (value) => Number.isSafeInteger(value) && value >= 0;
  const validGoal = (goal) => goal == null || ownFields(goal, ['scope', 'tokens'])
    && isLabel(goal.scope) && integer(goal.tokens);
  const validQuota = (quota) => quota == null || ownFields(quota, ['used_percent', 'window_minutes', 'resets_at'])
    && isNumber(quota.used_percent) && quota.used_percent <= 100
    && integer(quota.window_minutes) && quota.window_minutes > 0 && integer(quota.resets_at) && quota.resets_at > 0;
  let previous = -1, tools = 0, bytes = 0, bytesKnown = true, retries = 0;
  const checks = new Map(), attempts = new Map();
  for (const [index, event] of events.entries()) {
    if (!event || !Object.hasOwn(fields, event.type) || !ownFields(event, fields[event.type])
        || !integer(event.at_ms) || event.at_ms < previous
        || (index === 0) !== (event.type === 'start') || (index === events.length - 1) !== (event.type === 'finish')
        || !validGoal(event.goal) || !validQuota(event.quota)) throw new TypeError('作業イベントが不正です。');
    previous = event.at_ms;
    if (event.type === 'tool') {
      if (event.output_bytes != null && !integer(event.output_bytes)) throw new TypeError('出力量が不正です。');
      tools++;
      if (event.output_bytes == null) bytesKnown = false;
      else bytes += event.output_bytes;
    } else if (event.type === 'retry') retries++;
    else if (event.type === 'check') {
      if (!isLabel(event.id) || typeof event.passed !== 'boolean') throw new TypeError('検証イベントが不正です。');
      checks.set(event.id, event.passed);
      attempts.set(event.id, (attempts.get(event.id) ?? 0) + 1);
    }
  }
  const start = events[0], finish = events.at(-1);
  const usage = start.goal && finish.goal && start.goal.scope === finish.goal.scope && finish.goal.tokens >= start.goal.tokens
    ? { source: 'goal_tokens', value: finish.goal.tokens - start.goal.tokens } : null;
  return { record: { case_id, conditions, checks: Object.fromEntries(checks),
    metrics: { elapsed_ms: finish.at_ms - start.at_ms, tool_calls: tools, output_bytes: bytesKnown ? bytes : null, retries },
    usage }, quota: measureAccountQuotaChange(start.quota, finish.quota), check_attempts: Object.fromEntries(attempts) };
}

// 所有領域に集計結果のみを新規保存する。既存記録は上書き・削除しない。
export async function saveDevelopmentWorkReport(root, input) {
  const report = summarizeDevelopmentWorkEvents(input);
  const base = await realpath(resolve(root));
  const runtime = join(base, 'runtime');
  const directory = join(runtime, 'development-work');
  const owner = 'ataraxia-development-work-v1';
  const reparse = (info) => info.isSymbolicLink() || (typeof info.attributes === 'number' && Boolean(info.attributes & 0x400));
  const ensureDirectory = async (target) => {
    let created = false;
    try { await mkdir(target); created = true; } catch (error) { if (error.code !== 'EEXIST') throw error; }
    const info = await lstat(target);
    if (!info.isDirectory() || reparse(info) || relative(target, await realpath(target)) !== '') {
      throw new Error('測定記録先の実パスが不正です。');
    }
    return created;
  };
  await ensureDirectory(runtime);
  const created = await ensureDirectory(directory);
  const marker = join(directory, '.owner');
  if (created) await writeFile(marker, owner, { flag: 'wx' });
  const info = await lstat(marker);
  if (!info.isFile() || reparse(info) || info.nlink !== 1 || await readFile(marker, 'utf8') !== owner) {
    throw new Error('測定記録の所有マーカーが一致しません。');
  }
  const id = randomUUID();
  await writeFile(join(directory, id + '.json'), JSON.stringify({ schema_version: 1, id,
    recorded_at: new Date().toISOString(), report }) + '\n', { flag: 'wx' });
  return { id, report };
}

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
    if (record.usage != null && (!usageSources.has(record.usage.source) || !isNumber(record.usage.value)
        || (record.usage.source === 'account_quota' && record.usage.value > 100))) {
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

// 公式の累積値と共有枠は個別作業への帰属を証明しない。
function usageScope(source) {
  return { source, scope: source === 'goal_tokens' ? 'shared-thread' : 'shared-account', attributable_to_case: false };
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
      ? { ...usageScope(a.usage.source), ...difference(a.usage.value, b.usage.value) } : null };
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
    usage: usage ? { ...usageScope(source), ...usage } : null };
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
    const args = process.argv.slice(2);
    if (args.length > 1 || (args.length && !['--events', '--record'].includes(args[0]))) {
      throw new TypeError('指定できる引数は --events または --record です。');
    }
    const result = args[0] === '--record' ? await saveDevelopmentWorkReport(fileURLToPath(new URL('../', import.meta.url)), data)
      : args[0] === '--events' ? summarizeDevelopmentWorkEvents(data)
      : Object.hasOwn(data, 'baseline_trials') || Object.hasOwn(data, 'candidate_trials')
        ? compareDevelopmentWorkTrials(data) : compareDevelopmentWorkRecords(data);
    process.stdout.write(JSON.stringify(result) + '\n');
    process.exitCode = args.length || result.status === 'comparable' ? 0 : 2;
  } catch (error) {
    process.stderr.write(error.message + '\n');
    process.exitCode = 2;
  }
}
