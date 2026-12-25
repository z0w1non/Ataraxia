import test from 'node:test';
import assert from 'node:assert/strict';
import { compareProfileLogs } from '../../scripts/compare-test-profiles.js';
import { createResourceProfileContext, summarizeResourceProfiles } from './windows-resource-profile.js';
import { fingerprintFullProfileInputs, normalizeHistoricalAuditInputs, requireMatchingFullWorkloads, snapshotFullProfileWorkload,
  validateFullProfileRun } from './full-profile-workload.js';
import { createTestUserDataEnvironment } from './test-user-data-environment.js';
import { mkdir, realpath, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';

function log({ elapsed = 1000, source = 'a', cache = 'warm', busy = 0.2, external = 0.1,
  count = 5, cases = 10, common = false, full = false, mutate = () => {} } = {}) {
  const context = createResourceProfileContext({ suite: 'regular', mode: 'resource-profile', node: 'v22',
    platform: 'win32', arch: 'x64', execution_environment: 'host', cpu_model: 'CPU', logical_cpus: 8,
    memory_bytes: 1024, cache_state: cache, source_sha256: source.repeat(64),
    ...(full ? { full_workload_sha256: 'd'.repeat(64), full_workload_input_count: 2,
      full_workload_test_count: 1, full_workload_partition: 'regular', full_workload_partition_file_count: 1,
      full_workload_definition_sha256: 'e'.repeat(64) } : {}),
    ...(common ? { corpus_sha256: 'c'.repeat(64), corpus_test_count: 1, corpus_input_count: 2,
      baseline_test_count: 2, current_test_count: 3 } : {}) });
  const profile = { exit_code: 0, elapsed_ms: elapsed, cpu_us: Math.round((busy - external) * 1000000),
    peak_working_set_bytes: 100, read_bytes: 20, write_bytes: 10, read_ops: 2, write_ops: 1, samples: 2,
    system_busy_fraction: busy, system_total_us: 1000000, system_busy_us: Math.round(busy * 1000000) };
  const measured = Array.from({ length: count }, () => ({ ...profile }));
  const summary = { context, first: { context: createResourceProfileContext(context, 'first'), profile },
    ...summarizeResourceProfiles(measured), busy: measured.map((entry) => entry.system_busy_fraction),
    results: [{ suite_id: common ? 'common:regular' : 'all:regular', test_file_count: 1, tests: cases, pass: cases, fail: 0, skipped: 0,
      ...(common ? { profile_corpus_sha256: 'c'.repeat(64) } : {}),
      exit_code: 0, timed_out: false, output_truncated: false }] };
  mutate(summary);
  return [{ run: 0, warmup: true, ...profile }, ...measured.map((entry, index) => ({ run: index + 1,
    warmup: false, ...entry }))].map((entry) => 'RESOURCE_OBSERVATION:' + JSON.stringify(entry))
    .concat('RESOURCE_SUMMARY:' + JSON.stringify(summary)).join('\n');
}

function pair(baseline = {}, current = {}) {
  const a = log(baseline), b = log({ source: 'b', ...current });
  const sources = { baseline: (baseline.source ?? 'a').repeat(64), current: (current.source ?? 'b').repeat(64) };
  const events = [];
  let time = 0;
  for (let run = 0; run <= (baseline.count ?? 5); run++) {
    for (const side of run === 0 || run % 2 === 1 ? ['baseline', 'current'] : ['current', 'baseline']) {
      events.push({ side, run, warmup: run === 0, start_ms: time, end_ms: time + 10000 });
      time += 10001;
    }
  }
  const metadata = { session_id: '12345678-1234-1234-1234-123456789abc', sources, events };
  return [a + '\nRESOURCE_PAIRING:' + JSON.stringify({ ...metadata, side: 'baseline' }),
    b + '\nRESOURCE_PAIRING:' + JSON.stringify({ ...metadata, side: 'current' })];
}

test('資源計測はソースが異なっても同条件の時間増加を検出する', () => {
  const result = compareProfileLogs(...pair({}, { elapsed: 1400 }));
  assert.equal(result.status, '増加');
  assert.deepEqual(result.regressions, [{ file: 'suite', before_ms: 1000, after_ms: 1400 }]);
  assert.equal(result.baseline.metrics.cpu_us.p50, 100000);
  assert.equal(compareProfileLogs(...pair({}, { elapsed: 1020 })).status, '正常');
});

test('未確認キャッシュは交互実行の証拠が必要で、外部負荷差や対象差は保留する', () => {
  assert.equal(compareProfileLogs(log({ cache: 'unknown' }), log({ cache: 'unknown' })).status, '保留');
  assert.equal(compareProfileLogs(...pair({ cache: 'unknown' }, { cache: 'unknown' })).status, '正常');
  assert.equal(compareProfileLogs(...pair({}, { busy: 0.95, external: 0.1 })).status, '正常');
  assert.equal(compareProfileLogs(...pair({}, { busy: 0.5, external: 0.4 })).status, '保留');
  assert.equal(compareProfileLogs(...pair({ busy: 0.8, external: 0.6 }, { busy: 0.8, external: 0.6 })).status, '保留');
  assert.equal(compareProfileLogs(...pair({}, { cases: 11 })).status, '保留');
  assert.equal(compareProfileLogs(log(), log({ busy: 0.5, external: 0.4 })).status, '保留');
  assert.equal(compareProfileLogs(log(), log({ cases: 11 })).status, '保留');
  assert.equal(compareProfileLogs(log(), log({ count: 4 })).status, '保留');
  assert.equal(compareProfileLogs(log(), log({ busy: 0.9 })).status, '保留');
});

test('順序証拠の改変と資源欠測を検出する', () => {
  const [a, b] = pair();
  assert.equal(compareProfileLogs(a, b.replace('"start_ms":0', '"start_ms":999999')).status, '保留');
  const missing = (value) => value.replaceAll('"system_total_us":1000000', '"system_total_us":null')
    .replaceAll('"system_busy_us":200000', '"system_busy_us":null');
  assert.equal(compareProfileLogs(missing(a), missing(b)).status, '保留');
});

test('共通コーパスの比較は全件の証拠と区別し指紋不一致を保留する', () => {
  const result = compareProfileLogs(...pair({ common: true }, { common: true }));
  assert.equal(result.status, '正常');
  assert.equal(result.comparison_scope.kind, 'common-test-corpus');
  assert.equal(result.comparison_scope.full_suite_coverage, false);
  assert.equal(compareProfileLogs(...pair({ common: true }, { common: false })).status, '保留');
  const broken = { common: true, mutate: (summary) => { summary.results[0].profile_corpus_sha256 = 'd'.repeat(64); } };
  assert.equal(compareProfileLogs(...pair({ common: true }, broken)).status, '保留');
});

test('全件区分の比較は入力と実行証拠が揃う場合だけ対象範囲を認める', () => {
  const result = compareProfileLogs(...pair({ full: true }, { full: true }));
  assert.equal(result.status, '正常');
  assert.equal(result.comparison_scope.kind, 'full-suite-partition');
  assert.equal(result.comparison_scope.full_partition_coverage, true);
  assert.equal(result.comparison_scope.full_suite_coverage, false);
  assert.equal(compareProfileLogs(...pair({ full: true }, {})).status, '保留');
  const broken = { full: true, mutate: (summary) => { summary.context.full_workload_partition_file_count = 2; } };
  assert.equal(compareProfileLogs(...pair({ full: true }, broken)).status, '保留');
  const different = { full: true, mutate: (summary) => {
    summary.context.full_workload_definition_sha256 = 'f'.repeat(64);
    summary.first.context.full_workload_definition_sha256 = 'f'.repeat(64);
  } };
  assert.equal(compareProfileLogs(...pair({ full: true }, different)).status, '保留');
});

test('全件入力は内容・名前・実行規則を固定し生成証跡を除外する', async (t) => {
  const repository = fileURLToPath(new URL('../../', import.meta.url));
  const owned = createTestUserDataEnvironment(repository, process.env, {
    compact: true, temporaryParent: await realpath(os.tmpdir()),
  });
  t.after(() => owned.cleanup());
  const directories = ['tests-node/evidence', 'tests-node/application', 'tests/data', 'scripts', 'docs',
    '.agents/skills', 'src/electron', 'locales', 'assets', 'data/default-user'];
  for (const name of directories) await mkdir(path.join(owned.root, name), { recursive: true });
  for (const name of ['package.json', 'package-lock.json', 'config.json', 'AGENTS.md', 'README.md',
    'tests-node/example.test.js', 'tests-node/application/cli-session-integration.test.js',
    'tests-node/helper.js', 'scripts/runner.js', 'src/electron/main.js', 'src/electron/gui-smoke-example.js']) {
    await writeFile(path.join(owned.root, name), 'initial', { flag: 'wx' });
  }
  const regular = await snapshotFullProfileWorkload(owned.root, 'regular');
  const links = await snapshotFullProfileWorkload(owned.root, 'links');
  assert.equal(regular.test_count, 2);
  assert.equal(regular.partition_file_count, 2);
  assert.equal(links.partition_file_count, 1);
  assert.equal(regular.sha256, links.sha256);
  await writeFile(path.join(owned.root, 'tests-node/evidence/result.json'), '{}');
  assert.deepEqual(await snapshotFullProfileWorkload(owned.root, 'regular'), regular);
  await writeFile(path.join(owned.root, 'tests-node/helper.js'), 'changed');
  const changed = await snapshotFullProfileWorkload(owned.root, 'regular');
  assert.notEqual(changed.sha256, regular.sha256);
  assert.throws(() => requireMatchingFullWorkloads(regular, changed));
  assert.throws(() => validateFullProfileRun(regular, [{ suite_id: 'all:regular', test_file_count: 1 }], []));
  const result = { suite_id: 'all:regular', test_file_count: 2, exit_code: 0, timed_out: false, output_truncated: false };
  const evidence = { suite_id: 'all:regular', stable: true, platform: 'win32', node: process.version,
    arch: process.arch, test_definitions_sha256: 'a'.repeat(64) };
  assert.equal(validateFullProfileRun(regular, [result], [evidence]), evidence.test_definitions_sha256);
  assert.throws(() => validateFullProfileRun(regular, [result], [{ ...evidence, stable: false }]));
  assert.equal(fingerprintFullProfileInputs([['a', Buffer.from('a')], ['b', Buffer.from('b')]]),
    fingerprintFullProfileInputs([['b', Buffer.from('b')], ['a', Buffer.from('a')]]));
  assert.throws(() => fingerprintFullProfileInputs([['a', Buffer.from('a')], ['a', Buffer.from('b')]]));
});

test('履歴比較は指定の読取方式と対応指紋だけを正規化する', () => {
  const file = 'tests-node/test-infrastructure/legacy-source-classification.test.js';
  const guard = 'tests-node/test-infrastructure/changed-module-dependencies.js';
  const reuse = 'tests-node/test-infrastructure/incremental-test-reuse.js';
  const source = "const readAuditSource = (file) => readFile(file, 'utf8');\r\n";
  const canonical = source.replace("const readAuditSource = (file) => readFile(file, 'utf8');",
    "const readAuditSource = createAuditSourceReader((file) => readFile(file, 'utf8'));");
  const hash = (text) => createHash('sha256').update(text.replace(/\r\n/gu, '\n')).digest('hex');
  const entry = (text, name = file) => "['" + name + "', '" + hash(text) + "']";
  const inputs = [[file, Buffer.from(source)], [guard, Buffer.from(entry(source))],
    [reuse, Buffer.from(entry(entry(source), guard))], ['other', Buffer.from('keep')]];
  const normalized = normalizeHistoricalAuditInputs(inputs);
  assert.equal(normalized[0][1].toString(), canonical);
  assert.equal(normalized[1][1].toString(), entry(canonical));
  assert.equal(normalized[2][1].toString(), entry(entry(canonical), guard));
  assert.equal(normalized[3][1].toString(), 'keep');
  assert.throws(() => normalizeHistoricalAuditInputs([[file, Buffer.from(source)], [guard, Buffer.from('wrong')],
    [reuse, Buffer.from(entry(entry(source), guard))]]));
  assert.throws(() => normalizeHistoricalAuditInputs([[file, Buffer.from(canonical)], [guard, Buffer.from(entry(source))],
    [reuse, Buffer.from(entry(entry(source), guard))]]));
});

test('破損した要約と観測順序を拒否し、従来の時間ログも扱う', () => {
  assert.equal(compareProfileLogs(log(), log({ mutate: (summary) => { summary.count++; } })).status, '保留');
  assert.equal(compareProfileLogs(log(), log().replace('"run":1', '"run":2')).status, '保留');
  assert.equal(compareProfileLogs(log(), 'RESOURCE_SUMMARY:{broken').status, '保留');
  const legacy = Array.from({ length: 3 }, () => 'TEST_PROFILE_CONTEXT:{"suite":"gui"}\n'
    + 'TEST_FILE_TIMINGS:[{"file":"a","elapsed_ms":100,"passed":true}]').join('\n');
  assert.equal(compareProfileLogs(legacy, legacy).status, '正常');
});
