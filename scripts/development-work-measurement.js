import { randomUUID } from 'node:crypto';
import { cpus } from 'node:os';
import { lstat, mkdir, realpath, readFile, writeFile } from 'node:fs/promises';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const metricNames = ['elapsed_ms', 'tool_calls', 'output_bytes', 'retries', 'measured_input_tokens', 'measured_generated_tokens'];
const usageSources = new Set(['goal_tokens', 'account_quota']);
const isNumber = (value) => typeof value === 'number' && Number.isFinite(value) && value >= 0;
const isLabel = (value) => typeof value === 'string' && /^[a-z\d][a-z\d._:-]{0,119}$/iu.test(value);

// 公式Goal応答から識別子と累積量だけを取り出す。作業本文は保存しない。
export function extractGoalUsageSnapshot(response) {
  const goal = response?.goal;
  if (!goal || typeof goal.threadId !== 'string'
      || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu.test(goal.threadId)
      || !Number.isSafeInteger(goal.createdAt) || goal.createdAt < 1
      || !Number.isSafeInteger(goal.tokensUsed) || goal.tokensUsed < 0) return null;
  return { scope: `goal-${goal.threadId.toLowerCase()}-${goal.createdAt}`, tokens: goal.tokensUsed };
}

// プロセス名や入力本文を収集せず、OS全体のCPU累積値だけを取得する。
export function captureSystemLoadSnapshot(cpusToRead = cpus()) {
  if (!Array.isArray(cpusToRead) || !cpusToRead.length) return null;
  let idle = 0, total = 0;
  for (const cpu of cpusToRead) {
    const times = cpu?.times;
    if (!times || !Number.isSafeInteger(times.idle) || times.idle < 0
        || Object.values(times).some((value) => !Number.isSafeInteger(value) || value < 0)) return null;
    idle += times.idle;
    total += Object.values(times).reduce((sum, value) => sum + value, 0);
  }
  return Number.isSafeInteger(idle) && Number.isSafeInteger(total) && idle <= total
    ? { cpu_count: cpusToRead.length, idle, total } : null;
}

export function summarizeSystemLoadSnapshots(snapshots) {
  const samples = ['before_start', 'work_start', 'work_end', 'after_end'].map((key) => snapshots?.[key]);
  const valid = (sample) => sample && Number.isSafeInteger(sample.cpu_count) && sample.cpu_count > 0
    && Number.isSafeInteger(sample.idle) && sample.idle >= 0 && Number.isSafeInteger(sample.total) && sample.total >= sample.idle;
  if (samples.some((sample) => !valid(sample) || sample.cpu_count !== samples[0]?.cpu_count)) return null;
  const fractions = [];
  for (let index = 1; index < samples.length; index++) {
    const total = samples[index].total - samples[index - 1].total;
    const idle = samples[index].idle - samples[index - 1].idle;
    if (total <= 0 || idle < 0 || idle > total) return null;
    fractions.push((total - idle) / total);
  }
  return { before: fractions[0], during: fractions[1], after: fractions[2] };
}

// 公式応答の共有Codex枠から比較に必要な数値だけを取り出す。
export function extractCodexQuotaSnapshot(response) {
  if (!response || typeof response !== 'object') return null;
  if (response.isError === true) return null;
  if (Object.hasOwn(response, 'content')) {
    const content = response.content;
    if (!Array.isArray(content) || content.length !== 1 || content[0]?.type !== 'text'
        || typeof content[0].text !== 'string' || content[0].text.length > 1024 * 1024) return null;
    try { response = JSON.parse(content[0].text); } catch { return null; }
    if (!response || typeof response !== 'object' || response.isError === true || Object.hasOwn(response, 'content')) return null;
  }
  const limits = Object.hasOwn(response, 'rateLimitsByLimitId')
    ? response.rateLimitsByLimitId?.codex : response.rateLimits;
  const primary = limits?.primary;
  if (limits?.limitId !== 'codex' || !primary || !isNumber(primary.usedPercent) || primary.usedPercent > 100
      || !Number.isSafeInteger(primary.windowDurationMins) || primary.windowDurationMins <= 0
      || !Number.isSafeInteger(primary.resetsAt) || primary.resetsAt <= 0) return null;
  return { used_percent: primary.usedPercent, window_minutes: primary.windowDurationMins, resets_at: primary.resetsAt };
}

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
export function summarizeDevelopmentWorkEvents({ case_id, conditions, events, system_load_snapshots }) {
  if (!isLabel(case_id) || !isLabel(conditions) || !Array.isArray(events) || events.length < 2) {
    throw new TypeError('作業イベントの識別子または件数が不正です。');
  }
  const measuredLoad = system_load_snapshots === undefined ? undefined : summarizeSystemLoadSnapshots(system_load_snapshots);
  if (measuredLoad === null) throw new TypeError('全体負荷の累積観測が不足または不正です。');
  const fields = {
    start: ['type', 'at_ms', 'goal', 'quota'], finish: ['type', 'at_ms', 'goal', 'quota'],
    tool: ['type', 'at_ms', 'output_bytes'], retry: ['type', 'at_ms'], check: ['type', 'at_ms', 'id', 'passed'],
    'model-usage': ['type', 'at_ms', 'id', 'input_tokens', 'generated_tokens'],
    load: ['type', 'at_ms', 'phase', 'busy_fraction'],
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
  const checks = new Map(), attempts = new Map(), failures = new Map();
  const modelCalls = new Set();
  const load = {};
  const loadPhases = ['before', 'during', 'after'];
  let lastLoadPhase = -1;
  const modelTokens = { measured_input_tokens: 0, measured_generated_tokens: 0 };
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
      else {
        bytes += event.output_bytes;
        if (!integer(bytes)) throw new TypeError('出力量の合計が上限を超えています。');
      }
    } else if (event.type === 'model-usage') {
      if (!isLabel(event.id) || modelCalls.has(event.id)
          || [event.input_tokens, event.generated_tokens].some((value) => value != null && !integer(value))) {
        throw new TypeError('モデル使用量の識別子または値が不正です。');
      }
      modelCalls.add(event.id);
      for (const [metric, field] of [['measured_input_tokens', 'input_tokens'], ['measured_generated_tokens', 'generated_tokens']]) {
        if (event[field] == null) modelTokens[metric] = null;
        else if (modelTokens[metric] !== null) {
          modelTokens[metric] += event[field];
          if (!integer(modelTokens[metric])) throw new TypeError('モデル使用量の合計が上限を超えています。');
        }
      }
    } else if (event.type === 'load') {
      const phase = loadPhases.indexOf(event.phase);
      if (phase <= lastLoadPhase || !isNumber(event.busy_fraction) || event.busy_fraction > 1) {
        throw new TypeError('負荷観測の段階または値が不正です。');
      }
      lastLoadPhase = phase;
      load[event.phase] = event.busy_fraction;
    } else if (event.type === 'retry') retries++;
    else if (event.type === 'check') {
      if (!isLabel(event.id) || typeof event.passed !== 'boolean') throw new TypeError('検証イベントが不正です。');
      checks.set(event.id, event.passed);
      attempts.set(event.id, (attempts.get(event.id) ?? 0) + 1);
      if (!event.passed) failures.set(event.id, (failures.get(event.id) ?? 0) + 1);
    }
  }
  const start = events[0], finish = events.at(-1);
  if (measuredLoad && Object.keys(load).length) throw new TypeError('負荷の観測方法を混在できません。');
  const usage = start.goal && finish.goal && start.goal.scope === finish.goal.scope && finish.goal.tokens >= start.goal.tokens
    ? { source: 'goal_tokens', value: finish.goal.tokens - start.goal.tokens } : null;
  return { record: { case_id, conditions, checks: Object.fromEntries(checks),
    ...(failures.size ? { check_failures: Object.fromEntries(failures) } : {}),
    ...(measuredLoad ? { load: measuredLoad } : Object.keys(load).length ? { load } : {}),
    metrics: { elapsed_ms: finish.at_ms - start.at_ms, tool_calls: tools, output_bytes: bytesKnown ? bytes : null, retries,
      ...(modelCalls.size ? modelTokens : {}) },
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
  const recorded_at = new Date().toISOString();
  report.record.run_id = id;
  report.record.recorded_at = recorded_at;
  report.record.execution_window = { started_at_ms: input.events[0].at_ms, finished_at_ms: input.events.at(-1).at_ms };
  await writeFile(join(directory, id + '.json'), JSON.stringify({ schema_version: 1, id,
    recorded_at, report }) + '\n', { flag: 'wx' });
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
    if (record.check_failures !== undefined && (!record.check_failures || Array.isArray(record.check_failures)
        || typeof record.check_failures !== 'object' || Object.entries(record.check_failures).some(([key, count]) =>
          !Object.hasOwn(checks, key) || !Number.isSafeInteger(count) || count < 1))) {
      throw new TypeError('検証の失敗履歴が不正です。');
    }
    if (!record.metrics || metricNames.some((key) => record.metrics[key] != null && !isNumber(record.metrics[key]))) {
      throw new TypeError('測定値が不正です。');
    }
    if (record.load !== undefined && (!record.load || typeof record.load !== 'object' || Array.isArray(record.load)
        || Object.keys(record.load).some((key) => !['before', 'during', 'after'].includes(key)
          || (record.load[key] != null && (!isNumber(record.load[key]) || record.load[key] > 1))))) {
      throw new TypeError('負荷観測が不正です。');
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

// 全体負荷には測定自身の処理も含まれ、外部処理への帰属はできない。
function assessWorkloadTiming(records) {
  const result = (status, reason) => ({ status, reason, scope: 'whole-system-including-work', external_attribution: 'unavailable' });
  if (!records.length || records.some((record) => ['before', 'during', 'after']
    .some((phase) => record.load?.[phase] == null))) return result('hold', 'missing_load');
  const values = records.flatMap((record) => Object.values(record.load));
  if (values.some((value) => value > 0.85)) return result('hold', 'high_load');
  const ambient = records.flatMap((record) => [record.load.before, record.load.after]);
  if (Math.max(...ambient) - Math.min(...ambient) > 0.25) return result('hold', 'variable_load');
  return result('observed', null);
}

// 各反復の実行記録が一度ずつ現れ、組ごとに先行方式が交替したことを確認する。
function assessTrialOrder(order, before, after) {
  const hold = (reason) => ({ status: 'hold', reason });
  if (!Array.isArray(order) || before.length < 3 || before.length !== after.length
      || order.length !== before.length * 2) return hold('missing_order');
  const ids = new Set();
  let first, previousTime = -Infinity, previousFinish = -Infinity;
  for (let i = 0; i < order.length; i += 2) {
    const pair = order.slice(i, i + 2);
    if (pair.some((entry) => !entry || !isLabel(entry.run_id) || ids.has(entry.run_id)
        || !['baseline', 'candidate'].includes(entry.variant) || entry.index !== i / 2)
        || pair[0].run_id === pair[1].run_id || pair[0].variant === pair[1].variant) return hold('invalid_pair');
    for (const entry of pair) {
      const trial = (entry.variant === 'baseline' ? before : after)[entry.index];
      if (!trial.size || [...trial.values()].some((record) => record.run_id !== entry.run_id)) return hold('unbound_run');
      const times = new Set([...trial.values()].map((record) => record.recorded_at));
      const [timestamp] = times;
      const time = typeof timestamp === 'string' ? Date.parse(timestamp) : NaN;
      if (times.size !== 1 || !Number.isFinite(time) || time <= previousTime) return hold('invalid_time');
      const windows = [...trial.values()].map((record) => record.execution_window);
      const window = windows[0];
      if (!window || windows.some((item) => !item || item.started_at_ms !== window.started_at_ms
          || item.finished_at_ms !== window.finished_at_ms)
          || !Number.isSafeInteger(window.started_at_ms) || !Number.isSafeInteger(window.finished_at_ms)
          || window.started_at_ms < 0 || window.finished_at_ms < window.started_at_ms
          || [...trial.values()].some((record) => record.metrics?.elapsed_ms !== window.finished_at_ms - window.started_at_ms)
          || window.started_at_ms < previousFinish || window.finished_at_ms > time) return hold('overlapping_or_invalid_window');
      previousTime = time;
      previousFinish = window.finished_at_ms;
    }
    if (first === pair[0].variant) return hold('unbalanced_order');
    first = pair[0].variant;
    for (const entry of pair) ids.add(entry.run_id);
  }
  return { status: 'observed', reason: null };
}

// 現在取得できる公式値は共有範囲のため、個別のCodex節約の承認には使わない。
export function assessCodexEfficiencyAcceptance({ baseline_trials, candidate_trials, trial_order }) {
  if (!Array.isArray(baseline_trials) || !Array.isArray(candidate_trials)) {
    throw new TypeError('反復測定は試行の配列にしてください。');
  }
  const before = baseline_trials.map(indexRecords);
  const after = candidate_trials.map(indexRecords);
  const required = ['task-completion', 'detection', 'safety'];
  if (after.some((trial) => [...trial.values()].some((record) => Object.values(record.checks).some((passed) => !passed)
      || Object.keys(record.check_failures ?? {}).length > 0))) {
    return { status: 'rejected', reasons: ['候補の品質検証に失敗しています。'] };
  }
  const reasons = [];
  if (before.some((trial) => [...trial.values()].some((record) => Object.keys(record.check_failures ?? {}).length > 0))) {
    reasons.push('基準の検証に失敗履歴があります。');
  }
  if ([...before, ...after].some((trial) => !trial.size || [...trial.values()].some((record) =>
    required.some((check) => !Object.hasOwn(record.checks, check))))) {
    reasons.push('完遂・検出・安全性の検証が不足しています。');
  }
  const comparison = compareDevelopmentWorkTrials({ baseline_trials, candidate_trials });
  const timing_evidence = assessWorkloadTiming([...before, ...after].flatMap((trial) => [...trial.values()]));
  const ordering_evidence = assessTrialOrder(trial_order, before, after);
  if (comparison.status !== 'comparable') reasons.push('同条件の成功した反復比較が不足しています。');
  if (comparison.status === 'comparable' && comparison.cases.some(({ metrics }) => !metrics.elapsed_ms)) {
    reasons.push('実行時間の測定が不足しています。');
  }
  if (timing_evidence.status !== 'observed') reasons.push('共有環境の負荷が欠測・高値・変動のため時間差の解釈を保留します。');
  if (ordering_evidence.status !== 'observed') reasons.push('独立した交替順序の試行記録が不足しています。');
  // 分布が重なる場合は負荷ノイズと区別できないため、改善・悪化を断定しない。
  const performance = comparison.cases.map(({ case_id, metrics }) => ({ case_id,
    ...Object.fromEntries(['elapsed_ms', 'tool_calls', 'output_bytes', 'retries'].map((key) => {
      const value = metrics[key];
      const status = key === 'elapsed_ms' && (timing_evidence.status !== 'observed' || ordering_evidence.status !== 'observed') ? 'uninterpretable'
        : !value ? 'unavailable' : value.candidate.min > value.baseline.max ? 'higher'
        : value.candidate.max < value.baseline.min ? 'lower' : 'overlap';
      return [key, status];
    })) }));
  if (performance.some((item) => item.elapsed_ms === 'higher')) {
    reasons.push('時間分布が悪化しています。外部負荷の影響は別途確認が必要です。');
  }
  if (performance.some((item) => item.retries === 'higher')) reasons.push('再試行数の分布が悪化しています。');
  if (performance.some((item) => item.retries === 'unavailable')) reasons.push('再試行数の測定が不足しています。');
  reasons.push('利用量を個別作業へ帰属できません。');
  return { status: 'hold', reasons, comparison, performance, timing_evidence, ordering_evidence };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    if (process.argv.length === 3 && process.argv[2] === '--cpu-snapshot') {
      const snapshot = captureSystemLoadSnapshot();
      process.stdout.write(JSON.stringify(snapshot) + '\n');
      if (!snapshot) process.exitCode = 2;
    } else {
    let input = '';
    for await (const chunk of process.stdin) {
      input += chunk.toString('utf8');
      if (input.length > 1024 * 1024) throw new Error('入力が上限を超えました。');
    }
    const data = JSON.parse(input);
    const args = process.argv.slice(2);
    if (args.length > 1 || (args.length && !['--events', '--record', '--acceptance', '--load-snapshots', '--goal-snapshot', '--quota-snapshot'].includes(args[0]))) {
      throw new TypeError('指定できる引数は --events、--record、--acceptance、--load-snapshots、--goal-snapshot、--quota-snapshot、--cpu-snapshot です。');
    }
    const result = args[0] === '--goal-snapshot' ? extractGoalUsageSnapshot(data)
      : args[0] === '--quota-snapshot' ? extractCodexQuotaSnapshot(data)
      : args[0] === '--load-snapshots' ? summarizeSystemLoadSnapshots(data)
      : args[0] === '--record' ? await saveDevelopmentWorkReport(fileURLToPath(new URL('../', import.meta.url)), data)
      : args[0] === '--events' ? summarizeDevelopmentWorkEvents(data)
      : args[0] === '--acceptance' ? assessCodexEfficiencyAcceptance(data)
      : Object.hasOwn(data, 'baseline_trials') || Object.hasOwn(data, 'candidate_trials')
        ? compareDevelopmentWorkTrials(data) : compareDevelopmentWorkRecords(data);
    process.stdout.write(JSON.stringify(result) + '\n');
    process.exitCode = args[0] === '--acceptance' || (['--load-snapshots', '--goal-snapshot', '--quota-snapshot'].includes(args[0]) && !result) ? 2
      : args.length || result.status === 'comparable' ? 0 : 2;
    }
  } catch (error) {
    process.stderr.write(error.message + '\n');
    process.exitCode = 2;
  }
}
