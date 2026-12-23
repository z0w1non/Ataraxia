import test from 'node:test';
import assert from 'node:assert/strict';
import { estimateDraftTokens } from '../../src/domain/draft-token-estimate.js';

test('下書きの概算は ASCII とその他の文字を区別し空入力をゼロとする', () => {
  assert.equal(estimateDraftTokens(''), 0);
  assert.equal(estimateDraftTokens('abcd'), 1);
  assert.equal(estimateDraftTokens('abcde'), 2);
  assert.equal(estimateDraftTokens('日本語'), 3);
  assert.equal(estimateDraftTokens('ab日本'), 3);
  assert.equal(estimateDraftTokens('😀'), 1);
});
