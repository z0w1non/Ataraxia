import test from 'node:test';
import assert from 'node:assert/strict';
import { recommendModelParameters } from '../../src/domain/model-parameter-recommendation.js';

const current = { context_size: 2048, max_tokens: 512, temperature: 0.7 };
const capabilities = { parameters: ['context_size', 'max_tokens'], max_context: 4096, restart_parameters: ['context_size'] };
test('recommendations respect declared capabilities and distinguish estimates', () => {
  const result = recommendModelParameters({ current, capabilities, observation: { ram: { free_bytes: 1024 } }, objective: 'memory' });
  assert.equal(result.measured, false);
  assert.equal(result.observation.gpu, 'unknown');
  assert.deepEqual(result.changes.map(({ name, value, restart }) => [name, value, restart]),
    [['max_tokens', 256, false], ['context_size', 1024, true]]);
  assert.deepEqual(current, { context_size: 2048, max_tokens: 512, temperature: 0.7 });
});
test('unknown memory and unsupported settings never produce capacity-based suggestions', () => {
  for (const objective of ['memory', 'quality']) {
    assert.deepEqual(recommendModelParameters({ current, capabilities, observation: {}, objective }).changes, []);
  }
  assert.deepEqual(recommendModelParameters({ current, capabilities: { parameters: [] }, objective: 'speed' }).changes, []);
});
