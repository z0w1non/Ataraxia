import test from 'node:test';
import assert from 'node:assert/strict';
import { assertResearcherEvidence } from '../../src/domain/researcher-evidence.js';

test('Researcherは空と重複を拒否し、依頼の文言に依存せず所見を受け入れる', () => {
  const summary = 'The user is asking for an explanation based on facts and evidence, not a new implementation or a plan.';
  const goal = 'Explain why two plus two is four.';
  assert.throws(() => assertResearcherEvidence({ findings: [summary, summary] }, goal), { code: 'RESEARCHER_DUPLICATE_FINDING' });
  assert.throws(() => assertResearcherEvidence({ findings: [' ', ''] }, goal), { code: 'RESEARCHER_FINDINGS_REQUIRED' });
  assert.doesNotThrow(() => assertResearcherEvidence({ findings: [summary] }, goal));
  assert.doesNotThrow(() => assertResearcherEvidence({ findings: ['Adding two and two combines both quantities into one total.'] }, goal));
  assert.doesNotThrow(() => assertResearcherEvidence({ findings: ['A reviewer role should inspect the material without changing it.'] },
    'Which role should handle a read-only review?'));
  assert.doesNotThrow(() => assertResearcherEvidence({ findings: ['The user is asking about addition.',
    'Addition combines both quantities into one total.'] }, goal));
});
