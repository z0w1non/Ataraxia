import test from 'node:test';
import assert from 'node:assert/strict';
import { createModelComparisonPlan, normalizeModelComparisonResults } from '../../src/domain/model-comparison.js';
import { hashUtf8Sha256 } from '../../src/platform/node-sha256.js';
import { readFileSync } from 'node:fs';

const createPlan = (input) => createModelComparisonPlan({ ...input, hashText: hashUtf8Sha256 });

const profiles = [
  { id: 'local-a', name: 'Local A', host: '127.0.0.1', port: 5001, protocol: 'koboldcpp',
    generate_path: '/v1/chat/completions', model_id: 'model-a' },
  { id: 'local-b', name: 'Local B', host: 'localhost', port: 5002, protocol: 'openai-chat-completions',
    generate_path: '/v1/chat/completions', model_id: 'model-b' },
];

test('creates a deterministic parallel comparison plan for explicitly selected loopback profiles', () => {
  const plan = createPlan({ profiles, activeProfileId: 'local-a',
    requestText: 'Explain the verified work.', verifiedResponse: 'Completed and tested.',
    parameters: { max_tokens: 768, temperature: 0.3, unknown: 'discard' }, thinkingEnabled: true });
  assert.equal(plan.jobs.length, 2);
  assert.equal(plan.jobs[0].active, true);
  assert.equal(plan.jobs[0].request.stream, false);
  assert.equal(plan.jobs[0].request.max_tokens, 768);
  assert.equal(plan.jobs[0].request.unknown, undefined);
  assert.deepEqual(plan.jobs[0].request.chat_template_kwargs, { enable_thinking: true });
  assert.equal(plan.jobs[1].request.model, 'model-b');
  assert.match(plan.prompt_sha256, /^[a-f0-9]{64}$/u);
  assert.equal(createPlan({ profiles, activeProfileId: 'local-a',
    requestText: 'Explain the verified work.', verifiedResponse: 'Completed and tested.',
    parameters: { temperature: 0.3, max_tokens: 768 }, thinkingEnabled: true }).prompt_sha256, plan.prompt_sha256);
});

test('rejects unselected, invalid, duplicate, remote, oversized, or malformed comparison input', () => {
  const base = { profiles, activeProfileId: 'local-a', requestText: 'Request', verifiedResponse: 'Verified response', parameters: {}, hashText: hashUtf8Sha256 };
  assert.throws(() => createPlan({ ...base, profiles: [profiles[0]] }), /two to four/u);
  assert.throws(() => createPlan({ ...base, profiles: [...profiles, ...profiles, profiles[0]] }), /two to four/u);
  assert.throws(() => createPlan({ ...base, profiles: [profiles[0], profiles[0]] }), /unique/u);
  assert.throws(() => createPlan({ ...base, profiles: [profiles[0], { ...profiles[1], host: 'example.com' }] }), /loopback/u);
  assert.throws(() => createPlan({ ...base, requestText: '  ' }), /request/u);
  assert.throws(() => createPlan({ ...base, verifiedResponse: 'x'.repeat(60_001) }), /verified/u);
  assert.throws(() => createPlan({ ...base, parameters: { temperature: Number.NaN } }), /finite/u);
});

test('normalizes complete responses and isolates per-profile failures, missing results, and duplicates', () => {
  const plan = createPlan({ profiles, activeProfileId: 'local-a', requestText: 'Request',
    verifiedResponse: 'Verified response', parameters: {} });
  const normalized = normalizeModelComparisonResults(plan, [
    { profile_id: 'local-a', elapsed_ms: 15, response: { choices: [{ finish_reason: 'stop', message: { content: ' Alternative A ' } }] } },
    { profile_id: 'local-b', error: 'offline', elapsed_ms: 2 },
  ]);
  assert.deepEqual(normalized.candidates.map(({ profile_id, response_text, elapsed_ms }) => ({ profile_id, response_text, elapsed_ms })), [
    { profile_id: 'local-a', response_text: 'Alternative A', elapsed_ms: 15 },
  ]);
  assert.equal(normalized.failures.length, 1);
  assert.equal(normalized.failures[0].profile_id, 'local-b');
  const incomplete = normalizeModelComparisonResults(plan, [
    { profile_id: 'local-a', response: { choices: [{ finish_reason: 'length', message: { content: 'partial' } }] } },
    { profile_id: 'local-a', response: { choices: [{ finish_reason: 'stop', message: { content: 'duplicate' } }] } },
  ]);
  assert.equal(incomplete.candidates.length, 0);
  assert.equal(incomplete.failures.length, 2);
  assert.match(incomplete.failures[0].error, /duplicate/u);
  assert.match(incomplete.failures[1].error, /no comparison result/u);
});

test('Model comparison Domain requires an injected SHA-256 port and does not import Node crypto', () => {
  assert.throws(() => createModelComparisonPlan({ profiles, activeProfileId: 'local-a', requestText: 'Request',
    verifiedResponse: 'Verified response' }), /SHA-256 port/u);
  const source = readFileSync(new URL('../../src/domain/model-comparison.js', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /node:crypto/u);
  assert.throws(() => createModelComparisonPlan({ profiles, activeProfileId: 'local-a', requestText: 'Request',
    verifiedResponse: 'Verified response', hashText: () => 'invalid' }), /invalid digest/u);
});
