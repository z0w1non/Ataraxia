import test from 'node:test';
import assert from 'node:assert/strict';
import { createPromptInspectionCapture, validatePromptInspectionEvent, formatPromptInspection } from '../../src/domain/prompt-inspection.js';
import { createTokenizerHttpBody } from '../../src/domain/tokenizer-request.js';

const roleInput = { schema_version: 1, event_kind: 'role_input', phase: 'Research', role: 'researcher',
  messages: [{ role: 'system', content: 'system prompt' }, { role: 'user', content: 'request' }],
  response_format: { type: 'json_schema' } };

test('tokenizer HTTP body preserves text or messages and rejects other inputs', () => {
  const messages = [{ role: 'user', content: 'hello' }];
  assert.deepEqual(createTokenizerHttpBody(messages), { messages });
  assert.deepEqual(createTokenizerHttpBody('hello'), { prompt: 'hello' });
  assert.throws(() => createTokenizerHttpBody(null), TypeError);
});

test('tokenizer inspection validates HTTP bodies and distinguishes SDK inputs', () => {
  const event = { schema_version: 1, event_kind: 'tokenizer_request', phase: 'Research', role: 'researcher',
    protocol: 'koboldcpp', endpoint: 'http://127.0.0.1:5001/api/tokenize', transport: 'http',
    input_kind: 'prompt', request: { prompt: 'text' } };
  assert.deepEqual(validatePromptInspectionEvent(event), event);
  assert.throws(() => validatePromptInspectionEvent({ ...event, request: { messages: [] } }),
    { code: 'PROMPT_INSPECTION_EVENT_INVALID' });
  assert.throws(() => validatePromptInspectionEvent({ ...event, transport: 'unknown' }),
    { code: 'PROMPT_INSPECTION_EVENT_INVALID' });
  const sdk = { ...event, transport: 'lmstudio-sdk', protocol: 'openai-chat-completions',
    endpoint: 'ws://127.0.0.1:1234/', request: { model_id: 'local', input: 'text' } };
  assert.match(formatPromptInspection([sdk]), /LM Studio SDK入力/u);
  assert.throws(() => validatePromptInspectionEvent({ ...sdk, request: { model_id: 'local' } }),
    { code: 'PROMPT_INSPECTION_EVENT_INVALID' });
});

test('prompt inspection accepts supported event shapes and rejects malformed or secret-bearing fields', () => {
  assert.deepEqual(validatePromptInspectionEvent(roleInput), roleInput);
  const rejection = { schema_version: 1, event_kind: 'validation_rejection', phase: 'Research', role: 'researcher',
    validation_stage: 'role_contract', attempt: 0 };
  assert.deepEqual(validatePromptInspectionEvent(rejection), rejection);
  assert.throws(() => validatePromptInspectionEvent({ ...rejection, validation_stage: 'PRIVATE_FEEDBACK' }),
    { code: 'PROMPT_INSPECTION_EVENT_INVALID' });
  assert.throws(() => validatePromptInspectionEvent({ ...rejection, message: 'secret validation details' }),
    { code: 'PROMPT_INSPECTION_EVENT_INVALID' });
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

test('prompt inspection capture retains validation stage and retry number without feedback content', () => {
  const capture = createPromptInspectionCapture({ enabled: true });
  const event = { schema_version: 1, event_kind: 'validation_rejection', phase: 'Research', role: 'researcher',
    validation_stage: 'role_contract', attempt: 2 };
  assert.equal(capture.record(event), true);
  assert.deepEqual(capture.finish(), [event]);
  assert.throws(() => validatePromptInspectionEvent({ ...event, error_message: 'private text' }),
    { code: 'PROMPT_INSPECTION_EVENT_INVALID' });
});

test('prompt inspection formatter groups events in arrival order without altering payloads', () => {
  const events = [roleInput, { schema_version: 1, event_kind: 'validation_rejection', phase: 'Research', role: 'researcher',
    validation_stage: 'role_contract', attempt: 1 }, { schema_version: 1, event_kind: 'tokenizer_result', phase: 'Research', role: 'researcher',
    kind: 'messages', token_count: 25, duration_ms: 3 }, { schema_version: 1, event_kind: 'capture_status', phase: 'Capture',
    role: 'prompt_inspector', omitted_events: 2, maximum_bytes: 4096,
    omitted_event_kinds: { role_input: 1, completion_request: 1 }, omitted_reasons: { event_invalid: 2 } }];
  const text = formatPromptInspection(events);
  assert.match(text, /工程: Research\s+ロール: researcher/u);
  assert.match(text, /検証拒否: role_contract（試行2）/u);
  assert.match(text, /25 tokens/u);
  assert.match(text, /2件のイベントを省略/u);
  assert.match(text, /role_input: 1件/u);
});
