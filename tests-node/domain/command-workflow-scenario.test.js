import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createCommandScenarioPolicy, commandFixture, evaluateCommandWorkflow, commandScenarioSettings, renderCommandScenarioGoal, trustedCommandScenario } from '../support/command-workflow-scenario.js';
import { readFile } from 'node:fs/promises';
import { getExpectedCoreWorkflowRoles } from '../../src/domain/core-workflow-intent.js';
import { createCoreWorkflowMeasurementArtifact } from '../support/core-workflow-live-measurement.js';

const artifact = (content) => ({ path: commandFixture.path, content, sha256: createHash('sha256').update(content).digest('hex') });
const report = 'discount-pricing.json を修正しました。200 の10%は180です。テストは成功しました。';
const command = { command_id: 'run_project_tests', command: 'node --test trusted-check.js', exit_code: 0,
  timed_out: false, stdout: 'ataraxia-discount-regression', stderr: '' };
const run = { expectedCommand: command.command, before: [artifact(commandFixture.content)], after: [artifact('{"discount_divisor":100}')],
  executedRoles: ['core', 'executor', 'verifier', 'reporter'], responseText: report,
  roleResults: [{ role: 'executor', files_changed: [commandFixture.path], commands_run: [command] },
    { role: 'verifier', result: { verified: true, evidence: ['discount-pricing.json', 'ataraxia-discount-regression passed'] } },
    { role: 'reporter', result: { response_text: report } }] };

test('コマンド評価は固定テストの成功と修正内容と検証回答を要求する', () => {
  assert.equal(evaluateCommandWorkflow(run), true);
  assert.equal(evaluateCommandWorkflow({ ...run, executedRoles: ['core', 'executor', 'verifier', 'answer'],
    roleResults: [...run.roleResults.slice(0, 2), { ...run.roleResults[2], role: 'answer' }] }), true);
  assert.equal(evaluateCommandWorkflow({ ...run, roleResults: [{ role: 'core', result: {} }, ...run.roleResults] }), true);
  for (const patch of [{ exit_code: 1 }, { timed_out: true }, { command_id: 'other' }, { command: 'node --eval evil' }, { stdout: 'source inspected' }]) {
    const invalid = structuredClone(run);
    Object.assign(invalid.roleResults[0].commands_run[0], patch);
    assert.equal(evaluateCommandWorkflow(invalid), false);
  }
  assert.equal(evaluateCommandWorkflow({ ...run, after: run.before }), false);
  assert.equal(evaluateCommandWorkflow({ ...run, responseText: 'テストは未実行です。' }), false);
  const duplicate = structuredClone(run);
  duplicate.roleResults[0].commands_run.push(command);
  assert.equal(evaluateCommandWorkflow(duplicate), false);
});

test('コマンド計測保存は許可コマンドと実行結果を再照合する', async () => {
  const benchmark = JSON.parse(await readFile(new URL('../../tests/data/command-workflow-benchmark.json', import.meta.url), 'utf8'));
  const trusted = trustedCommandScenario();
  const roleResults = structuredClone(run.roleResults);
  roleResults[0].commands_run[0].command = trusted.expectedCommand;
  const measurement = { caseId: benchmark.cases[0].id, repetition: 1, rawRoles: ['executor', 'verifier'],
    normalizedRoles: ['executor', 'verifier'], executedRoles: run.executedRoles,
    roleResults: [{ role: 'core', result: {} }, { ...roleResults[0], result: {} }, ...roleResults.slice(1)],
    workspaceArtifacts: run.after, responseText: report, workflowComplete: true, answerValid: true, elapsedMs: 1,
    scenarioEvidence: { scenario: 'command_execution', valid: true, initial_artifacts: run.before, expected_command: trusted.expectedCommand } };
  const options = { benchmarkFile: 'command-workflow-benchmark.json', benchmarkSha256: 'a'.repeat(64), benchmark,
    modelName: 'synthetic', modelSha256: 'b'.repeat(64), executableSha256: 'c'.repeat(64), seed: 42,
    generationSettings: {}, warmupCount: 0, createdUtc: '2026-12-16T00:00:00.000Z', elapsedMs: 1 };
  assert.equal(createCoreWorkflowMeasurementArtifact({ ...options, runs: [measurement] }).summary.successful, 1);
  assert.throws(() => createCoreWorkflowMeasurementArtifact({ ...options, runs: [{ ...measurement,
    scenarioEvidence: { ...measurement.scenarioEvidence, expected_command: 'node --eval evil' } }] }), /inconsistent command/u);
});

test('実モデル用コマンドは固定の信頼済みテストだけを許可し優先度設定を局所化する', () => {
  const policy = createCommandScenarioPolicy({ executable: 'C:\\Program Files\\node.exe', testPath: 'C:\\test files\\check.js' });
  const rule = policy.allowed_commands[0];
  assert.equal(rule.executable, 'C:\\Program Files\\node.exe');
  const matches = new RegExp(rule.arguments_regex);
  assert.equal(matches.test('--test "C:\\test files\\check.js"'), true);
  assert.equal(matches.test('--test other.js'), false);
  assert.equal(matches.test('--eval "anything"'), false);
  const original = { request_parameters: { context_size: 8192, max_tokens: 2048 }, startup_parameters: [{ name: 'threads', value: 4 }] };
  const local = commandScenarioSettings(original);
  assert.equal(local.request_parameters.context_size, 6144);
  assert.equal(local.request_parameters.max_tokens, 1024);
  assert.deepEqual(local.startup_parameters, [{ name: 'threads', value: 4 }, { name: 'highpriority' }]);
  assert.equal(original.startup_parameters.length, 1);
});

test('コマンド評価の依頼は実行と検証の順に正規化される', async () => {
  const data = JSON.parse(await readFile(new URL('../../tests/data/command-workflow-benchmark.json', import.meta.url), 'utf8'));
  assert.equal(data.cases.length, 1);
  assert.deepEqual(getExpectedCoreWorkflowRoles(data.cases[0].goal,
    ['researcher', 'planner', 'impact_reviewer', 'reviewer', 'security_reviewer', 'verifier', 'executor', 'improver']),
  data.cases[0].expected_roles);
  const trusted = trustedCommandScenario();
  const request = renderCommandScenarioGoal(data.cases[0].goal, trusted.testPath);
  assert.ok(request.includes(JSON.stringify(trusted.testPath)));
  assert.ok(!request.includes('{{trusted_test_path}}'));
  assert.throws(() => renderCommandScenarioGoal('missing', trusted.testPath));
});
