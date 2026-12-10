import test from 'node:test';
import assert from 'node:assert/strict';
import { createSessionSummaryApplication } from '../../src/application/session-summary-application.js';

const state = { schema_version: 1, summary: '', history: [], updated_at: '' };
const conversation = { entries: [{ kind: 'user_query', body: 'Question' },
  { kind: 'assistant_report', body: 'Answer' }, { kind: 'role_result', body: 'Internal result' }] };
const config = { protocol: 'koboldcpp', api_server: 'http://127.0.0.1:5001', generate_path: '/api/v1/generate' };

function createHarness(overrides = {}) {
  const calls = [];
  const app = createSessionSummaryApplication({
    sessionApplication: {
      async getSummary(project, session) { calls.push(['get', project, session]); return state; },
      async saveSummary(project, session, text) { calls.push(['save', project, session, text]); return { ...state, summary: text }; },
      async restorePreviousSummary(project, session) { calls.push(['restore', project, session]); return { ...state, summary: 'Previous' }; },
    },
    conversationApplication: { async getConversation(project, session) { calls.push(['conversation', project, session]); return conversation; } },
    getCompletionConfig: async () => config,
    sendCompletion: async (_config, request) => {
      calls.push(['completion', request]);
      return { choices: [{ message: { content: 'Handover summary' } }] };
    },
    ...overrides,
  });
  return { app, calls };
}

test('summary edit and restore only write through the Session application Port', async () => {
  const { app, calls } = createHarness();
  assert.equal((await app.get('Project', 'session-id')).summary, '');
  assert.equal((await app.save('Project', 'session-id', 'Edited')).summary, 'Edited');
  assert.equal((await app.restorePrevious('Project', 'session-id')).summary, 'Previous');
  assert.deepEqual(calls.map(([name]) => name), ['get', 'save', 'restore']);
});

test('generation reads only session conversation and local config and never persists the generated candidate', async () => {
  const { app, calls } = createHarness();
  const result = await app.generate('Project', 'session-id');
  assert.deepEqual(result, { summary: 'Handover summary', input_entry_count: 2, omitted_entry_count: 0, model_id: '' });
  assert.deepEqual(calls.map(([name]) => name), ['conversation', 'get', 'completion']);
  assert.equal(JSON.stringify(calls).includes('Internal result'), false);
});

test('generation rejects off-device endpoints before calling the completion port', async () => {
  const { app, calls } = createHarness({ getCompletionConfig: async () => ({ ...config, api_server: 'https://example.com' }) });
  await assert.rejects(app.generate('Project', 'session-id'), { code: 'SESSION_SUMMARY_LOOPBACK_REQUIRED' });
  assert.ok(!calls.some(([name]) => name === 'completion'));
});

test('invalid identity and dispose reject before session or completion side effects', async () => {
  const { app, calls } = createHarness();
  await assert.rejects(app.generate('', 'session-id'));
  await assert.rejects(app.save('Project', '', 'text'));
  app.dispose();
  await assert.rejects(app.get('Project', 'session-id'));
  assert.deepEqual(calls, []);
});

test('generation cancellation propagates to the injected completion Port', async () => {
  let receivedSignal;
  const { app } = createHarness({ sendCompletion: async (_config, _request, options) => {
    receivedSignal = options.signal;
    return await new Promise((_resolve, reject) => options.signal.addEventListener('abort', () => reject(options.signal.reason), { once: true }));
  } });
  const controller = new AbortController();
  const pending = app.generate('Project', 'session-id', { signal: controller.signal });
  await new Promise((resolve) => setImmediate(resolve));
  controller.abort(new DOMException('Cancelled', 'AbortError'));
  await assert.rejects(pending, { name: 'AbortError' });
  assert.equal(receivedSignal.aborted, true);
});
