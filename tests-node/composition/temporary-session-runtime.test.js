import test from 'node:test';
import assert from 'node:assert/strict';
import { createTemporarySessionRunner, createTemporaryWorkspaceExecution } from '../../src/composition/temporary-session-runtime.js';

test('一時検索は元セッションの検索結果や会話索引を使用せずメモリに保持する', async () => {
  let reads = 0;
  const dependencies = { getKnowledgeEvidence: () => { throw new Error('persistent write'); },
    getConversationEvidence: () => { throw new Error('source conversation index'); } };
  const ports = createTemporaryWorkspaceExecution({ dependencies, source: { project: 'Sample', session: 'session-source' },
    createWorkspaceExecution: ports => ports, getCatalog: async () => {
      reads++; return { schema_version: 1, scan_depth: 2, recursive_scan_enabled: false, max_recursion_steps: 2, notes: [] };
    }, getMessages: () => ({ messages: [{ role: 'user', content: 'previous' }] }), hashText: () => 'a'.repeat(64) });
  const input = { projectName: 'Sample', sessionId: 'session-source', request: 'next' };
  assert.deepEqual(await ports.getKnowledgeEvidence(input), []);
  assert.deepEqual(await ports.getKnowledgeEvidence(input), []);
  assert.equal(ports.getConversationEvidence, undefined);
  assert.equal(reads, 2);
});

test('一時実行器は通常の回答ロールを使い、文脈と状態をメモリだけで引き継ぐ', async () => {
  const schema = { type: 'object', required: ['result', 'role_text'], properties: {
    result: { type: 'string' }, role_text: { type: 'string' } } };
  const reporter = structuredClone(schema);
  reporter.required.push('response_text'); reporter.properties.response_text = { type: 'string' };
  let state = { task: { name: 'session-test', goal: '', context: '', constraints: [], roles: [
    { id: 'core' }, { id: 'reporter', display_name: 'Reporter', purpose: 'Report', input_schema: { type: 'object', properties: {} }, output_schema: reporter }
  ], workflow: { terminal_state: 'Complete', waiting_state: 'AwaitUser', replan_state: 'ReplanCore',
    stages: [{ id: 'Core', role: 'core', default_next: 'Core', transitions: [{ next: 'Core' }], allowed_next_stages: ['Core'] }] } },
  state: { cycle: 0, phase: 'Core', history: [], results: {} } };
  const store = { getExecutionData: async () => structuredClone(state),
    saveExecutionData: async (_project, _session, value) => { state = structuredClone(value); } };
  const messages = { messages: [] }, roles = [];
  const run = createTemporarySessionRunner({ store, getMessages: () => messages,
    executeRole: async ({ role }) => { roles.push(role.id); return { result: 'answer', role_text: 'answer', response_text: 'ok' }; },
    maxWorkflowRoles: 4, createRequestId: () => 'a'.repeat(32), now: () => new Date() });
  const result = await run({ projectName: 'Temporary', sessionId: 'session-test', request: 'hello',
    config: { core_workflow_enabled: false } });
  assert.equal(result.response_text, 'ok'); assert.deepEqual(roles, ['answer']);
  assert.ok(state.state.history.length);
});
