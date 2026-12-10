import test from 'node:test';
import assert from 'node:assert/strict';
import { parseCliCommand, runCliCommand } from '../../src/cli/commands.js';

test('Node CLI parses a multiword session title and explicit project/config options', () => {
  assert.deepEqual(parseCliCommand(['new', 'Review', 'migration plan', '--project', 'Research', '--config', 'custom.json']), {
    command: 'new', title: 'Review migration plan', projectName: 'Research', configPath: 'custom.json',
  });
});

test('Node CLI rejects unsupported command, missing option value, and duplicate options', () => {
  assert.deepEqual(parseCliCommand(['run', 'session-a', 'Continue', 'this task', '--project', 'Research', '--steps', '2']), {
    command: 'run', sessionId: 'session-a', request: 'Continue this task', projectName: 'Research', maxSteps: 2,
  });
  assert.deepEqual(parseCliCommand(['resume', 'session-a', '--steps', '3']), {
    command: 'resume', sessionId: 'session-a', maxSteps: 3,
  });
  assert.deepEqual(parseCliCommand(['step', 'session-a']), { command: 'step', sessionId: 'session-a', maxSteps: 1 });
  assert.deepEqual(parseCliCommand(['run', 'session-a', 'Continue the answer', '--continue-reporter']), {
    command: 'run', sessionId: 'session-a', request: 'Continue the answer', continueReporter: true,
  });
  assert.throws(() => parseCliCommand(['resume', 'session-a', '--continue-reporter']), { code: 'CLI_OPTION_INVALID' });
  assert.throws(() => parseCliCommand(['run', 'session-a']), { code: 'CLI_REQUEST_REQUIRED' });
  assert.throws(() => parseCliCommand(['run', 'session-a', 'do it', '--steps', '0']), { code: 'CLI_STEPS_INVALID' });
  assert.throws(() => parseCliCommand(['new', 'Task', '--project']), { code: 'CLI_OPTION_VALUE_REQUIRED' });
  assert.throws(() => parseCliCommand(['new', 'Task', '--config', 'a', '--config', 'b']), { code: 'CLI_OPTION_DUPLICATE' });
  assert.throws(() => parseCliCommand(['new', 'Task', '--bad']), { code: 'CLI_OPTION_UNKNOWN' });
  assert.throws(() => parseCliCommand(['new', '   ']), { code: 'CLI_SESSION_TITLE_INVALID' });
});

test('Node CLI creates a session through the Application and writes a machine-readable result', async () => {
  const calls = [];
  const output = [];
  const result = await runCliCommand({ args: ['new', 'Migration session'], defaultProjectName: 'Research',
    sessionApplication: { async createSession(input) { calls.push(input); return { projectName: 'Research', session: { id: 'session-a', title: input.title } }; } },
    writeOutput: (text) => output.push(text),
  });
  assert.deepEqual(calls, [{ projectName: 'Research', title: 'Migration session' }]);
  assert.deepEqual(result, { project: 'Research', session_id: 'session-a', title: 'Migration session' });
  assert.deepEqual(output, ['{"project":"Research","session_id":"session-a","title":"Migration session"}\n']);
});

test('Node CLI requires a configured or explicit project before any Application side effect', async () => {
  let called = false;
  await assert.rejects(runCliCommand({ args: ['new', 'Task'], sessionApplication: {
    async createSession() { called = true; },
  } }), { code: 'CLI_PROJECT_REQUIRED' });
  assert.equal(called, false);
});

test('Node CLI runs and resumes persisted sessions through the injected shared Workflow Application', async () => {
  const calls = [];
  const output = [];
  const workflowApplication = async (input) => {
    calls.push(input);
    return { complete: false, steps_completed: input.maxSteps ?? 2, task: { goal: input.request },
      state: { phase: 'Q1_Role01' } };
  };
  const executionStore = { async getExecutionData() { return { task: { goal: 'persisted request' },
    state: { phase: 'Q1_Role01', history: [{ status: 'complete' }] } }; } };
  const first = await runCliCommand({ args: ['run', 'session-a', 'new request', '--steps', '1'], defaultProjectName: 'Research',
    workflowApplication, executionStore, getCompletionConfig: () => ({ protocol: 'koboldcpp' }), writeOutput: (text) => output.push(text) });
  const second = await runCliCommand({ args: ['resume', 'session-a'], defaultProjectName: 'Research',
    workflowApplication, executionStore, getCompletionConfig: () => ({ protocol: 'koboldcpp' }), writeOutput: (text) => output.push(text) });
  assert.equal(first.complete, false);
  assert.equal(first.next_phase, 'Q1_Role01');
  assert.equal(second.steps_completed, 2);
  assert.deepEqual(calls, [
    { projectName: 'Research', sessionId: 'session-a', request: 'new request', config: { protocol: 'koboldcpp' }, maxSteps: 1 },
    { projectName: 'Research', sessionId: 'session-a', request: 'persisted request', config: { protocol: 'koboldcpp' }, resume: true },
  ]);
  assert.equal(output.length, 2);
});

test('Node CLI forwards explicit Reporter continuation without changing the saved request', async () => {
  const calls = [];
  const executionStore = { async getExecutionData() { return { task: { goal: 'original request' }, state: { history: [] } }; } };
  await runCliCommand({ args: ['run', 'session-a', 'Continue the final answer', '--continue-reporter'], defaultProjectName: 'Research',
    workflowApplication: async (input) => { calls.push(input); return { complete: true, steps_completed: 1, response_text: 'continued' }; },
    executionStore, writeOutput() {} });
  assert.deepEqual(calls, [{ projectName: 'Research', sessionId: 'session-a', request: 'Continue the final answer',
    config: {}, continueReporter: true }]);
});
