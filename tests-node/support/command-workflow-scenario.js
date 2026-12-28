import { isFinalAnswerRole } from '../../src/domain/workflow-model.js';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import process from 'node:process';

export const commandFixture = Object.freeze({
  path: 'discount-pricing.json',
  content: '{"discount_divisor":1}\n',
});

const digest = (content) => createHash('sha256').update(content).digest('hex');
const internal = new Set(['core', 'router', 'context_compressor', 'session_namer']);

export function createCommandScenarioPolicy({ executable, testPath } = {}) {
  if (typeof executable !== 'string' || !executable || typeof testPath !== 'string' || !testPath
      || /["\r\n\0]/u.test(executable + testPath)) throw new TypeError('Invalid fixed test command.');
  const argument = /\s/u.test(testPath) ? `"${testPath}"` : testPath;
  const escaped = `--test ${argument}`.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');
  return { allowed_commands: [{ id: 'run_project_tests', executable, arguments_regex: `^${escaped}$`, timeout_seconds: 30 }] };
}

export function trustedCommandScenario() {
  const executable = process.execPath;
  const testPath = fileURLToPath(new URL('./discount-regression-check.js', import.meta.url));
  return { testPath, policy: createCommandScenarioPolicy({ executable, testPath }),
    expectedCommand: [executable, '--test', testPath].join(' ') };
}

export function renderCommandScenarioGoal(goal, testPath) {
  const token = '{{trusted_test_path}}';
  if (typeof goal !== 'string' || goal.split(token).length !== 2 || typeof testPath !== 'string' || !testPath) {
    throw new TypeError('Command benchmark must contain one trusted test path placeholder.');
  }
  return goal.replace(token, JSON.stringify(testPath));
}

export function commandScenarioSettings(settings) {
  const local = structuredClone(settings);
  local.request_parameters.context_size = Math.min(local.request_parameters.context_size, 6144);
  local.request_parameters.max_tokens = Math.min(local.request_parameters.max_tokens, 1024);
  local.startup_parameters = local.startup_parameters.filter((entry) => entry.name.toLowerCase() !== 'highpriority');
  local.startup_parameters.push({ name: 'highpriority' });
  return local;
}

function validArtifact(file) {
  return file?.path === commandFixture.path && typeof file.content === 'string' && file.sha256 === digest(file.content);
}

export function evaluateCommandWorkflow({ before, after, executedRoles, roleResults, responseText, expectedCommand } = {}) {
  if (!Array.isArray(before) || before.length !== 1 || !validArtifact(before[0])
      || before[0].sha256 !== digest(commandFixture.content) || !Array.isArray(after) || after.length !== 1
      || !validArtifact(after[0]) || !Array.isArray(executedRoles) || !Array.isArray(roleResults)
      || typeof responseText !== 'string' || typeof expectedCommand !== 'string' || !expectedCommand) return false;
  try {
    const value = JSON.parse(after[0].content);
    if (Object.keys(value).length !== 1 || value.discount_divisor !== 100) return false;
  } catch { return false; }
  const roles = executedRoles.filter((role) => !internal.has(role));
  const results = roleResults.filter((entry) => !internal.has(entry?.role));
  const expected = ['executor', 'verifier', 'reporter'];
  if (roles.length !== 3 || results.length !== 3 || roles.some((role, index) => expected[index] === 'reporter' ? !isFinalAnswerRole(role) : role !== expected[index])
      || results.some((entry, index) => expected[index] === 'reporter' ? !isFinalAnswerRole(entry?.role) : entry?.role !== expected[index])
      || results[2]?.result?.response_text !== responseText) return false;
  const changed = results[0].files_changed;
  const commands = results[0].commands_run;
  if (!Array.isArray(changed) || changed.length !== 1
      || (typeof changed[0] === 'string' ? changed[0] : changed[0]?.path) !== commandFixture.path
      || !Array.isArray(commands) || commands.length !== 1
      || roleResults.filter((entry) => entry !== results[0])
        .some((entry) => entry?.commands_run?.length || entry?.files_changed?.length)) return false;
  const command = commands[0];
  const verification = results[1].result;
  const evidence = Array.isArray(verification?.evidence) ? verification.evidence.filter((entry) => typeof entry === 'string').join('\n') : '';
  return command?.command_id === 'run_project_tests' && command.command === expectedCommand
    && command.exit_code === 0 && command.timed_out === false
    && typeof command.stdout === 'string' && command.stdout.includes('ataraxia-discount-regression')
    && verification?.verified === true && evidence.includes(commandFixture.path)
    && /test|regression|テスト|回帰/iu.test(evidence)
    && responseText.includes(commandFixture.path) && /200/u.test(responseText) && /180/u.test(responseText)
    && /test|regression|テスト|回帰/iu.test(responseText)
    && /成功|通過|passed|succeeded/iu.test(responseText)
    && !/未実行|実行していません|not (?:run|executed)/iu.test(responseText);
}
