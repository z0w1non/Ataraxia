import test from 'node:test';
import assert from 'node:assert/strict';
import { createAgentWorkflowRuntime } from '../../src/composition/agent-workflow-runtime.js';
import { hashUtf8Sha256 } from '../../src/platform/node-sha256.js';

test('composes the shared Session workflow with stored prompts, model preset, workspace and diagnostics', async () => {
  const calls = [];
  const diagnostics = [];
  const workflowDiagnostics = [];
  const lockCalls = [];
  let persisted;
  const roleSchema = { type: 'object', required: ['result'], properties: { result: { type: 'string' } } };
  const inputSchema = { type: 'object', properties: {} };
  const task = { name: 'session-a', goal: '', request_media_paths: [], context: '', constraints: [],
    roles: [{ id: 'core', output_schema: { type: 'object', properties: {
      workflow: { type: 'object', properties: { roles: { type: 'array', items: { type: 'object', properties: { role: { type: 'string' } } } } } }
    } } }, { id: 'researcher', purpose: 'Research', input_schema: inputSchema, output_schema: roleSchema },
      { id: 'reporter', purpose: 'Report', input_schema: inputSchema, output_schema: roleSchema }],
    workflow: { terminal_state: 'Complete', stages: [
      { id: 'Core', role: 'core', default_next: 'Core', transitions: [{ next: 'Core' }], allowed_next_stages: ['Core'] },
      { id: 'Research', role: 'researcher', default_next: 'Report', transitions: [{ next: 'Report' }], allowed_next_stages: ['Report'] },
      { id: 'Report', role: 'reporter', default_next: 'Complete', transitions: [{ next: 'Complete' }], allowed_next_stages: ['Complete'] },
    ] } };
  const runtime = createAgentWorkflowRuntime({
    sessionExecutionStore: {
      async getExecutionData() { return { task: structuredClone(task), state: { phase: 'Research', cycle: 0, history: [], results: {} } }; },
      async saveExecutionData(_project, _session, data) { persisted = structuredClone(data); },
    },
    sessionStore: {
      async getPromptVersionMetadata() { return { common_prompt: 'session common' }; },
      async listSessions() { return [{ id: 'session-a', title: '調査' }]; },
      async getSessionNamingState() { return { title_generated: true }; },
      async setGeneratedSessionTitle() { return true; },
      async getPromptComponents() { return [{ id: 'session-prompt' }]; },
    },
    projectStore: { async getPromptComponents() { return [{ id: 'project-prompt' }]; },
      async getPromptVersionMetadata() { return { common_prompt: 'project common' }; } },
    sessionModelParameterPresetApplication: { async getSnapshot() { return { id: 'preset-a', name: 'Gentle',
      request_parameters: { context_size: 4096, temperature: 0.2 } }; } },
    agentProfileApplication: { async promptForSession() { return 'profile prompt'; } },
    executeRole: async (input) => {
      calls.push(input);
      if (input.role.id === 'core') return { result: 'plan', role_text: '計画',
        interpretation: { modes: ['work'], generation_style: 'precise', output_language: 'Japanese' },
        workflow: { roles: [{ role: 'researcher', display_name: '調査' }] } };
      return input.role.id === 'answer'
        ? { result: 'summary', role_text: '報告', response_text: '完了' }
        : { result: 'findings', role_text: '調査結果' };
    }, maxWorkflowRoles: 5,
    createRequestId: () => 'a'.repeat(32), createWorkflowRunId: () => 'run-id',
    hashText: hashUtf8Sha256,
    acquireSessionExecutionLock: async (identity) => {
      lockCalls.push(['acquire', identity]);
      return async () => lockCalls.push(['release', identity]);
    },
    now: () => new Date('2026-12-10T00:00:00.000Z'), countTokens: async () => 0,
    validateModelParameters: (value) => value,
    commandSettings: { allowed_commands: [] },
    workspaceExecution: { prepareRoleInput: async () => ({}) },
    logger: { write: (...args) => diagnostics.push(args) },
    workflowLogger: { write: (...args) => workflowDiagnostics.push(args) },
  });
  assert.equal(typeof runtime, 'function');
  const result = await runtime({ projectName: 'Research', sessionId: 'session-a', request: '依頼', config: {} });
  assert.equal(result.response_text, '完了');
  assert.equal(persisted.state.phase, 'Complete');
  assert.deepEqual(calls[0].config.override, { context_size: 4096, temperature: 0.2 });
  assert.deepEqual(calls[0].config.prompt_components.map(({ id }) => id), ['project-prompt', 'session-prompt']);
  assert.equal(calls[0].config.project_common_prompt, 'project common');
  assert.equal(calls[0].config.session_common_prompt, 'session common');
  assert.equal(calls[0].config.agent_profile_prompt, 'profile prompt');
  assert.equal(diagnostics.length, 0, 'explicit workflow logger must isolate workflow events from the application logger');
  assert.equal(workflowDiagnostics[0][0], 'workflow-run-started');
  assert.equal(workflowDiagnostics.filter(([event]) => event !== 'workflow_stage_timing').at(-1)[0], 'workflow-run-completed');
  assert.equal(workflowDiagnostics.at(-1)[1].stage, 'total');
  assert.deepEqual(lockCalls, [
    ['acquire', { projectName: 'Research', sessionId: 'session-a' }],
    ['release', { projectName: 'Research', sessionId: 'session-a' }],
  ]);
});
