import { readFile } from 'node:fs/promises';
import { isDeepStrictEqual } from 'node:util';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { compareTestProfiles, parseTestProfiles } from '../tests-node/test-infrastructure/test-time-regression.js';
import { estimateExternalCpuFraction, parseWindowsResourceProfile, summarizeResourceProfiles, validateResourcePairing } from '../tests-node/test-infrastructure/windows-resource-profile.js';
import { summarizeDurations } from '../tests-node/test-infrastructure/test-performance-observation.js';

const hold = (reason, details = {}) => ({ status: '保留', reason, regressions: [], ...details });
const equal = isDeepStrictEqual;
const validCount = (value) => Number.isSafeInteger(value) && value >= 0;
const fraction = (value) => Number.isFinite(value) && value >= 0 && value <= 1;
const without = (value, keys) => Object.fromEntries(Object.entries(value).filter(([key]) => !keys.includes(key)));

function readResourceLog(log) {
  const lines = log.split(/\r?\n/u);
  const observations = lines.filter((line) => line.startsWith('RESOURCE_OBSERVATION:'))
    .map((line) => JSON.parse(line.slice('RESOURCE_OBSERVATION:'.length)));
  const summaries = lines.filter((line) => line.startsWith('RESOURCE_SUMMARY:'));
  if (summaries.length !== 1 || observations.length < 2) throw new Error('資源計測の記録が不足しています。');
  const summary = JSON.parse(summaries[0].slice('RESOURCE_SUMMARY:'.length));
  const profiles = observations.map((entry, index) => {
    if (entry.run !== index || entry.warmup !== (index === 0)) throw new Error('資源計測の順序が不正です。');
    const profile = without(entry, ['run', 'warmup']);
    if (!parseWindowsResourceProfile('RESOURCE_PROFILE:' + JSON.stringify(profile)) || profile.exit_code !== 0
        || !(profile.system_busy_fraction === null || fraction(profile.system_busy_fraction))) {
      throw new Error('資源計測値または終了状態が不正です。');
    }
    return profile;
  });
  const context = summary.context;
  const missing = ['suite', 'mode', 'node', 'platform', 'arch', 'execution_environment', 'cpu_model', 'logical_cpus',
    'memory_bytes', 'cache_state', 'cache_state_source', 'observation_phase', 'source_sha256']
    .filter((key) => context?.[key] === undefined || context[key] === null);
  if (!summary.first) missing.push('first');
  if (profiles.length - 1 < 5) missing.push('測定5回以上');
  if (missing.length) throw new Error('比較証拠が不足しています。' + missing.join('、'));
  if (!context || context.mode !== 'resource-profile' || context.observation_phase !== 'after-warmup'
      || !['regular', 'links', 'ui', 'media', 'conversation'].includes(context.suite)
      || !['node', 'platform', 'arch', 'execution_environment', 'cpu_model'].every((key) =>
        typeof context[key] === 'string' && context[key].length > 0)
      || !validCount(context.logical_cpus) || context.logical_cpus < 1
      || !validCount(context.memory_bytes) || context.memory_bytes < 1
      || !/^[a-f0-9]{64}$/u.test(context.source_sha256) || !summary.first
      || !equal(summary.first.profile, profiles[0])
      || !equal(summary.first.context, { ...context, observation_phase: 'first' })
      || !equal(summary.busy, profiles.slice(1).map((entry) => entry.system_busy_fraction))) {
    throw new Error('資源計測の条件または要約が一致しません。');
  }
  const computed = summarizeResourceProfiles(profiles.slice(1));
  if (!equal(computed, { count: summary.count, external_cpu_fraction: summary.external_cpu_fraction, metrics: summary.metrics })) {
    throw new Error('資源計測の要約と観測値が一致しません。');
  }
  if (!Array.isArray(summary.results) || !summary.results.length || summary.results.some((entry) =>
    !entry || entry.exit_code !== 0 || entry.timed_out || entry.output_truncated)) {
    throw new Error('検証結果が不足しています。');
  }
  for (const entry of summary.results) {
    if (entry.feature === 'conversation' && context.suite === 'conversation') continue;
    if (typeof entry.suite_id !== 'string' || !entry.suite_id
        || !['tests', 'pass', 'fail', 'skipped'].every((key) => validCount(entry[key]))
        || entry.tests !== entry.pass + entry.fail + entry.skipped || entry.fail !== 0 || entry.pass < 1
        || entry.timed_out !== false || entry.output_truncated !== false) throw new Error('検証件数または成功状態が不正です。');
  }
  if (context.corpus_sha256 !== undefined) {
    if (context.suite !== 'regular' || !/^[a-f0-9]{64}$/u.test(context.corpus_sha256)
        || ![context.corpus_test_count, context.corpus_input_count, context.baseline_test_count,
          context.current_test_count].every((count) => validCount(count) && count > 0)
        || context.corpus_test_count > Math.min(context.baseline_test_count, context.current_test_count)
        || summary.results.length !== 1 || summary.results[0].suite_id !== 'common:regular'
        || summary.results[0].test_file_count !== context.corpus_test_count
        || summary.results[0].profile_corpus_sha256 !== context.corpus_sha256) {
      throw new Error('共通コーパスの対象または指紋が一致しません。');
    }
  } else if (summary.results.some((entry) => entry.profile_corpus_sha256 !== undefined)) {
    throw new Error('共通コーパスの条件が不足しています。');
  }
  const fullKeys = ['full_workload_sha256', 'full_workload_input_count', 'full_workload_test_count',
    'full_workload_partition', 'full_workload_partition_file_count', 'full_workload_definition_sha256'];
  if (fullKeys.some((key) => Object.hasOwn(context, key))) {
    if (context.corpus_sha256 !== undefined || !['regular', 'links'].includes(context.full_workload_partition)
        || context.full_workload_partition !== context.suite
        || !['full_workload_sha256', 'full_workload_definition_sha256'].every((key) => /^[a-f0-9]{64}$/u.test(context[key] ?? ''))
        || !['full_workload_input_count', 'full_workload_test_count', 'full_workload_partition_file_count']
          .every((key) => validCount(context[key]) && context[key] > 0)
        || context.full_workload_partition_file_count > context.full_workload_test_count
        || context.suite === 'regular' && context.full_workload_partition_file_count !== context.full_workload_test_count
        || summary.results.length !== 1 || summary.results[0].suite_id !== 'all:' + context.suite
        || summary.results[0].test_file_count !== context.full_workload_partition_file_count) {
      throw new Error('全件測定の対象または指紋が不正です。');
    }
  }
  const pairLines = lines.filter((line) => line.startsWith('RESOURCE_PAIRING:'));
  if (pairLines.length > 1) throw new Error('交互実行の記録が重複しています。');
  const pairing = pairLines.length ? JSON.parse(pairLines[0].slice('RESOURCE_PAIRING:'.length)) : null;
  return { context, profiles: profiles.slice(1), results: summary.results, pairing };
}

function compareResources(baselineLog, currentLog) {
  let baseline, current;
  try { baseline = readResourceLog(baselineLog); }
  catch (error) { return hold('基準 ' + error.message); }
  try { current = readResourceLog(currentLog); }
  catch (error) { return hold('比較先 ' + error.message); }
  const describe = (run) => {
    const external = run.profiles.map(estimateExternalCpuFraction);
    const elapsed = run.profiles.map((entry) => entry.elapsed_ms);
    const median = summarizeDurations(elapsed).p50;
    return { ...summarizeResourceProfiles(run.profiles), external_cpu_samples: external,
      cpu_observations: run.profiles.map(({ cpu_us, system_total_us, system_busy_us, system_busy_fraction }) =>
        ({ cpu_us, system_total_us, system_busy_us, system_busy_fraction })),
      elapsed_mad_ms: summarizeDurations(elapsed.map((value) => Math.abs(value - median))).p50 };
  };
  const details = { baseline: describe(baseline), current: describe(current),
    cache: { baseline: baseline.context.cache_state, current: current.context.cache_state,
      baseline_source: baseline.context.cache_state_source, current_source: current.context.cache_state_source },
    observation_phase: 'after-warmup',
    comparison_scope: baseline.context.corpus_sha256 ? { kind: 'common-test-corpus',
      sha256: baseline.context.corpus_sha256, selected_files: baseline.context.corpus_test_count,
      baseline_files: baseline.context.baseline_test_count, current_files: baseline.context.current_test_count,
      full_suite_coverage: false } : baseline.context.full_workload_sha256 ? {
      kind: 'full-suite-partition', partition: baseline.context.full_workload_partition,
      sha256: baseline.context.full_workload_sha256, selected_files: baseline.context.full_workload_partition_file_count,
      discovered_files: baseline.context.full_workload_test_count, full_partition_coverage: true,
      full_suite_coverage: false } : { kind: 'suite', full_suite_coverage: false } };
  const reasons = [];
  if (baseline.profiles.length < 5 || current.profiles.length < 5) reasons.push('各5回以上の測定が必要です。');
  const beforeContext = without(baseline.context, ['source_sha256']);
  const afterContext = without(current.context, ['source_sha256']);
  const differences = [...new Set([...Object.keys(beforeContext), ...Object.keys(afterContext)])]
    .filter((key) => !equal(beforeContext[key], afterContext[key]));
  if (differences.length) reasons.push('測定条件が不一致です。');
  if (!equal(baseline.results, current.results)) reasons.push('検証対象または件数が一致しません。');
  const paired = validateResourcePairing(baseline, current);
  details.pairing_verified = paired;
  details.context_differences = differences;
  if (!paired) reasons.push('AB/BA交互実行の順序証拠がありません。参考比較に限ります。');
  const cacheKnown = baseline.context.cache_state === 'warm' && baseline.context.cache_state_source === 'declared';
  const cacheUnknown = baseline.context.cache_state === 'unknown' && baseline.context.cache_state_source === 'unverified';
  if (!cacheKnown && !cacheUnknown) reasons.push('キャッシュ状態の根拠が不正です。');
  const all = [...baseline.profiles, ...current.profiles];
  if (all.some((entry) => !fraction(entry.system_busy_fraction) || estimateExternalCpuFraction(entry) === null)) {
    reasons.push('Job外CPU負荷の参考値が欠測しています。');
  } else {
    const a = details.baseline.external_cpu_samples, b = details.current.external_cpu_samples;
    const median = (values) => summarizeDurations(values).p50;
    const mad = (values) => median(values.map((value) => Math.abs(value - median(values))));
    details.external_cpu_median_difference = Math.abs(median(a) - median(b));
    details.external_cpu_mad = { baseline: mad(a), current: mad(b) };
    // 半分を超えるCPU容量がJob外で使われる場合は、両側が同程度でも保留する。
    if (Math.max(median(a), median(b)) > 0.5) reasons.push('Job外CPU負荷が高い状態です。');
    if (details.external_cpu_median_difference > 0.1 || Math.max(mad(a), mad(b)) > 0.1) {
      reasons.push('Job外CPU負荷の分布差またはばらつきが大きい状態です。');
    }
    if (paired) {
      const delta = a.map((value, index) => Math.abs(value - b[index]));
      details.paired_external_cpu_difference = summarizeDurations(delta);
      if (details.paired_external_cpu_difference.p90 > 0.2) reasons.push('組ごとのJob外CPU負荷差が大きい状態です。');
    }
  }
  const duration = (run) => {
    const values = run.profiles.map((entry) => entry.elapsed_ms);
    const median = summarizeDurations(values).p50;
    return { median, mad: summarizeDurations(values.map((value) => Math.abs(value - median))).p50 };
  };
  const before = duration(baseline), after = duration(current);
  if ([before, after].some(({ median, mad }) => mad > Math.max(20, median * 0.25)))
    reasons.push('全体時間のばらつきが大きいため再測定が必要です。');
  if (reasons.length) return hold(reasons.join(' '), { ...details, reasons });
  const threshold = Math.max(100, before.median * 0.25, 3 * before.mad, 3 * after.mad);
  const regressions = after.median - before.median >= threshold
    ? [{ file: 'suite', before_ms: before.median, after_ms: after.median }] : [];
  return { status: regressions.length ? '増加' : '正常', regressions, ...details };
}

export function compareProfileLogs(baseline, current) {
  if (/^RESOURCE_(?:OBSERVATION|SUMMARY):/mu.test(baseline) || /^RESOURCE_(?:OBSERVATION|SUMMARY):/mu.test(current)) {
    return compareResources(baseline, current);
  }
  try { return compareTestProfiles(parseTestProfiles(baseline), parseTestProfiles(current)); }
  catch (error) { return hold(error.message); }
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  const args = process.argv.slice(2);
  const read = async (file) => (await readFile(file, 'utf8')).replace(/^\uFEFF/u, '');
  let result;
  if (args[0] === '--paired' && args.length === 2) {
    const lines = (await read(args[1])).split(/\r?\n/u).filter((line) => line.startsWith('RESOURCE_PAIRED_LOG:'));
    if (lines.length !== 1) result = hold('交互実行の記録が不足または重複しています。');
    else {
      try {
        const bundle = JSON.parse(lines[0].slice('RESOURCE_PAIRED_LOG:'.length));
        if (typeof bundle.baseline !== 'string' || typeof bundle.current !== 'string') throw new Error();
        result = compareProfileLogs(bundle.baseline, bundle.current);
      } catch { result = hold('交互実行の記録が不正です。'); }
    }
  } else {
    if (args.length !== 2 || args[0] === '--paired') throw new TypeError('基準と比較先の計測ログを指定してください。');
    result = compareProfileLogs(await read(args[0]), await read(args[1]));
  }
  process.stdout.write(JSON.stringify(result, null, 2) + '\n');
  process.exitCode = result.status === '正常' ? 0 : result.status === '増加' ? 1 : 2;
}
