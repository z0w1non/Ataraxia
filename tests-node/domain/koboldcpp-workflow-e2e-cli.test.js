import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { readFile } from 'node:fs/promises';
import { parseLoopbackPort } from '../support/live-workflow-options.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const runner = path.join(root, 'tests-node', 'run-koboldcpp-workflow-e2e.js');

test('実モデル計測の生成設定はプロセス終了後の保存処理から参照できる', async () => {
  const source = await readFile(runner, 'utf8');
  const setup = source.indexOf('let generationSettings = { configuration_resolved: false };');
  const assignment = source.indexOf('generationSettings = { ...plannedCompletionConfig.override');
  const startup = source.indexOf('const startup = await processApplication.start()');
  const save = source.indexOf('const artifact = createCoreWorkflowMeasurementArtifact');
  assert.ok(setup >= 0 && assignment > setup && startup > assignment && save > startup);
});

test('real-model E2E は既定の default-user リソース配置を崩さない', async () => {
  const source = await readFile(runner, 'utf8');
  assert.doesNotMatch(source, /resources_root:\s*path\.join\(repositoryRoot,\s*'data'\)/u);
  assert.match(source, /resources_user:\s*'default-user'/u);
});

test('real-model Workflow E2E help is available without model configuration or side effects', () => {
  const result = spawnSync(process.execPath, [runner, '--help'], { cwd: root, encoding: 'utf8', timeout: 5_000 });
  assert.equal(result.error, undefined);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /ATARAXIA_KOBOLDCPP_EXECUTABLE/u);
  assert.match(result.stdout, /--case <case-id>/u);
  assert.match(result.stdout, /--all/u);
  assert.match(result.stdout, /ATARAXIA_KOBOLDCPP_PORT/u);
});

test('固定ポートの境界値と不正な表記を実プロセスなしで検証する', () => {
  assert.equal(parseLoopbackPort(undefined), undefined);
  assert.equal(parseLoopbackPort('1'), 1);
  assert.equal(parseLoopbackPort('65535'), 65535);
  for (const port of ['', '0', '65536', '5001x', '1e3']) {
    assert.throws(() => parseLoopbackPort(port), { code: 'SMOKE_PORT_INVALID' });
  }
});

test('実モデルE2Eの不正な固定ポートはモデル確認や通信前に拒否する', () => {
  for (const port of ['0', '5001x']) {
    const result = spawnSync(process.execPath, [runner, '--case', 'review-to-apply',
      '--benchmark-file', 'review-improvement-benchmark.json'], { cwd: root, encoding: 'utf8', timeout: 5_000,
      env: { ...process.env, ATARAXIA_KOBOLDCPP_PORT: port, ATARAXIA_KOBOLDCPP_EXECUTABLE: '' } });
    assert.equal(result.status, 1);
    assert.deepEqual(JSON.parse(result.stderr), { error_code: 'SMOKE_PORT_INVALID' });
  }
});

test('real-model Workflow E2E rejects implicit runs before checking or creating model workspaces', () => {
  const result = spawnSync(process.execPath, [runner], { cwd: root, encoding: 'utf8', timeout: 5_000,
    env: { ...process.env, ATARAXIA_KOBOLDCPP_EXECUTABLE: '', ATARAXIA_KOBOLDCPP_MODEL: '' } });
  assert.equal(result.error, undefined);
  assert.equal(result.status, 1);
  assert.deepEqual(JSON.parse(result.stderr), { error_code: 'LIVE_WORKFLOW_OPTIONS_REQUIRED' });
});

test('real-model Workflow E2E reports missing KoboldCpp and model configuration without starting a process', () => {
  const result = spawnSync(process.execPath, [runner, '--case', 'hold-034'], { cwd: root, encoding: 'utf8', timeout: 5_000,
    env: { ...process.env, ATARAXIA_KOBOLDCPP_EXECUTABLE: '', ATARAXIA_KOBOLDCPP_MODEL: '' } });
  assert.equal(result.error, undefined);
  assert.equal(result.status, 1);
  assert.deepEqual(JSON.parse(result.stderr), { error_code: 'MODEL_EXECUTABLE_NOT_CONFIGURED' });
});
