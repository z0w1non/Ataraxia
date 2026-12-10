import test from 'node:test';
import assert from 'node:assert/strict';
import { createPromptInspectionCapture, validatePromptInspectionEvent, formatPromptInspection } from '../../src/domain/prompt-inspection.js';

const roleInput = { schema_version: 1, event_kind: 'role_input', phase: 'Research', role: 'researcher',
  messages: [{ role: 'system', content: 'system prompt' }, { role: 'user', content: 'request' }],
  response_format: { type: 'json_schema' } };

test('prompt inspection accepts supported event shapes and rejects malformed or secret-bearing fields', () => {
  assert.deepEqual(validatePromptInspectionEvent(roleInput), roleInput);
  assert.throws(() => validatePromptInspectionEvent({ ...roleInput, messages: [] }), { code: 'PROMPT_INSPECTION_EVENT_INVALID' });
  assert.throws(() => validatePromptInspectionEvent({ ...roleInput, authorization: 'secret' }), { code: 'PROMPT_INSPECTION_EVENT_INVALID' });
  assert.throws(() => validatePromptInspectionEvent({ ...roleInput, role: '../secret' }), { code: 'PROMPT_INSPECTION_EVENT_INVALID' });
});

test('prompt inspection capture is disabled by default, bounded, and reports omitted events', () => {
  const disabled = createPromptInspectionCapture({ enabled: false });
  assert.equal(disabled.record(roleInput), false);
  assert.deepEqual(disabled.finish(), []);

  const capture = createPromptInspectionCapture({ enabled: true, maximumBytes: 512, eventMaximumBytes: 256 });
  assert.equal(capture.record(roleInput), true);
  assert.equal(capture.record({ ...roleInput, messages: [{ role: 'user', content: 'x'.repeat(1000) }] }), false);
  const events = capture.finish();
  assert.equal(events.at(-1).event_kind, 'capture_status');
  assert.equal(events.at(-1).omitted_events, 1);
  assert.deepEqual(events.at(-1).omitted_event_kinds, { role_input: 1 });
  assert.deepEqual(events.at(-1).omitted_reasons, { event_too_large: 1 });
  assert.ok(capture.byteLength <= 512);
  assert.deepEqual(capture.finish(), events);
});

test('prompt inspection formatter groups events in arrival order without altering payloads', () => {
  const events = [roleInput, { schema_version: 1, event_kind: 'tokenizer_result', phase: 'Research', role: 'researcher',
    kind: 'messages', token_count: 25, duration_ms: 3 }, { schema_version: 1, event_kind: 'capture_status', phase: 'Capture',
    role: 'prompt_inspector', omitted_events: 2, maximum_bytes: 4096,
    omitted_event_kinds: { role_input: 1, completion_request: 1 }, omitted_reasons: { event_invalid: 2 } }];
  const text = formatPromptInspection(events);
  assert.match(text, /工程: Research\s+ロール: researcher/u);
  assert.match(text, /25 tokens/u);
  assert.match(text, /2件のイベントを省略/u);
  assert.match(text, /role_input: 1件/u);
});
