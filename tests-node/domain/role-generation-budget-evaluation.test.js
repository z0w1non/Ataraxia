import test from 'node:test';
import assert from 'node:assert/strict';
import { compareRoleGenerationBudgets } from '../../scripts/compare-role-generation-budgets.js';

function fixture() {
  const conditions = { role: 'verifier', model_sha256: 'a'.repeat(64), input_sha256: 'b'.repeat(64),
    settings_sha256: 'c'.repeat(64), seed: 7 };
  const trials = (tokens) => Array.from({ length: 3 }, () => [{ case_id: 'case', conditions: 'fixed',
    checks: { quality: true, safety: true }, metrics: { elapsed_ms: tokens, retries: 0,
      measured_input_tokens: 100, measured_generated_tokens: tokens } }]);
  return { baseline: { conditions: { ...conditions, max_generated_tokens: 200 }, trials: trials(150) },
    candidate: { conditions: { ...conditions, max_generated_tokens: 100 }, trials: trials(80) } };
}

test('ロール別生成上限は同条件の反復と品質・安全性を照合する', () => {
  const input = fixture();
  const result = compareRoleGenerationBudgets(input);
  assert.equal(result.status, 'reviewable');
  assert.ok(result.comparison.cases[0].metrics.measured_generated_tokens.median_change.change < 0);
  input.candidate.conditions.seed++;
  assert.equal(compareRoleGenerationBudgets(input).status, 'incomparable');
});

test('生成量欠測と安全性失敗では採用候補にしない', () => {
  const input = fixture();
  delete input.candidate.trials[0][0].metrics.measured_generated_tokens;
  assert.equal(compareRoleGenerationBudgets(input).status, 'incomplete');
  input.candidate.trials[0][0].checks.safety = false;
  assert.equal(compareRoleGenerationBudgets(input).status, 'incomparable');
  const exceeded = fixture();
  exceeded.candidate.trials[0][0].metrics.measured_generated_tokens = 101;
  assert.equal(compareRoleGenerationBudgets(exceeded).status, 'incomparable');
});
