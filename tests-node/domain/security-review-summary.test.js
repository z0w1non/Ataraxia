import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeSecurityReviewSummary } from '../../src/domain/security-review-summary.js';

const review = (overrides = {}) => ({ risk_level: 'high', findings: [], required_actions: [],
  role_text: 'A material exposure was found.', result: 'A mitigation is required.', ...overrides });

test('rejects English and Japanese summaries that deny a structured high or critical risk', () => {
  for (const output of [
    review({ role_text: 'No high security risks were identified.' }),
    review({ risk_level: 'critical', result: '重大なセキュリティリスクはありません。' }),
  ]) {
    assert.throws(() => normalizeSecurityReviewSummary(output), { code: 'SECURITY_REVIEW_SUMMARY_CONTRADICTION' });
  }
});

test('adds the localized structured severity when both summaries omit it, without changing other fields', () => {
  const source = review({ role_text: 'Untrusted input reaches the operation.', result: 'The path escapes its approved root.' });
  const normalized = normalizeSecurityReviewSummary(source, 'English');
  assert.equal(normalized.role_text, 'High risk: Untrusted input reaches the operation.');
  assert.equal(source.role_text, 'Untrusted input reaches the operation.');
  assert.deepEqual(normalized.findings, source.findings);
  assert.equal(normalizeSecurityReviewSummary(review({ risk_level: 'critical' }), 'Japanese').role_text,
    '重大リスク: A material exposure was found.');
});

test('preserves consistent severity labels and leaves lower structured risk summaries unchanged', () => {
  const labeled = review({ role_text: 'High risk: A material exposure was found.' });
  assert.deepEqual(normalizeSecurityReviewSummary(labeled), labeled);
  const low = review({ risk_level: 'low', role_text: 'No material risk was found.' });
  assert.deepEqual(normalizeSecurityReviewSummary(low), low);
});
