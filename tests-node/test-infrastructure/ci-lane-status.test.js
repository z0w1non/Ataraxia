import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { buildCiLaneStatus, ciLaneDefinitions, assessCiMatrixReports, parseCiLaneEvidence } from '../support/ci-lane-status.js';

test('端末検査はWindowsとPOSIXそれぞれの実行結果を要求する', () => {
  for (const os of ['Windows', 'Linux', 'macOS']) {
    const report = buildCiLaneStatus({ os, steps: { hidden_console: { outcome: 'success' },
      posix_terminal: { outcome: 'failure' } } });
    const lane = report.lanes.find(({ id }) => id === 'background_terminal');
    assert.equal(lane.step_id, os === 'Windows' ? 'hidden_console' : 'posix_terminal');
    assert.equal(lane.status, os === 'Windows' ? 'success' : 'failure');
  }
});

test('CI証拠はJSON破損とファイル名の実行識別不一致を個別に報告する', () => {
  const report = buildCiLaneStatus({ os: 'Linux', nodeVersion: '22.x', runtimeVersion: '22.1.0',
    commit: 'a'.repeat(40), runId: '123', runAttempt: '1' });
  const name = 'ci-lanes-123-1-Linux-matrix-22.x.json';
  const result = parseCiLaneEvidence([{ name, text: JSON.stringify(report) },
    { name: 'ci-lanes-broken.json', text: '{' },
    { name: 'ci-lanes-invalid.json', text: '{"run_id":{"toString":null}}' },
    { name: 'ci-lanes-124-1-Linux-matrix-22.x.json', text: JSON.stringify(report) }]);
  assert.deepEqual(result.reports, [report]);
  assert.deepEqual(result.errors, ['invalid_json:ci-lanes-broken.json', 'filename_identity_mismatch:ci-lanes-invalid.json',
    'filename_identity_mismatch:ci-lanes-124-1-Linux-matrix-22.x.json']);
});

test('CI集約は壊れたレーン証拠を例外にせず不合格として報告する', () => {
  const identity = { commit: 'a'.repeat(40), runId: '123', runAttempt: '1' };
  const report = buildCiLaneStatus({ ...identity, os: 'Windows', nodeVersion: '22.x', runtimeVersion: '22.1.0' });
  for (const lane of [null, 42, {}, { step_id: '__proto__', status: 'success' }]) {
    const result = assessCiMatrixReports([{ ...report, complete: true, identity_complete: true, lanes: [lane] }], identity);
    assert.equal(result.complete, false);
    assert.ok(result.errors.some((error) => error.startsWith('invalid_lanes:')));
  }
});

test('CI集約は同一実行のWindows・Node組の成功を要求する', () => {
  const steps = Object.fromEntries(ciLaneDefinitions.flatMap(({ id, linuxStep, desktopStep, windowsStep }) =>
    [id, linuxStep, desktopStep, windowsStep].filter(Boolean).map((key) => [key, { outcome: 'success' }])));
  const identity = { commit: 'a'.repeat(40), runId: '123', runAttempt: '1' };
  const reports = ['Windows'].flatMap((os) => ['22.x', '24.x'].map((nodeVersion) =>
    buildCiLaneStatus({ ...identity, os, nodeVersion, runtimeVersion: nodeVersion.replace('.x', '.1.0'), steps })));
  const expected = { commit: identity.commit, runId: identity.runId, runAttempt: identity.runAttempt };
  assert.equal(assessCiMatrixReports(reports, expected).complete, true);
  for (const invalid of [reports.slice(1), [...reports, reports[0]],
    reports.map((report, i) => i ? report : { ...report, run_attempt: '2' }),
    reports.map((report, i) => i ? report : { ...report, runtime_version: '99.1.0' }),
    reports.map((report, i) => i ? report : { ...report, lanes: report.lanes.slice(1) }),
    reports.map((report, i) => i ? report : { ...report, lanes: [...report.lanes, report.lanes[0]] }),
    reports.map((report, i) => i ? report : { ...report, complete: false })]) {
    assert.equal(assessCiMatrixReports(invalid, expected).complete, false);
  }
});

test('CIは全組の台帳を同一実行として集約する独立ジョブを持つ', async () => {
  const workflow = await readFile(new URL('../../.github/workflows/node-platform-tests.yml', import.meta.url), 'utf8');
  const aggregate = workflow.split('  verify-platform-results:')[1];
  assert.ok(aggregate);
  assert.match(aggregate, /needs: \[node-tests\]/u);
  assert.match(aggregate, /actions\/download-artifact@/u);
  assert.match(aggregate, /run: node tests-node\/run-ci-matrix-verification\.js/u);
});

test('CI台帳は指定Node版と実行Node版の不一致を完了としない', () => {
  const steps = Object.fromEntries(ciLaneDefinitions.map(({ id, linuxStep }) => [linuxStep ?? id, { outcome: 'success' }]));
  const input = { os: 'Linux', nodeVersion: '22.x', runtimeVersion: '24.1.0', commit: 'a'.repeat(40),
    runId: '123', runAttempt: '1', steps };
  assert.equal(buildCiLaneStatus(input).complete, false);
  assert.equal(buildCiLaneStatus({ ...input, runtimeVersion: '22.1.0' }).complete, true);
  for (const runtimeVersion of ['22.1.0garbage', '22.1', '22.1.0\\ninvalid']) {
    assert.equal(buildCiLaneStatus({ ...input, runtimeVersion }).complete, false, runtimeVersion);
  }
  assert.equal(buildCiLaneStatus({ ...input, runtimeVersion: '22.1.0', runId: '0' }).complete, false);
});

test('CI台帳は失敗・未実行・対象OSの経路を区別し成功を推測しない', () => {
  const report = buildCiLaneStatus({ os: 'Linux', nodeVersion: '24.x', runtimeVersion: '24.1.0', commit: 'abc',
    steps: { regular: { outcome: 'success' }, links: { outcome: 'failure' }, electron_node: { outcome: 'skipped' },
      electron_runtime_linux: { outcome: 'success' }, electron_runtime_desktop: { outcome: 'skipped' } } });
  const lanes = Object.fromEntries(report.lanes.map((lane) => [lane.id, lane]));
  assert.equal(lanes.regular.status, 'success');
  assert.equal(lanes.links.status, 'failure');
  assert.equal(lanes.electron_node.status, 'skipped');
  assert.equal(lanes.electron_runtime.status, 'success');
  assert.equal(lanes.electron_runtime.step_id, 'electron_runtime_linux');
  assert.equal(lanes.packaged.status, 'not_reported');
  assert.equal(report.complete, false);
  assert.equal(report.commit, 'abc');
});

test('CI台帳は全対象レーンの成功時だけ完了し未知の状態を成功にしない', () => {
  const steps = Object.fromEntries(ciLaneDefinitions.map(({ id, linuxStep }) => [linuxStep ?? id, { outcome: 'success' }]));
  const input = { os: 'Linux', nodeVersion: '24.x', runtimeVersion: '24.1.0', commit: 'a'.repeat(40),
    runId: '12345', runAttempt: '2', steps };
  assert.equal(buildCiLaneStatus(input).complete, true);
  assert.equal(buildCiLaneStatus(input).run_id, '12345');
  assert.equal(buildCiLaneStatus(input).run_attempt, '2');
  for (const key of ['commit', 'runId', 'runAttempt', 'runtimeVersion', 'nodeVersion']) {
    assert.equal(buildCiLaneStatus({ ...input, [key]: undefined }).complete, false, key);
  }
  steps.regular.outcome = 'cancelled';
  assert.equal(buildCiLaneStatus(input).complete, false);
  steps.regular.outcome = 'unexpected';
  assert.equal(buildCiLaneStatus(input).lanes.find(({ id }) => id === 'regular').status, 'not_reported');
});

test('CIワークフローは台帳の全レーンに識別子と常時記録処理を持つ', async () => {
  const workflow = await readFile(new URL('../../.github/workflows/node-platform-tests.yml', import.meta.url), 'utf8');
  const matrix = workflow;
  assert.match(matrix, /strategy:\s*\n\s+fail-fast: false/u,
    '一つのOSの失敗で他のOSの測定を中止しない');
  for (const { id, linuxStep, desktopStep, windowsStep } of ciLaneDefinitions) {
    for (const step of new Set([windowsStep ?? desktopStep ?? id])) {
      assert.match(matrix, new RegExp(`^        id: ${step}$`, 'mu'), step);
    }
  }
  assert.match(matrix, /if: always\(\)[\s\S]*CI_LANE_STEPS: \$\{\{ toJSON\(steps\) \}\}[\s\S]*run: node tests-node\/run-ci-lane-status\.js/u);
  assert.doesNotMatch(workflow, /windows-legacy-reference|run_tests\.ps1/u);
});

test('CIの独立検証レーンは先行テスト失敗後も実行し、準備失敗・取消時は開始しない', async () => {
  const workflow = await readFile(new URL('../../.github/workflows/node-platform-tests.yml', import.meta.url), 'utf8');
  const matrix = workflow.split('  windows-legacy-reference:')[0];
  const steps = matrix.split(/\n      - name: /u).slice(1);
  for (const { id, linuxStep, desktopStep, windowsStep } of ciLaneDefinitions.slice(3)) {
    for (const stepId of new Set([windowsStep ?? desktopStep ?? id])) {
      const step = steps.find((entry) => new RegExp(`^        id: ${stepId}$`, 'mu').test(entry));
      assert.ok(step, `${stepId} の工程が必要です`);
      assert.match(step, /if: \$\{\{ !cancelled\(\) && steps\.install\.outcome == 'success'/u,
        `${stepId} は依存導入後の独立工程として実行してください`);
    }
  }
});

test('GUIと配布スモークのCI期限は複数段階の実行時間を許容する', async () => {
  const workflow = await readFile(new URL('../../.github/workflows/node-platform-tests.yml', import.meta.url), 'utf8');
  const steps = workflow.split(/\n      - name: /u).slice(1);
  for (const [id, minutes] of [['visible_gui_desktop', 6],
    ['hidden_gui_desktop', 8], ['packaged_desktop', 7]]) {
    const step = steps.find((entry) => new RegExp(`^        id: ${id}$`, 'mu').test(entry));
    assert.ok(Number(step?.match(/timeout-minutes: (\d+)/u)?.[1]) >= minutes, `${id} の期限が短すぎます`);
  }
});

test('全件suiteとElectron Nodeの期限は規模に応じて分離しCIにも余裕を持たせる', async () => {
  const runner = await readFile(new URL('../run-test-and-prune.js', import.meta.url), 'utf8');
  const electron = await readFile(new URL('../run-electron-node-suite.js', import.meta.url), 'utf8');
  const workflow = await readFile(new URL('../../.github/workflows/node-platform-tests.yml', import.meta.url), 'utf8');
  const { resolveNodeTestSuiteTimeout } = await import('../node-test-execution-partitions.js');
  assert.equal(resolveNodeTestSuiteTimeout({ suiteIds: ['all'] }), 120_000);
  assert.equal(resolveNodeTestSuiteTimeout({ suiteIds: ['domain'] }), 20_000);
  assert.equal(resolveNodeTestSuiteTimeout({ suiteIds: ['gui-combined'], sandboxGuest: true }), 120_000);
  assert.match(runner, /resolveNodeTestSuiteTimeout\(/u);
  assert.match(electron, /SUITE_TIMEOUT_MS\s*=\s*120_000/u);
  for (const id of ['regular', 'electron_node']) {
    const step = workflow.split(/\n      - name: /u).find((entry) => new RegExp(`^        id: ${id}$`, 'mu').test(entry));
    assert.ok(Number(step?.match(/timeout-minutes: (\d+)/u)?.[1]) >= 5);
  }
});
