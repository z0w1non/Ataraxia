import test from 'node:test';
import assert from 'node:assert/strict';
import { coreReliabilityCases, scoreCoreDependencies } from '../../scripts/core-reliability-cases.js';

test('独立工程の順序は許容し、依存違反と過不足は拒否する', () => {
  assert.equal(scoreCoreDependencies(['a', 'b', 'c'], [['a', 'c']], ['b', 'a', 'c']), true);
  assert.equal(scoreCoreDependencies(['a', 'b', 'c'], [['a', 'c']], ['c', 'a', 'b']), false);
  assert.equal(scoreCoreDependencies(['a'], [], ['a', 'a']), false);
  assert.equal(scoreCoreDependencies([], [], null), false);
  assert.equal(scoreCoreDependencies([], [], []), true);
});

test('開発用と確認用を分け、履歴を独立したメッセージとして保持する', () => {
  const dev = coreReliabilityCases('dev'), holdout = coreReliabilityCases('holdout');
  assert.equal(dev.length, 8);
  assert.equal(holdout.length, 8);
  assert.equal(new Set([...dev, ...holdout].map(item => item.key)).size, 16);
  assert.ok(holdout.some(item => item.conversationMessages.length));
  for (const item of [...dev, ...holdout]) for (const edge of item.order_edges) {
    assert.ok(edge.every(role => item.expected_roles.includes(role)));
  }
});
