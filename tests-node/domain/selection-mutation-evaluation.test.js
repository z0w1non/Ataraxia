import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateSelectionMutations } from '../../scripts/evaluate-selection-mutations.js';

test('合成変異の検出能力を全件と選択実行で比較し未知の依存は全件へ戻す', () => {
  const results = evaluateSelectionMutations();
  assert.ok(results.length >= 4);
  assert.ok(results.every((item) => item.full_detected && item.selected_detected));
  assert.ok(results.some((item) => item.selected_count < item.full_count));
  assert.equal(results.find((item) => item.id === 'dynamic').fallback, true);
});
