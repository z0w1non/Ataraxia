import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const runner = path.join(root, 'tests-node', 'run-koboldcpp-workflow-e2e.js');

test('real-model Workflow E2E help is available without model configuration or side effects', () => {
  const result = spawnSync(process.execPath, [runner, '--help'], { cwd: root, encoding: 'utf8', timeout: 5_000 });
  assert.equal(result.error, undefined);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /ATARAXIA_KOBOLDCPP_EXECUTABLE/u);
  assert.match(result.stdout, /--case <case-id>/u);
  assert.match(result.stdout, /--all/u);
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
