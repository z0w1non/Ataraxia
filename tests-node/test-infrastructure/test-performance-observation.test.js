import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { lstat, mkdir, readFile, realpath, readdir, rmdir, unlink, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { writePerformanceRecord, readPerformanceRecords, summarizeResourceObservation } from './test-performance-store.js';
import performanceReporter, { createSlowCaseIdentifier } from './node-test-performance-reporter.js';
import { summarizeTapFailures, summarizeTapTotals, summarizeTapExecution } from '../tap-failure-summary.js';
import { summarizeDurations, systemBusyFraction, assessPerformanceHistory, summarizeCaseEvents, extractGuiPerformance, extractGuiDetailPerformance, extractSharedHoverTiming, extractSharedHoverCounts, buildPerformanceReport, createTestPhaseRecorder, extractGuiOperationTimings, summarizePerformanceOutcomes, summarizeGuiCheckEvidence } from './test-performance-observation.js';

test('性能集計は失敗率と期限超過を分け欠測をゼロにしない', () => {
  const result = summarizePerformanceOutcomes([
    { counts: { tests: 5, pass: 3, fail: 1, skipped: 1 }, timed_out: false,
      resources: { parent_cpu_us: 20, parent_rss_end_bytes: 100 }, system_busy_fraction: 0.5 },
    { counts: { tests: 2, pass: 2, fail: 1, skipped: 0 }, timed_out: true }, {},
  ]);
  assert.deepEqual(result.counts, { tests: 5, pass: 3, fail: 1, skipped: 1 });
  assert.equal(result.failure_rate, 0.25);
  assert.equal(result.missing_counts, 2);
  assert.equal(result.timed_out, 1);
  assert.equal(result.missing_timeout, 1);
  assert.equal(result.parent_cpu_us.p50, 20);
  assert.equal(result.parent_rss_end_bytes.missing, 2);
  assert.equal(summarizePerformanceOutcomes([{}]).failure_rate, null);
});

test('ホバー再利用の集計は整合した件数だけを保存する', () => {
  const entry = { measured: 5, changed: [], restored: true,
    reuseEvaluation: { total: 5, selected: 3, repeated: 2, mismatched: 1, signature: '非保存' } };
  const read = (reuseEvaluation) => extractSharedHoverCounts({ sharedHoverLayouts: { settings: { ...entry, reuseEvaluation } } }).settings;
  assert.deepEqual(read(entry.reuseEvaluation).reuse_evaluation, { total: 5, selected: 3, repeated: 2, mismatched: 1 });
  assert.equal(read({ total: 5, selected: 4, repeated: 2, mismatched: 0 }).reuse_evaluation, null);
  assert.equal(read({ total: 5, selected: 3, repeated: 2, mismatched: 3 }).reuse_evaluation, null);
});

test('TAP集計は欠測・重複・不整合を成功件数にしない', () => {
  const summary = '# tests 3\n# pass 2\n# fail 0\n# skipped 1\n# todo 0\n';
  assert.deepEqual(summarizeTapTotals(summary, 1), { tests: 3, pass: 2, fail: 0, skipped: 1 });
  assert.deepEqual(summarizeTapTotals(summary + summary, 2), { tests: 6, pass: 4, fail: 0, skipped: 2 });
  for (const output of [summary.replace('# fail 0\n', ''), summary + '# pass 2\n',
    summary.replace('# tests 3', '# tests 4'), summary.replace('# pass 2', '# pass 9007199254740992')]) {
    assert.equal(summarizeTapTotals(output, 1), null);
  }
  assert.equal(summarizeTapTotals(summary, 2), null);
});

test('失敗で後続バッチを停止した場合だけ実行済み集計を保持する', () => {
  const failure = '# tests 3\n# pass 1\n# fail 2\n# skipped 0\n';
  const success = '# tests 3\n# pass 3\n# fail 0\n# skipped 0\n';
  const options = { plannedBatches: 2, executedBatches: 1, exitCode: 1 };
  assert.deepEqual(summarizeTapExecution(failure, options), { tests: 3, pass: 1, fail: 2, skipped: 0 });
  assert.equal(summarizeTapExecution(success, options), null);
  assert.equal(summarizeTapExecution(failure, { ...options, exitCode: 0 }), null);
  assert.equal(summarizeTapExecution(failure, { ...options, executedBatches: 0 }), null);
  assert.equal(summarizeTapExecution(failure, { ...options, executedBatches: 2 }), null);
});

test('GUI操作時間は許可した段階の件数と失敗だけを抽出する', () => {
  const operationTimings = [{ stage: 'ipc-handler', count: 3, failed: 1, elapsed_ms: 12, text: '秘密' },
    { stage: 'unknown', count: 1, failed: 0, elapsed_ms: 1 },
    { stage: 'accessibility-tree', count: 1, failed: 2, elapsed_ms: 1 },
    { stage: 'page-capture', count: 1, failed: 0, elapsed_ms: 2 }];
  assert.deepEqual(extractGuiOperationTimings('ATARAXIA_HIDDEN_UI_RESULT:' + JSON.stringify({ operationTimings })),
    [{ stage: 'ipc-handler', count: 3, failed: 1, elapsed_ms: 12 }, { stage: 'page-capture', count: 1, failed: 0, elapsed_ms: 2 }]);
  assert.deepEqual(extractGuiOperationTimings('invalid'), []);
});

test('共有ホバーの同一DOM再観測数は総件数と一致するときだけ記録する', () => {
  const entry = { measured: 3, changed: [], restored: true, identityCounts: { unique: 2, repeated: 1 } };
  assert.deepEqual(extractSharedHoverCounts({ sharedHoverLayouts: { projects: entry } }).projects.identity_counts,
    { unique: 2, repeated: 1 });
  assert.equal(extractSharedHoverCounts({ sharedHoverLayouts: { projects: { ...entry,
    identityCounts: { unique: 8, repeated: 1 } } } }).projects.identity_counts, null);
});

test('共有ホバーの代表候補と見逃しは有効な比較件数だけを記録する', () => {
  const entry = { measured: 4, changed: [{ controlIndex: 2 }], restored: true,
    representative: { selected: 2, missed: 1, matched: false } };
  const read = (representative) => extractSharedHoverCounts({ sharedHoverLayouts: { projects: { ...entry, representative } } }).projects;
  assert.deepEqual(read(entry.representative).representative, entry.representative);
  assert.equal(read({ selected: 5, missed: 0, matched: true }).representative, null);
  assert.equal(read({ selected: 2, missed: 1, matched: true }).representative, null);
  assert.equal(read({ selected: 2, missed: 2, matched: false }).representative, null);
});

test('資源観測は親プロセスの差分とシステムの端点を区別し欠測を保持する', () => {
  const before = { cpu: { user: 10, system: 4 }, io: { read: 2, write: 3 }, rss: 100, free_memory: 900 };
  const after = { cpu: { user: 30, system: 7 }, io: { read: 4, write: 3 }, rss: 120, free_memory: 800 };
  assert.deepEqual(summarizeResourceObservation(before, after), { parent_cpu_us: 23, parent_fs_reads: 2,
    parent_fs_writes: 0, parent_rss_start_bytes: 100, parent_rss_end_bytes: 120,
    system_free_start_bytes: 900, system_free_end_bytes: 800 });
  assert.equal(summarizeResourceObservation(before, { ...after, io: null }).parent_fs_reads, null);
  assert.equal(summarizeResourceObservation(before, { ...after, cpu: { user: 1, system: 0 } }).parent_cpu_us, null);
});

test('GUI詳細記録は成功と失敗の両方から許可された数値と段階だけを抽出する', () => {
  const details = [{ parent: 'conversation', stage: 'paging', elapsed_ms: 12, cpu_us: 3, rss_bytes: 99, text: '秘密' },
    { parent: '../secret', stage: 'bad', elapsed_ms: 1 }];
  const expected = [{ parent: 'conversation', stage: 'paging', elapsed_ms: 12, cpu_us: 3, rss_bytes: 99 }];
  assert.deepEqual(extractGuiDetailPerformance('ATARAXIA_HIDDEN_UI_RESULT:' + JSON.stringify({ detailTimings: details })), expected);
  assert.deepEqual(extractGuiDetailPerformance('ATARAXIA_HIDDEN_UI_DETAILS:' + JSON.stringify(details)), expected);
  assert.deepEqual(extractGuiDetailPerformance('ATARAXIA_HIDDEN_UI_DETAILS:{bad'), []);
});
import { parseWindowsResourceProfile, summarizeResourceProfiles, resourceProfileFingerprint, createResourceProfileContext, estimateExternalCpuFraction } from './windows-resource-profile.js';

test('Job外CPU負荷は系全体からJobを引き、不整合と欠測を保留する', () => {
  const sample = { exit_code: 0, elapsed_ms: 100, cpu_us: 20, peak_working_set_bytes: 200,
    read_bytes: 10, write_bytes: 10, read_ops: 1, write_ops: 1, samples: 2,
    system_total_us: 100, system_busy_us: 70 };
  assert.equal(estimateExternalCpuFraction(sample), 0.5);
  assert.equal(estimateExternalCpuFraction({ ...sample, cpu_us: 80 }), null);
  assert.equal(estimateExternalCpuFraction({ ...sample, system_total_us: null }), null);
  assert.equal(parseWindowsResourceProfile('RESOURCE_PROFILE:' + JSON.stringify({ ...sample, system_busy_us: 101 })), null);
  const summary = summarizeResourceProfiles([sample, { ...sample, system_total_us: null, system_busy_us: null }]);
  assert.equal(summary.external_cpu_fraction.p50, 0.5);
  assert.equal(summary.external_cpu_fraction.missing, 1);
});
import { testEvidenceFingerprint } from './test-performance-observation.js';

test('事前実行はOSキャッシュの温度を保証しない', () => {
  assert.deepEqual(createResourceProfileContext({ suite: 'regular', cache_state: 'unknown' }), {
    suite: 'regular', cache_state: 'unknown', observation_phase: 'after-warmup', cache_state_source: 'unverified',
  });
  assert.equal(createResourceProfileContext({ cache_state: 'cold' }).cache_state, 'unknown');
  assert.equal(createResourceProfileContext({ cache_state: 'warm' }).cache_state_source, 'declared');
  assert.deepEqual(createResourceProfileContext({ suite: 'regular', cache_state: 'cold' }, 'first'), {
    suite: 'regular', cache_state: 'cold', observation_phase: 'first', cache_state_source: 'declared',
  });
  assert.equal(createResourceProfileContext({ cache_state: 'unknown' }, 'first').cache_state_source, 'unverified');
  assert.throws(() => createResourceProfileContext({}, 'unknown'), TypeError);
});

test('検証証拠の指紋は入力内容・名前・削除を識別し順序に依存しない', () => {
  const inputs = [['tests-node/a.test.js', 'one'], ['package.json', 'two']];
  assert.equal(testEvidenceFingerprint(inputs), testEvidenceFingerprint(inputs.toReversed()));
  assert.notEqual(testEvidenceFingerprint(inputs), testEvidenceFingerprint(inputs.slice(1)));
  assert.notEqual(testEvidenceFingerprint(inputs), testEvidenceFingerprint([inputs[0], ['package.json', 'changed']]));
  assert.notEqual(testEvidenceFingerprint(inputs), testEvidenceFingerprint([inputs[0], ['other.json', 'two']]));
  assert.throws(() => testEvidenceFingerprint([inputs[0], inputs[0]]), TypeError);
});

test('資源計測の指紋は静的資産の変更と削除を識別し順序に依存しない', () => {
  const entries = [['configs/a.json', Buffer.from('a')], ['assets/b.svg', Buffer.from('b')]];
  const hash = (files) => resourceProfileFingerprint('source', files);
  assert.equal(hash(entries), hash(entries.toReversed()));
  assert.notEqual(hash(entries), hash(entries.slice(1)));
  assert.notEqual(hash(entries), hash([entries[0], ['assets/b.svg', Buffer.from('changed')]]));
  assert.notEqual(hash(entries), resourceProfileFingerprint('other', entries));
});

test('Windows資源計測は固定suiteを所有領域のネイティブ補助から実行して清掃する', async () => {
  const source = await readFile(new URL('../../scripts/profile-test-resources.js', import.meta.url), 'utf8');
  assert.match(source, /spawnSync\(executable, \[process\.execPath, suite, root\]/u);
  assert.match(source, /await realpath\(directory\) !== directory/u);
  assert.match(source, /await readFile\(marker, 'utf8'\) !== id/u);
  assert.match(source, /info\.isSymbolicLink\(\) \|\| info\.nlink !== 1/u);
});

test('Windows資源計測は会話差分を専用の固定対象として選択できる', async () => {
  const script = await readFile(new URL('../../scripts/profile-test-resources.js', import.meta.url), 'utf8');
  const native = await readFile(new URL('../../scripts/windows-test-resource-profiler.cs', import.meta.url), 'utf8');
  assert.match(script, /\['regular', 'links', 'ui', 'media', 'conversation'\]/u);
  assert.match(native, /case "conversation": command = "tests-node\/run-electron-hidden-ui-smoke\.js conversation"/u);
  assert.match(script, /GUI_HIDDEN_EVIDENCE:/u);
});

const context = { suite: 'all:regular', node: 'v22', platform: 'win32', mode: 'full', cache_state: 'warm' };
const run = (elapsed, busy = 0.3, overrides = {}) => ({
  schema_version: 1, context, status: 'passed', elapsed_ms: elapsed,
  system_busy_fraction: busy, files: [{ file: 'a.test.js', elapsed_ms: elapsed, passed: true }], ...overrides,
});
const runs = (elapsed, busy) => Array.from({ length: 5 }, () => run(elapsed, busy));

test('Windows資源記録は欠測と不正値を拒否し計測範囲を保持する', () => {
  const sample = { exit_code: 0, elapsed_ms: 100, cpu_us: 50, peak_working_set_bytes: 200,
    read_bytes: 10, write_bytes: 20, read_ops: 1, write_ops: 2, samples: 3 };
  assert.deepEqual(parseWindowsResourceProfile('RESOURCE_PROFILE:' + JSON.stringify(sample)), sample);
  assert.equal(parseWindowsResourceProfile('RESOURCE_PROFILE:{bad'), null);
  assert.equal(parseWindowsResourceProfile('RESOURCE_PROFILE:' + JSON.stringify({ ...sample, cpu_us: null })), null);
  assert.equal(summarizeResourceProfiles([sample, { ...sample, exit_code: 1 }]).count, 1);
  assert.equal(summarizeResourceProfiles([sample]).metrics.read_bytes.p50, 10);
  assert.equal(summarizeResourceProfiles([sample, { ...sample, read_bytes: 20 }]).metrics.read_bytes.min, 10);
  assert.equal(summarizeResourceProfiles([]).metrics.read_bytes.min, null);
});

test('実行段階の時間は重複せず未実行の段階を加算しない', () => {
  let time = 10;
  const recorder = createTestPhaseRecorder(() => time);
  time = 15;
  recorder.mark('selection');
  time = 27;
  recorder.mark('execution');
  time = 30;
  assert.deepEqual(recorder.mark('reporting'), { stage: 'reporting', elapsed_ms: 3 });
  assert.deepEqual(recorder.snapshot(), [
    { stage: 'selection', elapsed_ms: 5 }, { stage: 'execution', elapsed_ms: 12 },
    { stage: 'reporting', elapsed_ms: 3 },
  ]);
  assert.throws(() => recorder.mark('selection'));
});

test('遅いケースの識別子は上位候補だけ生成し同時間は先のケースを保持する', () => {
  const hashed = [];
  const identify = createSlowCaseIdentifier({ limit: 2, normalizeFile: (file) => file === 'valid' ? file : null,
    digest: (name) => { hashed.push(name); return name; } });
  const event = (name, duration_ms, file = 'valid', line = 1) => ({ name, file, line, details: { duration_ms } });
  assert.equal(identify(event('first', 10)), 'first');
  assert.equal(identify(event('second', 20)), 'second');
  assert.equal(identify(event('invalid', 100, 'outside')), null);
  assert.equal(identify(event('missing-line', 100, 'valid', 0)), null);
  assert.equal(identify(event('tie', 10)), null);
  assert.equal(identify(event('slow', 30)), 'slow');
  assert.equal(identify(event('fast', 2)), null);
  assert.deepEqual(hashed, ['first', 'second', 'slow']);
});

test('時間分布は空集合と外れ値を区別し元の値を変更しない', () => {
  const values = [100, 10, 20, 30, 40];
  assert.deepEqual(summarizeDurations(values), { count: 5, p50: 30, p90: 76, p95: 88, max: 100 });
  assert.deepEqual(values, [100, 10, 20, 30, 40]);
  assert.equal(summarizeDurations([]).p50, null);
  assert.throws(() => summarizeDurations([NaN]));
});

test('システムCPU差分は参考値とし欠測や逆行を未知にする', () => {
  assert.equal(systemBusyFraction({ idle: 10, total: 100 }, { idle: 30, total: 140 }), 0.5);
  assert.equal(systemBusyFraction(null, null), null);
  assert.equal(systemBusyFraction({ idle: 10, total: 100 }, { idle: 9, total: 110 }), null);
});

test('回帰は条件一致と十分な低混雑標本を要求し失敗を隠さない', () => {
  assert.equal(assessPerformanceHistory(runs(100), runs(400)).status, '増加候補');
  assert.equal(assessPerformanceHistory(runs(100), runs(100)).status, '変化なし');
  assert.equal(assessPerformanceHistory(runs(100), runs(400, 0.95)).status, '保留');
  assert.equal(assessPerformanceHistory(runs(100), runs(400, null)).status, '保留');
  assert.equal(assessPerformanceHistory(runs(100), [run(400)]).status, '保留');
  assert.equal(assessPerformanceHistory(runs(100), runs(400).map((r) => ({ ...r, status: 'timeout' }))).status, '保留');
  assert.equal(assessPerformanceHistory(runs(100), runs(400).map((r) => ({ ...r, context: { ...context, node: 'v24' } }))).status, '保留');
  assert.equal(assessPerformanceHistory(runs(100), runs(400).map((r) => ({ ...r, files: [] }))).status, '保留');
  assert.equal(assessPerformanceHistory(runs(100).map((r) => ({ ...r, context: { ...context, cache_state: 'unknown' } })),
    runs(400).map((r) => ({ ...r, context: { ...context, cache_state: 'unknown' } }))).status, '保留');
});

test('資源比較は親CPUと終了時RSSの分布と欠測を区別する', () => {
  const baseline = runs(100).map((run) => ({ ...run, resources: { parent_cpu_us: 1000, parent_rss_end_bytes: 4096 } }));
  const current = runs(100).map((run, index) => ({ ...run,
    resources: index ? { parent_cpu_us: 2000, parent_rss_end_bytes: 8192 } : {} }));
  const result = assessPerformanceHistory(baseline, current);
  assert.equal(result.resources.parent_cpu_us.baseline.p50, 1000);
  assert.equal(result.resources.parent_cpu_us.current.p50, 2000);
  assert.equal(result.resources.parent_rss_end_bytes.current.missing, 1);
  assert.equal(result.resources.parent_rss_end_bytes.current.p50, 8192);
});

test('GUI必須検査の件数と失敗・期限超過を比較結果で失わない', () => {
  assert.deepEqual(summarizeGuiCheckEvidence({ count: 4, failed: ['focus'] }),
    { tests: 4, pass: 3, fail: 1, skipped: 0 });
  assert.equal(summarizeGuiCheckEvidence({ count: 1, failed: ['a', 'b'] }), null);
  assert.equal(summarizeGuiCheckEvidence({ count: 1, failed: null }), null);
  const before = runs(100).map((entry) => ({ ...entry, counts: { tests: 4, pass: 4, fail: 0, skipped: 0 }, timed_out: false }));
  const after = runs(100).map((entry, index) => ({ ...entry, status: index ? 'failed' : 'timeout', timed_out: !index,
    counts: { tests: 4, pass: 3, fail: 1, skipped: 0 } }));
  const comparison = assessPerformanceHistory(before, after);
  assert.equal(comparison.status, '保留');
  assert.equal(comparison.outcomes.baseline.failure_rate, 0);
  assert.equal(comparison.outcomes.current.failure_rate, 0.25);
  assert.equal(comparison.outcomes.current.timed_out, 1);
  assert.deepEqual(comparison.outcomes.current.statuses, { timeout: 1, failed: 4 });
  assert.equal(comparison.outcomes.current.passed_duration_ms.p50, null);
  assert.equal(comparison.outcomes.baseline.passed_duration_ms.p50, 100);
  assert.equal(assessPerformanceHistory(before, before.map((entry) => ({ ...entry, timed_out: true }))).status, '保留');
  assert.equal(assessPerformanceHistory(before, before.map((entry) => ({ ...entry, context: { ...context, node: 'v24' } }))).outcomes, null);
});

test('ケース集計は失敗を含め名前や本文を保存せずファイル単位にまとめる', () => {
  const result = summarizeCaseEvents([
    { type: 'test:pass', data: { file: 'a.test.js', name: '秘密', details: { duration_ms: 10 } } },
    { type: 'test:fail', data: { file: 'a.test.js', name: '秘密', details: { duration_ms: 20 } } },
    { type: 'test:pass', data: { file: 'b.test.js', details: { type: 'suite', duration_ms: 50 } } },
  ], (file) => file);
  assert.equal(result.cases.count, 2);
  assert.equal(result.files[0].file, 'a.test.js');
  assert.equal(result.files[0].failed, 1);
  assert.equal(JSON.stringify(result).includes('秘密'), false);
});

test('遅いケースは本文を含めずソース位置と識別子で調査できる', () => {
  const result = summarizeCaseEvents([
    { type: 'test:pass', data: { file: 'a.test.js', name: '秘密', line: 12, column: 3, case_id: 'abc',
      details: { duration_ms: 45 } } },
  ], (file) => file);
  assert.deepEqual(result.slow_cases, [{ file: 'a.test.js', line: 12, column: 3, case_id: 'abc', elapsed_ms: 45, passed: true }]);
  assert.equal(JSON.stringify(result).includes('秘密'), false);
});

test('GUI時間は既知の結果から数値と段階だけを抽出し失敗時の部分記録も残す', () => {
  const output = 'ATARAXIA_HIDDEN_UI_RESULT:{"stageTimings":[{"stage":"settings","elapsed_ms":12,"cpu_us":5,"rss_bytes":99,"text":"秘密"}]}';
  assert.deepEqual(extractGuiPerformance(output), [{ stage: 'settings', elapsed_ms: 12, cpu_us: 5, rss_bytes: 99 }]);
  assert.deepEqual(extractGuiPerformance('ATARAXIA_HIDDEN_UI_TIMING:[{"stage":"project","elapsed_ms":3}]'),
    [{ stage: 'project', elapsed_ms: 3, cpu_us: null, rss_bytes: null }]);
  assert.deepEqual(extractGuiPerformance('ATARAXIA_FOCUSED_GUI_RESULT:{bad'), []);
  assert.deepEqual(extractGuiPerformance('ATARAXIA_FOCUSED_GUI_RESULT:{"stages":[{"stage":"../secret","elapsed_ms":2}]}'), []);
});

test('継続報告は失敗を数え、条件別に分け、観測不足を明示する', () => {
  const report = buildPerformanceReport([...runs(100), run(500, 0.9, { status: 'timeout' }),
    run(20, 0.2, { context: { ...context, node: 'v24' } })]);
  assert.equal(report.groups.length, 2);
  assert.equal(report.groups[0].statuses.timeout, 1);
  assert.equal(report.groups[0].duration_ms.count, 5);
  assert.equal(report.groups[0].comparison.status, '保留');
  assert.equal(report.groups[0].slow_files[0].file, 'a.test.js');
});

test('空のチェックアウトでも専用記録先を作り所有マーカーを検証する', async () => {
  const parent = await realpath(os.tmpdir());
  const id = randomUUID();
  const root = path.join(parent, 'ataraxia-test-performance-' + id);
  await mkdir(root);
  const marker = path.join(root, '.test-owner');
  await writeFile(marker, id, { flag: 'wx' });
  try {
    const recordId = await writePerformanceRecord(root, { ...run(100), recorded_at: new Date().toISOString() });
    const stored = JSON.parse(await readFile(path.join(root, 'runtime', 'test-performance', 'run-' + recordId + '.json'), 'utf8'));
    assert.equal(stored.id, recordId);
    assert.equal(stored.owner, 'ataraxia-test-performance-v1');
    const history = await readPerformanceRecords(path.join(root, 'runtime', 'test-performance'));
    assert.equal(history.invalid, 0);
    assert.deepEqual(history.records.map((entry) => entry.id), [recordId]);
  } finally {
    assert.equal(await realpath(root), root);
    assert.equal(await readFile(marker, 'utf8'), id);
    const directory = path.join(root, 'runtime', 'test-performance');
    for (const candidate of [path.join(root, 'runtime'), directory]) {
      try {
        const info = await lstat(candidate);
        assert.ok(info.isDirectory() && !info.isSymbolicLink()
          && !(typeof info.attributes === 'number' && (info.attributes & 0x400)));
        assert.equal(await realpath(candidate), candidate);
      } catch (error) { if (error.code !== 'ENOENT') throw error; }
    }
    let entries = [];
    try { entries = await readdir(directory); } catch (error) { if (error.code !== 'ENOENT') throw error; }
    for (const name of entries) {
      const target = path.join(directory, name);
      const info = await lstat(target);
      assert.ok(info.isFile() && !info.isSymbolicLink() && info.nlink === 1);
      assert.ok(name === '.owner' || /^run-[0-9a-f-]{36}\.json$/u.test(name));
      await unlink(target);
    }
    try { await rmdir(directory); } catch (error) { if (error.code !== 'ENOENT') throw error; }
    try { await rmdir(path.join(root, 'runtime')); } catch (error) { if (error.code !== 'ENOENT') throw error; }
    await unlink(marker);
    await rmdir(root);
  }
});

test('通常報告は成功の個別出力を省き失敗位置と件数を保持する', async () => {
  async function* events() {
    yield { type: 'test:pass', data: { file: 'tests-node/a.test.js', name: '成功の詳細', details: { duration_ms: 2 } } };
    yield { type: 'test:fail', data: { file: 'tests-node/a.test.js', name: '失敗', line: 12, column: 1,
      details: { duration_ms: 3, error: new Error('原因') } } };
    yield { type: 'test:summary', data: { success: false, counts: { tests: 2, passed: 1, failed: 1, skipped: 0 } } };
  }
  let output = '';
  for await (const chunk of performanceReporter(events())) output += chunk;
  assert.doesNotMatch(output, /成功の詳細/u);
  assert.match(output, /^# tests 2$/mu);
  assert.equal(summarizeTapFailures(output).count, 1);
  assert.match(output, /a\.test\.js:12:1/u);
});

test('遅いケース上位の識別子と順序は全件識別時と一致する', async () => {
  const cases = Array.from({ length: 80 }, (_, index) => ({
    name: 'case-' + index, file: 'tests-node/a.test.js', line: index + 1,
    details: { duration_ms: (index * 17) % 31 },
  }));
  async function* events() {
    for (const data of cases) yield { type: 'test:pass', data };
    yield { type: 'test:summary', data: { counts: { tests: 80, passed: 80, failed: 0, skipped: 0 } } };
  }
  let output = '';
  for await (const chunk of performanceReporter(events())) output += chunk;
  const result = JSON.parse(output.split('\n').find((line) => line.startsWith('# TEST_PERFORMANCE_CASES:'))
    .slice('# TEST_PERFORMANCE_CASES:'.length));
  const expected = [...cases].sort((a, b) => b.details.duration_ms - a.details.duration_ms).slice(0, 20)
    .map(({ name }) => createHash('sha256').update(name).digest('hex').slice(0, 16));
  assert.deepEqual(result.slow_cases.map(({ case_id }) => case_id), expected);
});

test('ホバー監査の段階時間を既存のGUI詳細記録へ収め欠測を除外する', () => {
  const result = { detailTimings: [], sharedHoverLayouts: {
    projects: { timing: { total_ms: 20, renderer_ms: 12, debugger_ms: 4, observation_ms: 8 } },
    dialogs: { timing: { total_ms: -1 } }, ignored: { timing: { total_ms: 100 } },
  } };
  const details = extractGuiDetailPerformance('ATARAXIA_HIDDEN_UI_RESULT:' + JSON.stringify(result));
  assert.deepEqual(details.map(({ parent, stage, elapsed_ms }) => [parent, stage, elapsed_ms]), [
    ['shared-hover', 'projects-total', 20], ['shared-hover', 'projects-renderer', 12],
    ['shared-hover', 'projects-debugger', 4], ['shared-hover', 'projects-observation', 8],
  ]);
  const separate = extractSharedHoverTiming(result);
  assert.deepEqual(separate, details);
});

test('ホバー対象数は欠測とゼロを区別し表示名を保存しない', () => {
  const counts = extractSharedHoverCounts({ sharedHoverLayouts: {
    projects: { measured: 5, changed: [], restored: true },
    dialogs: { measured: 0, visited: 0, changed: [], restored: true },
    menus: { measured: 7, visited: 3, changed: [{ controlIndex: 2 }], restored: false },
    settings: { measured: -1 }, ignored: { measured: 99 },
  } });
  assert.deepEqual(counts, { projects: { measured: 5, changed: 0, restored: true, visited: null },
    dialogs: { measured: 0, changed: 0, restored: true, visited: 0 },
    menus: { measured: 7, changed: 1, restored: false, visited: 3 } });
  assert.equal(extractSharedHoverCounts(null), null);
});

test('メニュー種別の監査数を保存し不整合や未知の種別を欠測にする', () => {
  const menus = { measured: 7, visited: 2, changed: [], restored: true,
    byKind: { 'session-menu': { menus: 1, controls: 4, missing_controls: 0 },
      'session-export': { menus: 1, controls: 3, missing_controls: 0 } } };
  const read = () => extractSharedHoverCounts({ sharedHoverLayouts: { menus } }).menus.by_kind;
  assert.deepEqual(read(), { 'session-menu': { menus: 1, controls: 4 }, 'session-export': { menus: 1, controls: 3 } });
  menus.byKind['session-export'].controls = 2;
  assert.equal(read(), null);
  menus.byKind['session-export'].controls = 3;
  menus.byKind.private = { menus: 0, controls: 0, missing_controls: 0 };
  assert.equal(read(), null);
});
