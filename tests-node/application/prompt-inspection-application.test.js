import test from 'node:test';
import assert from 'node:assert/strict';
import { createPromptInspectionTokenCounter } from '../../src/application/prompt-inspection-application.js';

test('wraps token counting with request and measured result events while sanitizing endpoint details', async () => {
  const events = [];
  const counter = createPromptInspectionTokenCounter({ countTokens: async () => 17,
    onPromptInspectionEvent: (event) => events.push(event) });
  assert.equal(await counter({ api_server: 'http://user:pass@127.0.0.1:5001/?key=secret',
    token_count_path: '/api/tokenize', protocol: 'koboldcpp', model_id: 'model-a' },
  [{ role: 'user', content: 'prompt' }], { phase: 'Research', role: 'researcher' }), 17);
  assert.deepEqual(events.map((event) => event.event_kind), ['tokenizer_request', 'tokenizer_result']);
  assert.equal(events[0].endpoint, 'http://127.0.0.1:5001/api/tokenize');
  assert.equal(events[0].request.kind, 'messages');
  assert.equal(events[0].phase, 'Research');
  assert.equal(events[0].role, 'researcher');
  assert.equal(events[1].token_count, 17);
  assert.ok(events[1].duration_ms >= 0);
  assert.doesNotMatch(JSON.stringify(events), /user:pass|secret/u);
});

test('preserves tokenizer failure and isolates observer errors from workflow behavior', async () => {
  const expected = Object.assign(new Error('token service failed'), { code: 'TOKEN_FAILED' });
  const failing = createPromptInspectionTokenCounter({ countTokens: async () => { throw expected; },
    onPromptInspectionEvent() {} });
  await assert.rejects(failing({ api_server: 'http://127.0.0.1:5001' }, 'prompt', { phase: 'Research', role: 'researcher' }),
    (error) => error === expected);

  const successful = createPromptInspectionTokenCounter({ countTokens: async () => 3,
    onPromptInspectionEvent() { throw new Error('inspection view unavailable'); } });
  assert.equal(await successful({ api_server: 'http://127.0.0.1:5001' }, 'prompt', { phase: 'Research', role: 'researcher' }), 3);
});
