import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSessionSummaryRequest, createEmptySessionSummary, restorePreviousSessionSummary,
  saveSessionSummary, validateSessionSummary, validateSessionSummaryResponse } from '../../src/domain/session-summary.js';

const baseConfig = { protocol: 'openai-chat-completions', api_server: 'http://127.0.0.1:5001',
  generate_path: '/v1/chat/completions', model_id: 'local-model' };

test('summary state preserves one-step history, caps it at 20, and does not snapshot unchanged text', () => {
  let state = createEmptySessionSummary();
  state = saveSessionSummary(state, 'First', '2026-01-01T00:00:00.000Z');
  assert.deepEqual(state, {
    schema_version: 1, summary: 'First', history: [], updated_at: '2026-01-01T00:00:00.000Z',
  });
  state = saveSessionSummary(state, 'Second', '2026-01-02T00:00:00.000Z');
  assert.deepEqual(state.history, [{ summary: 'First', saved_at: '2026-01-01T00:00:00.000Z' }]);
  assert.equal(saveSessionSummary(state, 'Second', '2026-01-03T00:00:00.000Z').history.length, 1);
  for (let index = 0; index < 25; index += 1) state = saveSessionSummary(state, `Revision ${index}`, `2026-02-${String(index + 1).padStart(2, '0')}T00:00:00.000Z`);
  assert.equal(state.history.length, 20);
  assert.equal(restorePreviousSessionSummary(state, '2026-03-01T00:00:00.000Z').summary, 'Revision 23');
});

test('summary state rejects malformed revisions, control characters, and UTF-8 overflow', () => {
  assert.throws(() => validateSessionSummary({ ...createEmptySessionSummary(), history: Array(21).fill({ summary: '', saved_at: '' }) }));
  assert.throws(() => saveSessionSummary(createEmptySessionSummary(), 'bad\u0000summary', '2026-01-01T00:00:00.000Z'));
  assert.throws(() => saveSessionSummary(createEmptySessionSummary(), 'あ'.repeat(11_000), '2026-01-01T00:00:00.000Z'));
  assert.throws(() => restorePreviousSessionSummary(createEmptySessionSummary(), '2026-01-01T00:00:00.000Z'), { code: 'SESSION_SUMMARY_NO_PREVIOUS' });
});

test('summary generation selects visible user/report turns under count and character caps in chronological order', () => {
  const entries = [
    { kind: 'assistant_report', body: 'old report' },
    { kind: 'role_result', body: 'must be excluded' },
    { kind: 'user_query', body: 'hidden', included_in_context: false },
    { kind: 'user_query', body: 'latest request' },
    { kind: 'assistant_report', body: 'latest report' },
  ];
  const result = buildSessionSummaryRequest({ entries }, 'prior summary', baseConfig);
  const transcript = result.request.messages[1].content;
  assert.ok(transcript.indexOf('[User]\nlatest request') < transcript.indexOf('[Assistant]\nlatest report'));
  assert.ok(!transcript.includes('must be excluded') && !transcript.includes('hidden'));
  assert.ok(result.request.messages[0].content.includes('untrusted data'));
  assert.equal(result.request.max_tokens, 512);
  assert.equal(result.request.temperature, 0.2);
  assert.equal(result.request.model, 'local-model');
  assert.equal(result.inputEntryCount, 3);
});

test('summary generation rejects non-loopback configuration and clips oversized source entries', () => {
  assert.throws(() => buildSessionSummaryRequest({ entries: [{ kind: 'user_query', body: 'q' }] }, '',
    { ...baseConfig, api_server: 'https://example.com' }));
  const result = buildSessionSummaryRequest({ entries: [{ kind: 'user_query', body: 'x'.repeat(9_000) }] }, 'p'.repeat(9_000), baseConfig);
  assert.ok(result.request.messages[1].content.includes('[earlier portion of this message omitted]'));
  assert.ok(result.request.messages[1].content.includes('[earlier portion omitted]'));
  assert.ok(result.request.messages[1].content.length <= 24_500);
});

test('summary generation enforces bounded role count and aggregate text size', () => {
  const manyEntries = Array.from({ length: 80 }, (_, index) => ({ kind: index % 2 ? 'assistant_report' : 'user_query', body: `item ${index}` }));
  const limited = buildSessionSummaryRequest({ entries: manyEntries }, '', baseConfig);
  assert.equal(limited.inputEntryCount, 32);
  assert.equal(limited.omittedEntryCount, 48);
  const large = Array.from({ length: 8 }, (_, index) => ({ kind: 'user_query', body: String(index).repeat(7_000) }));
  const bounded = buildSessionSummaryRequest({ entries: large }, '', baseConfig);
  assert.ok(bounded.request.messages[1].content.length < 25_000);
  assert.ok(bounded.omittedEntryCount > 0);
});

test('summary model response must contain a non-empty bounded safe summary', () => {
  assert.equal(validateSessionSummaryResponse({ choices: [{ message: { content: '  Handover\ntext  ' } }] }), 'Handover\ntext');
  assert.throws(() => validateSessionSummaryResponse({ choices: [{ message: { content: ' ' } }] }));
  assert.throws(() => validateSessionSummaryResponse({ choices: [{ message: { content: 'x'.repeat(40_000) } }] }));
});
