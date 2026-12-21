import { spawnSync } from 'node:child_process';
import { cpus } from 'node:os';
import { existsSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { performance } from 'node:perf_hooks';
import { setTimeout as delay } from 'node:timers/promises';
import { dependencyCacheKey, discoverModuleSources } from '../tests-node/test-infrastructure/changed-module-dependencies.js';
import { summarizeDurations } from '../tests-node/test-infrastructure/test-performance-observation.js';

export function parseValidationResult(output) {
  const lines = String(output).split(/\r?\n/u).filter((line) => line.startsWith('NODE_SUITE_RESULT:'));
  if (lines.length !== 1) return null;
  try { return JSON.parse(lines[0].slice('NODE_SUITE_RESULT:'.length)); } catch { return null; }
}

export function classifyValidationExecution(child) {
  const exit_code = Number.isInteger(child?.status) ? child.status : null;
  const status = child?.error?.code === 'ETIMEDOUT' ? 'timeout'
    : child?.error?.code === 'ENOBUFS' ? 'output-limit'
      : child?.error ? 'spawn-failed'
        : child?.signal ? 'interrupted'
          : exit_code !== 0 ? 'failed'
            : !parseValidationResult(child.stdout) ? 'missing-report' : 'completed';
  return { status, exit_code };
}

export function summarizeSelectionEvidence(trials) {
  if (!Array.isArray(trials)) return { status: 'incomplete' };
  const selected = trials.filter((trial) => trial.mode === 'selected');
  if (selected.length !== 3 || [1, 2, 3].some((round) => selected.filter((trial) => trial.round === round).length !== 1)) {
    return { status: 'incomplete' };
  }
  const fields = ['selected', 'shared_changes', 'unbounded_runtime_imports'];
  if (selected.some(({ selection }) => typeof selection?.full_fallback !== 'boolean'
      || fields.some((field) => !Number.isSafeInteger(selection[field]) || selection[field] < 0)
      || selection.selected < 1)) return { status: 'incomplete' };
  const signatures = selected.map(({ selection }) => JSON.stringify(
    [selection.full_fallback, ...fields.map((field) => selection[field])]));
  if (new Set(signatures).size !== 1) return { status: 'incomplete' };
  const selection = selected[0].selection;
  return { status: selection.full_fallback ? 'full-fallback' : 'selected', files: selection.selected,
    shared_changes: selection.shared_changes, unbounded_runtime_imports: selection.unbounded_runtime_imports };
}

function parseSelectionEvidence(output) {
  const lines = String(output).split(/\r?\n/u).filter((line) => line.startsWith('NODE_SELECTION_TIMING:'));
  if (lines.length !== 1) return null;
  try { return JSON.parse(lines[0].slice('NODE_SELECTION_TIMING:'.length)); } catch { return null; }
}

export function summarizeValidationTrials(trials, { definitionsStable = true } = {}) {
  const valid = (trial) => Number.isFinite(trial?.elapsed_ms) && trial.elapsed_ms >= 0
    && trial.result?.exit_code === 0 && trial.result.timed_out === false && trial.result.output_truncated === false
    && Number.isSafeInteger(trial.result.tests) && trial.result.tests > 0
    && Number.isSafeInteger(trial.result.pass) && trial.result.pass > 0 && trial.result.fail === 0
    && Number.isSafeInteger(trial.result.skipped) && trial.result.skipped >= 0
    && trial.result.pass + trial.result.skipped === trial.result.tests
    && Number.isSafeInteger(trial.result.test_file_count) && trial.result.test_file_count > 0;
  if (!definitionsStable || !Array.isArray(trials) || trials.length !== 6 || !trials.every(valid)
      || ['full', 'selected'].some((mode) => [1, 2, 3].some((round) =>
        trials.filter((trial) => trial.mode === mode && trial.round === round).length !== 1))) {
    return { status: 'incomplete' };
  }
  const summarize = (mode) => {
    const items = trials.filter((trial) => trial.mode === mode);
    const times = items.map((trial) => trial.elapsed_ms).sort((a, b) => a - b);
    const counts = new Set(items.map((trial) => `${trial.result.test_file_count}:${trial.result.tests}:${trial.result.pass}:${trial.result.skipped}`));
    if (counts.size !== 1) return null;
    return { min_ms: times[0], median_ms: times[1], p90_ms: times[2], max_ms: times[2],
      files: items[0].result.test_file_count, tests: items[0].result.tests };
  };
  const full = summarize('full'), selected = summarize('selected');
  return full && selected ? { status: 'observed', full, selected,
    scope_equivalent: null } : { status: 'incomplete' };
}

function cpuSample() {
  return cpus().reduce((sum, cpu) => ({ idle: sum.idle + cpu.times.idle,
    total: sum.total + Object.values(cpu.times).reduce((a, b) => a + b, 0) }), { idle: 0, total: 0 });
}

function busyFraction(before, after) {
  const total = after.total - before.total, idle = after.idle - before.idle;
  return total > 0 && idle >= 0 && idle <= total ? Math.round(1000 * (total - idle) / total) / 1000 : null;
}

export function assessBaselineNoise(trials) {
  const values = trials.map((trial) => trial?.baseline_busy_fraction);
  const missing = values.filter((value) => !Number.isFinite(value) || value < 0 || value > 1).length;
  const high = values.filter((value) => Number.isFinite(value) && value > 0.85 && value <= 1).length;
  return { status: high ? 'high' : missing || !values.length ? 'unavailable' : 'observed', high, missing };
}

// 変異の検出一致と時間の解釈を分け、共有環境の負荷を外部処理へ帰属させない。
export function summarizeMutationStageTimings(rounds, { graph = false } = {}) {
  const modes = graph ? ['full', 'selected', 'graph'] : ['full', 'selected'];
  const incomplete = () => ({ status: 'incomplete', external_load_attribution: 'unavailable' });
  if (!Array.isArray(rounds) || rounds.length < 3
      || new Set(rounds.map((round) => round?.round)).size !== rounds.length
      || rounds.some((round) => !Number.isSafeInteger(round?.round) || round.round < 1
        || round.failure_comparison?.status !== 'matched'
        || graph && (round.graph_comparison?.status !== 'matched' || round.graph_baseline?.passed !== true)
        || !Array.isArray(round.stages) || round.stages.length !== modes.length
        || modes.some((mode) => round.stages.filter((stage) => stage?.mode === mode).length !== 1))) return incomplete();
  const stages = rounds.flatMap((round) => round.stages);
  if (stages.some((stage) => stage.detected !== true || stage.selection_valid !== true
      || !Number.isFinite(stage.elapsed_ms) || stage.elapsed_ms < 0
      || !Number.isSafeInteger(stage.tests) || stage.tests < 1 || !Number.isSafeInteger(stage.failed) || stage.failed < 1)) {
    return incomplete();
  }
  const summaries = {};
  for (const mode of modes) {
    const values = stages.filter((stage) => stage.mode === mode);
    if (new Set(values.map((stage) => `${stage.tests}:${stage.failed}`)).size !== 1) return incomplete();
    summaries[mode] = summarizeDurations(values.map((stage) => stage.elapsed_ms));
  }
  const noise = assessBaselineNoise(stages.map((stage) => ({ baseline_busy_fraction: stage.system_busy_fraction })));
  return { status: noise.status === 'observed' ? 'observed' : 'hold', modes: summaries, noise,
    external_load_attribution: 'unavailable', system_scope: 'whole-system-including-test' };
}

// 混雑は外部負荷の確証ではない。時間差の解釈を保留し、検査範囲の同等性は別に確認する。
export function assessValidationTimingEvidence(trials, { definitionsStable = true } = {}) {
  const hold = (reason) => ({ status: 'hold', reason, scope_equivalent: null });
  const summary = summarizeValidationTrials(trials, { definitionsStable });
  if (summary.status !== 'observed') return hold('実行結果または定義の指紋が不足しています。');
  if (assessBaselineNoise(trials).status !== 'observed'
      || trials.some(({ system_busy_fraction: busy }) => !Number.isFinite(busy) || busy < 0 || busy > 0.85)) {
    return hold('システム負荷が欠測または高い状態です。測定自身の負荷も含みます。');
  }
  const ambient = trials.flatMap((trial) => [trial.baseline_busy_fraction, trial.post_busy_fraction]);
  if (ambient.some((value) => !Number.isFinite(value) || value < 0 || value > 0.85)) {
    return hold('実行前後の負荷が欠測または高い状態です。');
  }
  if (Math.max(...ambient) - Math.min(...ambient) > 0.25) {
    return hold('実行前後の負荷が変動しています。');
  }
  for (const mode of ['full', 'selected']) {
    const times = trials.filter((trial) => trial.mode === mode).map((trial) => trial.elapsed_ms).sort((a, b) => a - b);
    const median = times[1];
    const mad = times.map((value) => Math.abs(value - median)).sort((a, b) => a - b)[1];
    if (mad > Math.max(20, median * 0.25) || times[2] - times[0] > Math.max(100, median * 0.5)) {
      return hold('反復時間のばらつきが大きい状態です。');
    }
  }
  const paired = [1, 2, 3].map((round) => {
    const time = (mode) => trials.find((trial) => trial.mode === mode && trial.round === round).elapsed_ms;
    return time('selected') - time('full');
  }).sort((a, b) => a - b);
  return { status: 'observed', full: summary.full, selected: summary.selected,
    paired_change_ms: { count: paired.length, min: paired[0], p50: paired[1], max: paired[2] },
    external_load_attribution: 'unavailable', scope_equivalent: null };
}

// 検出件数だけでなく失敗したテストの識別を照合する。省略された診断は証拠にしない。
export function compareValidationFailureEvidence(full, selected) {
  const names = (stage) => {
    if (stage?.omitted_failures !== 0 || !Array.isArray(stage.failure_lines) || !stage.failure_lines.length
        || stage.failure_lines.some((line) => typeof line !== 'string' || !/^- not ok \d+ - .+/u.test(line))) return null;
    const normalized = stage.failure_lines.map((line) => line.replace(/^- not ok \d+ - /u, '')).sort();
    return new Set(normalized).size === normalized.length ? normalized : null;
  };
  const a = names(full), b = names(selected);
  if (!a || !b) return { status: 'incomplete' };
  return { status: JSON.stringify(a) === JSON.stringify(b) ? 'matched' : 'different' };
}

async function measure(root, mode, round, changedPath) {
  const args = ['tests-node/run-test-and-prune.js', ...(mode === 'full'
    ? ['--suite', 'all', '--partition', 'regular'] : ['--changed-path', changedPath])];
  // 実行前の250msを別に観測する。テスト時間には含めない。
  const baselineStart = cpuSample();
  await delay(250);
  const baseline_busy_fraction = busyFraction(baselineStart, cpuSample());
  const before = cpuSample(), started = performance.now();
  const child = spawnSync(process.execPath, args, { cwd: root, encoding: 'utf8', timeout: 180_000,
    maxBuffer: 16 * 1024 * 1024, windowsHide: true });
  const after = cpuSample(), elapsed_ms = Math.round(performance.now() - started);
  await delay(250);
  const post_busy_fraction = busyFraction(after, cpuSample());
  const execution = classifyValidationExecution(child);
  const result = execution.status === 'completed' ? parseValidationResult(child.stdout) : null;
  return { mode, round, elapsed_ms, baseline_busy_fraction, post_busy_fraction,
    system_busy_fraction: busyFraction(before, after), result, execution,
    selection: mode === 'selected' ? parseSelectionEvidence(child.stdout) : null };
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const root = fileURLToPath(new URL('../', import.meta.url));
  const [flag, changedPath, ...rest] = process.argv.slice(2);
  if (flag !== '--changed-path' || rest.length || !/^src\/(?:[a-z\d_-]+\/)*[a-z\d_-]+\.js$/iu.test(changedPath ?? '')
      || !existsSync(new URL(`../${changedPath}`, import.meta.url))) {
    throw new TypeError('実在するsrc配下のJavaScriptを --changed-path で指定してください。');
  }
  const trials = [];
  const fingerprint = async () => dependencyCacheKey({ sources: await discoverModuleSources(root), changedPaths: [changedPath] });
  const before = await fingerprint();
  for (const round of [1, 2, 3]) {
    for (const mode of round % 2 ? ['full', 'selected'] : ['selected', 'full']) {
      trials.push(await measure(root, mode, round, changedPath));
    }
  }
  const definitionsStable = before === await fingerprint();
  const summary = summarizeValidationTrials(trials, { definitionsStable });
  process.stdout.write(`${JSON.stringify({ summary, trials, baseline_noise: assessBaselineNoise(trials),
    selection_evidence: summarizeSelectionEvidence(trials),
    timing_evidence: assessValidationTimingEvidence(trials, { definitionsStable }),
    definitions_stable: definitionsStable, usage: null })}\n`);
  if (summary.status !== 'observed') process.exitCode = 1;
}
