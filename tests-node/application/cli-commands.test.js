import test from 'node:test';
import assert from 'node:assert/strict';
import { parseCliCommand, runCliCommand } from '../../src/cli/commands.js';

test('確認質問と回答は対応するCLI操作だけで渡し待機質問を返す', async () => {
  const clarification = { request_id: 'q-1', questions: [{ id: 'target', question: '対象は何ですか' }] };
  const response = { request_id: 'q-1', answers: [{ id: 'target', value: '合成対象' }] };
  const runArgs = ['run', 'session-a', '調査', '--clarification', JSON.stringify(clarification)];
  const resumeArgs = ['resume', 'session-a', '--clarification-response', JSON.stringify(response)];
  assert.deepEqual(parseCliCommand(runArgs).clarification, clarification);
  assert.deepEqual(parseCliCommand(resumeArgs).clarificationResponse, response);
  assert.throws(() => parseCliCommand(['run', 'session-a', '調査', '--clarification-response', '{}']), { code: 'CLI_OPTION_UNKNOWN' });
  assert.throws(() => parseCliCommand(['resume', 'session-a', '--clarification-response', '{']), { code: 'CLI_CLARIFICATION_INVALID' });
  let forwarded, output;
  await runCliCommand({ args: resumeArgs, defaultProjectName: 'Research',
    executionStore: { getExecutionData: async () => ({ task: { goal: '調査' }, state: { history: [] } }) },
    workflowApplication: async (input) => {
      forwarded = input;
      return { complete: false, state: { phase: 'AwaitUser', clarification: { status: 'waiting', ...clarification } } };
    }, writeOutput: (value) => { output = JSON.parse(value); } });
  assert.deepEqual(forwarded.clarificationResponse, response);
  assert.deepEqual(output.clarification, clarification);
});

test('Node CLI parses a multiword session title and explicit project/config options', () => {
  assert.deepEqual(parseCliCommand(['new', 'Review', 'migration plan', '--project', 'Research', '--config', 'custom.json']), {
    command: 'new', title: 'Review migration plan', projectName: 'Research', configPath: 'custom.json',
  });
});

test('Node CLI parses read-only conversation history with an optional explicit project', () => {
  assert.deepEqual(parseCliCommand(['history', 'session-a', '--project', 'Research']), {
    command: 'history', sessionId: 'session-a', projectName: 'Research',
  });
  assert.throws(() => parseCliCommand(['history', 'session-a', 'extra']), { code: 'CLI_ARGUMENT_UNKNOWN' });
});

test('Node CLI parses conversation export with an explicit supported format', () => {
  assert.deepEqual(parseCliCommand(['export', 'session-a', 'markdown', '--project', 'Research']), {
    command: 'export', sessionId: 'session-a', format: 'markdown', projectName: 'Research',
  });
  assert.throws(() => parseCliCommand(['export', 'session-a']), { code: 'CLI_EXPORT_FORMAT_REQUIRED' });
  assert.throws(() => parseCliCommand(['export', 'session-a', 'markdown', 'extra']), { code: 'CLI_ARGUMENT_UNKNOWN' });
});

test('Node CLI parses conversation import with a source path and optional conversation ID', () => {
  assert.deepEqual(parseCliCommand(['import', 'C:/imports/chat.json', '--conversation', 'chat-a', '--project', 'Research']), {
    command: 'import', filePath: 'C:/imports/chat.json', conversationId: 'chat-a', projectName: 'Research',
  });
  assert.throws(() => parseCliCommand(['import']), { code: 'CLI_IMPORT_FILE_REQUIRED' });
  assert.throws(() => parseCliCommand(['import', 'a.json', '--conversation']), { code: 'CLI_OPTION_VALUE_REQUIRED' });
});

test('Node CLI parses explicit named-checkpoint commands and requires confirmation for restore and deletion', () => {
  assert.deepEqual(parseCliCommand(['checkpoints', 'session-a']), { command: 'checkpoints', sessionId: 'session-a' });
  assert.deepEqual(parseCliCommand(['checkpoint-create', 'session-a', 'Before update']), {
    command: 'checkpoint-create', sessionId: 'session-a', checkpointName: 'Before update',
  });
  assert.deepEqual(parseCliCommand(['checkpoint-restore', 'session-a', 'Before update', '--confirm']), {
    command: 'checkpoint-restore', sessionId: 'session-a', checkpointName: 'Before update', confirmed: true,
  });
  assert.deepEqual(parseCliCommand(['checkpoint-delete', 'session-a', 'Before update', '--confirm']), {
    command: 'checkpoint-delete', sessionId: 'session-a', checkpointName: 'Before update', confirmed: true,
  });
  assert.throws(() => parseCliCommand(['checkpoint-restore', 'session-a', 'Before update']), { code: 'CLI_CONFIRMATION_REQUIRED' });
  assert.throws(() => parseCliCommand(['checkpoint-delete', 'session-a', 'Before update']), { code: 'CLI_CONFIRMATION_REQUIRED' });
});

test('Node CLI parses explicit session rollback as a distinct recovery operation', () => {
  assert.deepEqual(parseCliCommand(['rollback', 'session-a', '--project', 'Research']), {
    command: 'rollback', sessionId: 'session-a', projectName: 'Research',
  });
  assert.throws(() => parseCliCommand(['rollback']), { code: 'CLI_SESSION_ID_INVALID' });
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
  assert.deepEqual(parseCliCommand(['resume', 'session-a', '--capture-prompt-inspection']), {
    command: 'resume', sessionId: 'session-a', capturePromptInspection: true,
  });
  assert.throws(() => parseCliCommand(['run', 'session-a', 'Continue work', '--workflow-debug-log', 'C:/temp/workflow.jsonl']),
    { code: 'CLI_OPTION_UNKNOWN' });
  assert.throws(() => parseCliCommand(['new', 'Task', '--capture-prompt-inspection']), { code: 'CLI_OPTION_INVALID' });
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

test('Node CLI history returns the persisted conversation as JSON without mutation or workflow execution', async () => {
  const output = [];
  const conversation = { schema_version: 1, artifact_type: 'conversation', entries: [
    { kind: 'user', id: 'request-a', text: 'Saved request' },
    { kind: 'assistant_report', id: 'report-a', text: 'Saved response' },
  ] };
  let workflowCalled = false;
  const result = await runCliCommand({ args: ['history', 'session-a'], defaultProjectName: 'Research',
    conversationApplication: { async getConversation(projectName, sessionId) {
      assert.equal(projectName, 'Research'); assert.equal(sessionId, 'session-a'); return conversation;
    } }, workflowApplication: async () => { workflowCalled = true; }, writeOutput: (text) => output.push(text) });
  assert.deepEqual(result, { project: 'Research', session_id: 'session-a', conversation });
  assert.deepEqual(output, [`${JSON.stringify(result)}\n`]);
  assert.equal(workflowCalled, false);
});

test('Node CLI exports a persisted session through the Conversation Export Application', async () => {
  const output = [];
  const calls = [];
  const text = '# Exported conversation\n';
  const result = await runCliCommand({ args: ['export', 'session-a', 'markdown'], defaultProjectName: 'Research',
    conversationExportApplication: { async exportSession(...args) { calls.push(args); return text; } },
    writeOutput: (value) => output.push(value) });
  assert.deepEqual(calls, [['Research', 'session-a', 'markdown']]);
  assert.deepEqual(result, { project: 'Research', session_id: 'session-a', format: 'markdown', content: text });
  assert.deepEqual(output, [`${JSON.stringify(result)}\n`]);
});

test('Node CLI previews import choices, requires disambiguation, then imports through the Application', async () => {
  const choices = [{ id: 'one', title: 'One' }, { id: 'two', title: 'Two' }];
  const calls = [];
  const conversationImportApplication = {
    getImportChoices(content, format) { calls.push(['choices', content, format]); return choices; },
    async importIntoProject(...args) { calls.push(['import', ...args]); return { status: 'imported', session: { id: 'session-new' } }; },
  };
  await assert.rejects(runCliCommand({ args: ['import', 'chat.json'], defaultProjectName: 'Research',
    conversationImportApplication, conversationImportFileReader: { async readFile() { return { content: 'fixture', format: 'json' }; } } }),
  { code: 'CLI_IMPORT_CHOICE_REQUIRED' });
  assert.equal(calls.some(([kind]) => kind === 'import'), false);
  const result = await runCliCommand({ args: ['import', 'chat.json', '--conversation', 'two'], defaultProjectName: 'Research',
    conversationImportApplication, conversationImportFileReader: { async readFile() { return { content: 'fixture', format: 'json' }; } },
    writeOutput() {} });
  assert.equal(result.session_id, 'session-new');
  assert.deepEqual(calls.at(-1), ['import', 'Research', 'fixture', 'json', 'two']);
});

test('Node CLI delegates checkpoint actions through the snapshot management Application', async () => {
  const calls = [];
  const snapshotManagementApplication = Object.fromEntries(['list', 'create', 'restore', 'remove'].map((method) => [method, async (input) => {
    calls.push([method, input]); return { status: method };
  }]));
  const output = [];
  for (const [action, args, method, extras] of [
    ['checkpoints', ['checkpoints', 'session-a'], 'list', {}],
    ['checkpoint-create', ['checkpoint-create', 'session-a', 'Before update'], 'create', { checkpointName: 'Before update' }],
    ['checkpoint-restore', ['checkpoint-restore', 'session-a', 'Before update', '--confirm'], 'restore', { checkpointName: 'Before update' }],
    ['checkpoint-delete', ['checkpoint-delete', 'session-a', 'Before update', '--confirm'], 'remove', { checkpointName: 'Before update' }],
  ]) {
    const result = await runCliCommand({ args, defaultProjectName: 'Research', snapshotManagementApplication,
      writeOutput: (text) => output.push(text) });
    assert.equal(result.status, method);
    assert.equal(result.session_id, 'session-a');
  }
  assert.deepEqual(calls, [
    ['list', { projectName: 'Research', sessionId: 'session-a' }],
    ['create', { projectName: 'Research', sessionId: 'session-a', checkpointName: 'Before update' }],
    ['restore', { projectName: 'Research', sessionId: 'session-a', checkpointName: 'Before update' }],
    ['remove', { projectName: 'Research', sessionId: 'session-a', checkpointName: 'Before update' }],
  ]);
  assert.equal(output.length, 4);
});

test('Node CLI delegates explicit rollback through the session recovery Application', async () => {
  const calls = [];
  const output = [];
  const result = await runCliCommand({ args: ['rollback', 'session-a'], defaultProjectName: 'Research',
    sessionRecoveryApplication: { async rollback(input) { calls.push(input); return { status: 'rolled-back', files_restored: ['result.txt'] }; } },
    writeOutput: (value) => output.push(value) });
  assert.deepEqual(calls, [{ projectName: 'Research', sessionId: 'session-a' }]);
  assert.deepEqual(result, { project: 'Research', session_id: 'session-a', status: 'rolled-back', files_restored: ['result.txt'] });
  assert.deepEqual(JSON.parse(output.join('')), result);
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

test('CLI forwards the stop signal to the workflow', async () => {
  const controller = new AbortController();
  let received;
  await runCliCommand({ args: ['run', 'session-a', 'request'], defaultProjectName: 'Research',
    signal: controller.signal,
    executionStore: { async getExecutionData() { return { task: {}, state: { history: [] } }; } },
    workflowApplication: async (input) => { received = input.signal; return { complete: true, response_text: 'done' }; } });
  assert.equal(received, controller.signal);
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

test('Node CLI forwards explicit prompt inspection capture to the Workflow Application and returns it in JSON', async () => {
  const output = [];
  let received;
  const inspection = { events: [{ event_kind: 'role_input' }], text: 'Captured role input' };
  const result = await runCliCommand({ args: ['step', 'session-a', '--capture-prompt-inspection'], defaultProjectName: 'Research',
    executionStore: { async getExecutionData() { return { task: { goal: 'Saved request' }, state: { phase: 'initializing', history: [] } }; } },
    workflowApplication: async (input) => { received = input; return { complete: false, steps_completed: 1,
      state: { phase: 'Worker' }, prompt_inspection: inspection }; },
    getCompletionConfig: () => ({}), writeOutput: (value) => output.push(value) });
  assert.equal(typeof received.onPromptInspectionEvent, 'undefined');
  assert.equal(received.capturePromptInspection, true);
  assert.deepEqual(result.prompt_inspection, inspection);
  assert.deepEqual(JSON.parse(output.join('')), result);
});
