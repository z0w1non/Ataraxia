import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { buildCiLaneStatus, ciLaneDefinitions } from '../support/ci-lane-status.js';

test('旧CI参照suiteは必要なPowerShell版を一時領域作成前に検査する', async () => {
  for (const name of ['run_tests.ps1', 'run_wpf_control_tests.ps1']) {
    const script = await readFile(new URL('../../tests/' + name, import.meta.url), 'utf8');
    assert.match(script.split(/\r?\n/u).slice(0, 3).join('\n'), /\n#requires -Version 7\.2$/iu, name);
  }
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
  const [matrix, legacy] = workflow.split('  windows-legacy-reference:');
  assert.match(matrix, /strategy:\s*\n\s+fail-fast: false/u,
    '一つのOSの失敗で他のOSの測定を中止しない');
  for (const { id, linuxStep, desktopStep } of ciLaneDefinitions) {
    for (const step of new Set([linuxStep ?? id, desktopStep ?? id])) {
      assert.match(matrix, new RegExp(`^        id: ${step}$`, 'mu'), step);
    }
  }
  assert.match(matrix, /if: always\(\)[\s\S]*CI_LANE_STEPS: \$\{\{ toJSON\(steps\) \}\}[\s\S]*run: node tests-node\/run-ci-lane-status\.js/u);
  assert.match(legacy, /id: legacy_tests/u);
  assert.match(legacy, /CI_LANE_JOB: legacy/u);
  const report = buildCiLaneStatus({ os: 'Windows', job: 'legacy', steps: { checkout: { outcome: 'success' },
    legacy_tests: { outcome: 'failure' } } });
  assert.equal(report.complete, false);
  assert.equal(report.lanes[1].status, 'failure');
});

test('CIの独立検証レーンは先行テスト失敗後も実行し、準備失敗・取消時は開始しない', async () => {
  const workflow = await readFile(new URL('../../.github/workflows/node-platform-tests.yml', import.meta.url), 'utf8');
  const matrix = workflow.split('  windows-legacy-reference:')[0];
  const steps = matrix.split(/\n      - name: /u).slice(1);
  for (const { id, linuxStep, desktopStep } of ciLaneDefinitions.slice(3)) {
    for (const stepId of new Set([linuxStep ?? id, desktopStep ?? id])) {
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
  for (const [id, minutes] of [['visible_gui_desktop', 5], ['visible_gui_linux', 5],
    ['hidden_gui_desktop', 3], ['hidden_gui_linux', 3], ['packaged_desktop', 6], ['packaged_linux', 6]]) {
    const step = steps.find((entry) => new RegExp(`^        id: ${id}$`, 'mu').test(entry));
    assert.ok(Number(step?.match(/timeout-minutes: (\d+)/u)?.[1]) >= minutes, `${id} の期限が短すぎます`);
  }
});

test('全件suiteとElectron Nodeの期限は規模に応じて分離しCIにも余裕を持たせる', async () => {
  const runner = await readFile(new URL('../run-test-and-prune.js', import.meta.url), 'utf8');
  const electron = await readFile(new URL('../run-electron-node-suite.js', import.meta.url), 'utf8');
  const workflow = await readFile(new URL('../../.github/workflows/node-platform-tests.yml', import.meta.url), 'utf8');
  assert.match(runner, /FULL_TEST_SUITE_TIMEOUT_MS\s*=\s*120_000/u);
  assert.match(runner, /suiteIds\.includes\('all'\)\s*\?\s*FULL_TEST_SUITE_TIMEOUT_MS\s*:\s*TEST_SUITE_TIMEOUT_MS/u);
  assert.match(electron, /SUITE_TIMEOUT_MS\s*=\s*120_000/u);
  for (const id of ['regular', 'electron_node']) {
    const step = workflow.split(/\n      - name: /u).find((entry) => new RegExp(`^        id: ${id}$`, 'mu').test(entry));
    assert.ok(Number(step?.match(/timeout-minutes: (\d+)/u)?.[1]) >= 5);
  }
});
