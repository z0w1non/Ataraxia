import test from 'node:test';
import assert from 'node:assert/strict';
import { combineMediaQuality, selectBestMediaCandidate, validateMediaQualityPolicy } from '../../src/domain/media-quality.js';

const check = (outcome, score) => ({ outcome, score, evidence: 'synthetic evidence' });
test('品質判定は技術と意味を区別し、合格と根拠のある最良候補を選ぶ', () => {
  const improve = combineMediaQuality(check('pass'), check('improve', 0.9));
  const pass = combineMediaQuality(check('pass'), check('pass', 0.7));
  const unknown = combineMediaQuality(check('indeterminate'), check('pass', 1));
  assert.equal(unknown.outcome, 'indeterminate');
  const candidates = [improve, unknown, pass].map(evaluation => ({ evaluation }));
  assert.equal(selectBestMediaCandidate(candidates), candidates[2]);
  assert.equal(selectBestMediaCandidate([candidates[1]]), null);
  assert.throws(() => combineMediaQuality(check('pass', 2), check('pass')));
  assert.throws(() => validateMediaQualityPolicy({ maxAttempts: 0, maxElapsedMs: 100, maxResourceUnits: 1 }));
});

test('品質根拠が欠けた候補を最良結果に選ばない', () => {
  const valid = { evaluation: combineMediaQuality(check('pass'), check('improve', 0.4)) };
  const invalid = [null, {}, { evaluation: { outcome: 'pass' } },
    { evaluation: { outcome: 'pass', checks: { semantic: { score: 1 } } } },
    { evaluation: { outcome: 'unknown', checks: { semantic: { score: 1, evidence: 'synthetic' } } } }];
  assert.equal(selectBestMediaCandidate(invalid), null);
  assert.equal(selectBestMediaCandidate([...invalid, valid]), valid);
});
