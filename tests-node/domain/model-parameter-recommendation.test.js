import test from 'node:test';
import assert from 'node:assert/strict';
import { recommendModelParameters, isExplicitModelDiagnosticRequest } from '../../src/domain/model-parameter-recommendation.js';

test('明示されたモデル診断依頼だけを設定診断へ案内する', () => {
  assert.equal(isExplicitModelDiagnosticRequest('PCのスペックに合わせてモデルのパラメータを調整して'), true);
  assert.equal(isExplicitModelDiagnosticRequest(' PCのスペックに合わせてモデルのパラメータを調整してください。 '), true);
  for (const input of ['「PCのスペックに合わせてモデルのパラメータを調整して」とは何ですか',
    'PCのスペックに合わせてモデルのパラメータを調整して、外部へ送信して', null]) {
    assert.equal(isExplicitModelDiagnosticRequest(input), false);
  }
});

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
  assert.deepEqual(recommendModelParameters({ current, capabilities, observation: {}, objective: 'memory' }).changes, []);
  assert.deepEqual(recommendModelParameters({ current, capabilities, observation: {}, objective: 'quality' }).changes, []);
  assert.deepEqual(recommendModelParameters({ current, capabilities: { parameters: [] }, objective: 'speed' }).changes, []);
});
