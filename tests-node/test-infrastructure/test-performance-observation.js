import { createHash } from 'node:crypto';

export function testEvidenceFingerprint(inputs) {
  if (!Array.isArray(inputs) || inputs.some((entry) => !Array.isArray(entry) || entry.length !== 2
      || typeof entry[0] !== 'string' || !entry[0] || !(typeof entry[1] === 'string' || Buffer.isBuffer(entry[1])))
      || new Set(inputs.map(([name]) => name)).size !== inputs.length) throw new TypeError('検証入力が不正です。');
  const hash = createHash('sha256').update('ataraxia-test-evidence-v1\n');
  for (const [name, contents] of [...inputs].sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)) {
    const bytes = Buffer.from(contents);
    hash.update(JSON.stringify([name, bytes.length])).update('\n').update(bytes);
  }
  return hash.digest('hex');
}

const validDuration = (value) => Number.isFinite(value) && value >= 0;

export function extractGuiOperationTimings(output) {
  const prefixes = ['ATARAXIA_HIDDEN_UI_RESULT:', 'ATARAXIA_HIDDEN_UI_OPERATIONS:'];
  for (const line of output.split(/\r?\n/u)) {
    const prefix = prefixes.find((item) => line.startsWith(item));
    if (!prefix) continue;
    try {
      const data = JSON.parse(line.slice(prefix.length));
      const entries = Array.isArray(data) ? data : data.operationTimings;
      if (!Array.isArray(entries)) continue;
      return entries.filter((entry) => ['ipc-handler', 'accessibility-tree', 'page-capture'].includes(entry?.stage)
        && Number.isSafeInteger(entry.count) && entry.count > 0 && Number.isSafeInteger(entry.failed)
        && entry.failed >= 0 && entry.failed <= entry.count && Number.isSafeInteger(entry.elapsed_ms)
        && entry.elapsed_ms >= 0).map(({ stage, count, failed, elapsed_ms }) => ({ stage, count, failed, elapsed_ms }));
    } catch { /* 不正な測定値は欠測とする。 */ }
  }
  return [];
}

export function createTestPhaseRecorder(now = () => performance.now()) {
  let previous = now();
  const phases = [];
  return {
    mark(stage) {
      if (typeof stage !== 'string' || !/^[a-z][a-z-]*$/u.test(stage)
          || phases.some((entry) => entry.stage === stage)) throw new TypeError('実行段階が不正です。');
      const current = now();
      if (!Number.isFinite(current) || current < previous) throw new RangeError('実行時計が不正です。');
      const phase = { stage, elapsed_ms: Math.round(current - previous) };
      phases.push(phase);
      previous = current;
      return { ...phase };
    },
    snapshot() { return phases.map((phase) => ({ ...phase })); },
  };
}

export function summarizeDurations(values) {
  if (!Array.isArray(values) || values.some((value) => !validDuration(value))) throw new TypeError('時間が不正です。');
  const sorted = [...values].sort((a, b) => a - b);
  const percentile = (fraction) => {
    if (!sorted.length) return null;
    const position = (sorted.length - 1) * fraction;
    const lower = Math.floor(position);
    return Math.round((sorted[lower] + (sorted[Math.ceil(position)] - sorted[lower]) * (position - lower)) * 1000) / 1000;
  };
  return { count: sorted.length, p50: percentile(0.5), p90: percentile(0.9), p95: percentile(0.95),
    max: sorted.at(-1) ?? null };
}

export function systemBusyFraction(before, after) {
  if (!before || !after || ![before.idle, before.total, after.idle, after.total].every(validDuration)) return null;
  const idle = after.idle - before.idle;
  const total = after.total - before.total;
  if (total <= 0 || idle < 0 || idle > total) return null;
  return (total - idle) / total;
}

export function extractGuiPerformance(output) {
  const prefixes = ['ATARAXIA_HIDDEN_UI_RESULT:', 'ATARAXIA_HIDDEN_UI_TIMING:', 'ATARAXIA_FOCUSED_GUI_RESULT:'];
  for (const line of output.split(/\r?\n/u)) {
    const prefix = prefixes.find((entry) => line.startsWith(entry));
    if (!prefix) continue;
    try {
      const data = JSON.parse(line.slice(prefix.length));
      const stages = Array.isArray(data) ? data : data.stageTimings ?? data.stages;
      if (!Array.isArray(stages)) continue;
      return stages.filter((entry) => typeof entry?.stage === 'string' && /^[a-z][a-z-]{0,40}$/u.test(entry.stage)
        && validDuration(entry.elapsed_ms)).map((entry) => ({ stage: entry.stage, elapsed_ms: entry.elapsed_ms,
        cpu_us: validDuration(entry.cpu_us) ? entry.cpu_us : null,
        rss_bytes: validDuration(entry.rss_bytes) ? entry.rss_bytes : null }));
    } catch { /* 不完全な結果は欠測として扱う。 */ }
  }
  return [];
}

const hoverMenuKinds = ['session-menu', 'session-export', 'session-profile', 'session-preset', 'project-menu', 'other'];

function extractHoverMenuKinds(groups, entry) {
  if (!groups || typeof groups !== 'object' || Array.isArray(groups)) return null;
  const result = {};
  let menus = 0, controls = 0;
  for (const [kind, group] of Object.entries(groups)) {
    if (!hoverMenuKinds.includes(kind) || !Number.isSafeInteger(group?.menus) || group.menus < 0
        || !Number.isSafeInteger(group.controls) || group.controls < 0 || group.missing_controls !== 0) return null;
    menus += group.menus;
    controls += group.controls;
    result[kind] = { menus: group.menus, controls: group.controls };
  }
  return menus === entry.visited && controls === entry.measured ? result : null;
}

export function extractSharedHoverCounts(data) {
  if (!data?.sharedHoverLayouts || typeof data.sharedHoverLayouts !== 'object') return null;
  const counts = {};
  for (const view of ['projects', 'conversation', 'settings', 'dialogs', 'menus']) {
    const entry = data.sharedHoverLayouts[view];
    if (!Number.isSafeInteger(entry?.measured) || entry.measured < 0 || !Array.isArray(entry.changed)
        || typeof entry.restored !== 'boolean') continue;
    counts[view] = { measured: entry.measured, changed: entry.changed.length, restored: entry.restored,
      ...(entry.reuseEvaluation ? { reuse_evaluation: (() => {
        const { total, selected, repeated, mismatched } = entry.reuseEvaluation;
        return [total, selected, repeated, mismatched].every((value) => Number.isSafeInteger(value) && value >= 0)
          && total === entry.measured && selected + repeated === total && mismatched <= repeated
          ? { total, selected, repeated, mismatched } : null;
      })() } : {}),
      visited: Number.isSafeInteger(entry.visited) && entry.visited >= 0 ? entry.visited : null,
      ...(view === 'menus' && entry.byKind ? { by_kind: extractHoverMenuKinds(entry.byKind, entry) } : {}),
      ...(entry.representative ? { representative: Number.isSafeInteger(entry.representative.selected)
        && entry.representative.selected >= 0 && entry.representative.selected <= entry.measured
        && Number.isSafeInteger(entry.representative.missed) && entry.representative.missed >= 0
        && entry.representative.missed <= entry.changed.length
        && entry.representative.matched === (entry.representative.missed === 0)
        ? { selected: entry.representative.selected, missed: entry.representative.missed, matched: entry.representative.matched } : null } : {}),
      ...(entry.identityCounts ? { identity_counts: Number.isSafeInteger(entry.identityCounts.unique)
        && entry.identityCounts.unique >= 0 && Number.isSafeInteger(entry.identityCounts.repeated)
        && entry.identityCounts.repeated >= 0 && entry.identityCounts.unique + entry.identityCounts.repeated === entry.measured
        ? { unique: entry.identityCounts.unique, repeated: entry.identityCounts.repeated } : null } : {}) };
  }
  return Object.keys(counts).length ? counts : null;
}

export function extractSharedHoverTiming(data) {
    const hover = [];
    for (const view of ['projects', 'conversation', 'settings', 'dialogs', 'menus']) {
      const timing = data?.sharedHoverLayouts?.[view]?.timing;
      if (!timing) continue;
      for (const [field, stage] of [['total_ms', 'total'], ['renderer_ms', 'renderer'],
        ['debugger_ms', 'debugger'], ['observation_ms', 'observation']]) {
        if (validDuration(timing[field])) hover.push({ parent: 'shared-hover', stage: view + '-' + stage,
          elapsed_ms: timing[field], cpu_us: null, rss_bytes: null });
      }
    }
    return hover;
}

export function extractGuiDetailPerformance(output) {
  for (const line of output.split(/\r?\n/u)) {
    const resultPrefix = 'ATARAXIA_HIDDEN_UI_RESULT:';
    const failurePrefix = 'ATARAXIA_HIDDEN_UI_DETAILS:';
    if (!line.startsWith(resultPrefix) && !line.startsWith(failurePrefix)) continue;
    try {
      const data = JSON.parse(line.slice(line.startsWith(resultPrefix) ? resultPrefix.length : failurePrefix.length));
      const details = Array.isArray(data) ? data : data.detailTimings;
      if (!Array.isArray(details)) continue;
      const standard = details.filter((entry) => /^[a-z][a-z-]{0,40}$/u.test(entry?.parent ?? '')
        && /^[a-z][a-z-]{0,40}$/u.test(entry?.stage ?? '') && validDuration(entry.elapsed_ms))
        .map(({ parent, stage, elapsed_ms, cpu_us, rss_bytes }) => ({ parent, stage, elapsed_ms,
          cpu_us: validDuration(cpu_us) ? cpu_us : null, rss_bytes: validDuration(rss_bytes) ? rss_bytes : null }));
      return [...standard, ...extractSharedHoverTiming(data)];
    } catch { /* 不完全な記録は欠測として扱う。 */ }
  }
  return [];
}

export function summarizeCaseEvents(events, normalizeFile) {
  const files = new Map();
  const durations = [];
  const slowCases = [];
  for (const { type, data } of events) {
    if (!['test:pass', 'test:fail'].includes(type) || data?.details?.type === 'suite'
        || !validDuration(data?.details?.duration_ms) || typeof data.file !== 'string') continue;
    const file = normalizeFile(data.file);
    if (!file) continue;
    const elapsed = data.details.duration_ms;
    const entry = files.get(file) ?? { file, count: 0, failed: 0, elapsed_ms: 0 };
    entry.count++;
    entry.failed += Number(type === 'test:fail');
    entry.elapsed_ms += elapsed;
    files.set(file, entry);
    durations.push(elapsed);
    if (Number.isSafeInteger(data.line) && data.line > 0 && typeof data.case_id === 'string') {
      slowCases.push({ file, line: data.line, column: Number.isSafeInteger(data.column) ? data.column : null,
        case_id: data.case_id, elapsed_ms: elapsed, passed: type === 'test:pass' });
    }
  }
  return { cases: summarizeDurations(durations), slow_cases: slowCases.sort((a, b) => b.elapsed_ms - a.elapsed_ms).slice(0, 20), files: [...files.values()]
    .sort((a, b) => b.elapsed_ms - a.elapsed_ms || a.file.localeCompare(b.file)) };
}

function stable(value) {
  if (Array.isArray(value)) return value.map(stable);
  if (value && typeof value === 'object') return Object.fromEntries(Object.keys(value).sort().map((key) => [key, stable(value[key])]));
  return value;
}

function medianAndMad(values) {
  const median = summarizeDurations(values).p50;
  return { median, mad: summarizeDurations(values.map((value) => Math.abs(value - median))).p50 };
}

// 欠測をゼロとみなさず、保存済みの実行結果と親プロセスの資源値を集計する。
export function summarizePerformanceOutcomes(records) {
  const count = (value) => Number.isSafeInteger(value) && value >= 0;
  const counted = records.map((record) => record.counts).filter((value) => value
    && ['tests', 'pass', 'fail', 'skipped'].every((key) => count(value[key]))
    && value.tests === value.pass + value.fail + value.skipped);
  const totals = counted.reduce((sum, value) => ({ tests: sum.tests + value.tests, pass: sum.pass + value.pass,
    fail: sum.fail + value.fail, skipped: sum.skipped + value.skipped }), { tests: 0, pass: 0, fail: 0, skipped: 0 });
  const timed = records.filter((record) => typeof record.timed_out === 'boolean');
  const measure = (read) => {
    const values = records.map(read).filter(validDuration);
    return { ...summarizeDurations(values), missing: records.length - values.length };
  };
  const statuses = {};
  for (const record of records) {
    const status = ['passed', 'failed', 'timeout', 'incomplete'].includes(record.status) ? record.status : 'unknown';
    statuses[status] = (statuses[status] ?? 0) + 1;
  }
  return { runs: records.length, counted_runs: counted.length, missing_counts: records.length - counted.length,
    statuses, passed_duration_ms: summarizeDurations(records.filter((record) => record.status === 'passed'
      && validDuration(record.elapsed_ms)).map((record) => record.elapsed_ms)),
    counts: totals, failure_rate: totals.pass + totals.fail ? totals.fail / (totals.pass + totals.fail) : null,
    timed_out: timed.filter((record) => record.timed_out).length, missing_timeout: records.length - timed.length,
    parent_cpu_us: measure((record) => record.resources?.parent_cpu_us ?? record.parent_cpu_us),
    parent_rss_end_bytes: measure((record) => record.resources?.parent_rss_end_bytes ?? record.parent_rss_bytes),
    system_busy_fraction: measure((record) => record.system_busy_fraction) };
}

// GUIの必須検査一覧で実際に判定された件数だけを集計する。
export function summarizeGuiCheckEvidence(checks) {
  if (!Number.isSafeInteger(checks?.count) || checks.count < 1 || !Array.isArray(checks.failed)
      || checks.failed.length > checks.count || checks.failed.some((name) => typeof name !== 'string')
      || new Set(checks.failed).size !== checks.failed.length) return null;
  return { tests: checks.count, pass: checks.count - checks.failed.length, fail: checks.failed.length, skipped: 0 };
}

export function assessPerformanceHistory(baseline, current) {
  let outcomes = null;
  const hold = (reason) => ({ status: '保留', reason, regressions: [], outcomes });
  if (!Array.isArray(baseline) || !Array.isArray(current) || baseline.length < 5 || current.length < 5) {
    return hold('各5回以上の観測が必要です。');
  }
  const all = [...baseline, ...current];
  const ids = all.map((run) => run?.id).filter(Boolean);
  if (new Set(ids).size !== ids.length) return hold('基準と比較に同じ実行が含まれています。');
  const context = JSON.stringify(stable(all[0]?.context));
  if (all[0]?.context && all.every((run) => run?.schema_version === 1 && run.context
      && JSON.stringify(stable(run.context)) === context)) {
    outcomes = { baseline: summarizePerformanceOutcomes(baseline), current: summarizePerformanceOutcomes(current) };
  }
  const files = (run) => Array.isArray(run?.files) ? run.files.map((entry) => entry.file).sort() : null;
  const names = JSON.stringify(files(all[0]));
  if (!all[0]?.context || all.some((run) => run?.schema_version !== 1 || !run.context
      || JSON.stringify(stable(run.context)) !== context || !validDuration(run.elapsed_ms)
      || run.status !== 'passed' || run.timed_out === true || run.output_truncated === true
      || (run.counts && (!Number.isSafeInteger(run.counts.fail) || run.counts.fail !== 0))
      || !Array.isArray(run.files) || !run.files.length
      || run.files.some((file) => typeof file.file !== 'string' || !validDuration(file.elapsed_ms) || file.passed !== true)
      || new Set(files(run)).size !== run.files.length || JSON.stringify(files(run)) !== names)) {
    return hold('条件・対象・成功状態または計測値が一致しません。');
  }
  if (!['cold', 'warm'].includes(all[0].context.cache_state)) return hold('キャッシュ状態が未指定です。');
  const counts = (run) => JSON.stringify([...run.files].sort((a, b) => a.file.localeCompare(b.file))
    .map(({ file, count }) => [file, count ?? null]));
  if (all.some((run) => counts(run) !== counts(all[0]))) return hold('対象内のケース数が一致しません。');
  if (all.some((run) => !Number.isFinite(run.system_busy_fraction) || run.system_busy_fraction < 0
      || run.system_busy_fraction > 0.85)) return hold('システム混雑の参考値が欠測または高い状態です。');
  const regressions = [];
  const compare = (name, before, after) => {
    const a = medianAndMad(before);
    const b = medianAndMad(after);
    if (a.mad > Math.max(20, a.median * 0.25) || b.mad > Math.max(20, b.median * 0.25)) return false;
    const threshold = Math.max(100, a.median * 0.25, 3 * a.mad, 3 * b.mad);
    if (b.median - a.median >= threshold) regressions.push({ file: name, before_ms: a.median, after_ms: b.median });
    return true;
  };
  if (!compare('suite', baseline.map((r) => r.elapsed_ms), current.map((r) => r.elapsed_ms))) {
    return hold('全体時間のばらつきが大きいため再観測が必要です。');
  }
  const beforeMaps = baseline.map((run) => new Map(run.files.map((entry) => [entry.file, entry.elapsed_ms])));
  const afterMaps = current.map((run) => new Map(run.files.map((entry) => [entry.file, entry.elapsed_ms])));
  const unstable = [];
  for (const file of JSON.parse(names)) {
    if (!compare(file, beforeMaps.map((map) => map.get(file)), afterMaps.map((map) => map.get(file)))) unstable.push(file);
  }
  // 資源値は親プロセスの観測として比較し、子やOS全体の消費に帰属させない。
  const resources = Object.fromEntries([
    ['parent_cpu_us', (run) => run.resources?.parent_cpu_us],
    ['parent_rss_end_bytes', (run) => run.resources?.parent_rss_end_bytes],
  ].map(([name, read]) => {
    const summarize = (runs) => {
      const values = runs.map(read).filter(validDuration);
      return { ...summarizeDurations(values), missing: runs.length - values.length };
    };
    return [name, { baseline: summarize(baseline), current: summarize(current) }];
  }));
  return { status: regressions.length ? '増加候補' : unstable.length ? '保留' : '変化なし',
    reason: unstable.length ? '一部ファイルのばらつきが大きいため判定を保留しました。' : null,
    regressions, unstable, resources, outcomes };
}

export function buildPerformanceReport(records) {
  const groups = new Map();
  for (const record of records) {
    if (record?.schema_version !== 1 || !record.context || !validDuration(record.elapsed_ms)) continue;
    const key = JSON.stringify(stable(record.context));
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(record);
  }
  return { groups: [...groups.values()].map((entries) => {
    const statuses = {};
    for (const entry of entries) statuses[entry.status] = (statuses[entry.status] ?? 0) + 1;
    const successful = entries.filter((entry) => entry.status === 'passed');
    const files = new Map();
    for (const entry of successful) for (const file of entry.files ?? []) {
      if (file.passed !== true || !validDuration(file.elapsed_ms)) continue;
      if (!files.has(file.file)) files.set(file.file, []);
      files.get(file.file).push(file.elapsed_ms);
    }
    const slowFiles = [...files].map(([file, durations]) => ({ file, ...summarizeDurations(durations) }))
      .sort((a, b) => b.p50 - a.p50 || a.file.localeCompare(b.file)).slice(0, 20);
    const recent = entries.slice(-10);
    const durations = (items) => summarizeDurations(items.filter((entry) => entry.status === 'passed').map((entry) => entry.elapsed_ms));
    return { context: entries[0].context, statuses, outcomes: summarizePerformanceOutcomes(entries), duration_ms: durations(entries),
      noise: { high_busy: entries.filter((entry) => entry.system_busy_fraction > 0.85).length,
        missing_busy: entries.filter((entry) => !Number.isFinite(entry.system_busy_fraction)).length },
      recent_windows: { previous: durations(recent.slice(0, -5)), current: durations(recent.slice(-5)) },
      slow_files: slowFiles, latest_slow_cases: successful.at(-1)?.slow_cases ?? [],
      comparison: assessPerformanceHistory(recent.slice(0, -5), recent.slice(-5)) };
  }) };
}
