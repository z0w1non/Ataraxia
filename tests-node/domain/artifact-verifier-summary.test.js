import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeArtifactVerifierSummary } from '../../src/domain/artifact-verifier-summary.js';

test('成果物の検証要約は確認範囲を限定し失敗時の完了主張を除く', () => {
  const task = { interpretation: { artifact: { headings: ['Scope', 'Risks'], require_order: true, max_lines: 4, actions: [{ path: 'brief.md', action: 'create' }] } } };
  const result = { verified: true, result: 'All requirements satisfied.', role_text: 'Complete',
    findings: [], evidence: ['brief.md contains Scope and Risks.'] };
  const normalized = normalizeArtifactVerifierSummary(result, task, 'English');
  assert.match(normalized.result, /brief\.md.*heading order.*line count/u);
  assert.match(normalized.result, /Semantic correctness.*not independently assessed/u);
  assert.doesNotMatch(normalized.result, /All requirements satisfied/u);
  assert.deepEqual(normalized.evidence, result.evidence);
  const failed = normalizeArtifactVerifierSummary({ ...result, verified: false, findings: ['Missing Risks.'] }, task, 'Japanese');
  assert.match(failed.result, /未検証|確認できません/u);
  assert.doesNotMatch(failed.role_text, /Complete/u);
  assert.deepEqual(failed.findings, ['Missing Risks.']);
  assert.equal(normalizeArtifactVerifierSummary(result, { goal: 'Explain the result.' }, 'English'), result);
});
