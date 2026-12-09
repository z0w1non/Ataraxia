import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeSessionPriority, normalizeSessionStatus } from '../../src/domain/session-classification.js';

test('セッション状態と優先度は仕様の値だけを受け入れる', () => {
  assert.equal(normalizeSessionStatus('in_progress'), 'in_progress');
  assert.equal(normalizeSessionStatus(''), '');
  assert.equal(normalizeSessionPriority('urgent'), 'urgent');
  assert.equal(normalizeSessionPriority(''), '');
  for (const value of ['complete', 'TODO', ' done ', null, 1]) assert.throws(() => normalizeSessionStatus(value));
  for (const value of ['critical', 'HIGH', ' medium ', null, 1]) assert.throws(() => normalizeSessionPriority(value));
});
