import test from 'node:test';
import assert from 'node:assert/strict';
import { compareTextRevisions } from '../../src/domain/text-comparison.js';

test('produces aligned same, removed, and added rows for a revision', () => {
  assert.deepEqual(compareTextRevisions('alpha\nold\nomega', 'alpha\nnew\nomega'), [
    { kind: 'same', original: 'alpha', proposed: 'alpha' },
    { kind: 'removed', original: 'old', proposed: '' },
    { kind: 'added', original: '', proposed: 'new' },
    { kind: 'same', original: 'omega', proposed: 'omega' },
  ]);
});

test('normalizes line endings and keeps an unchanged revision as one same row', () => {
  assert.deepEqual(compareTextRevisions('same text', 'same text'), [
    { kind: 'same', original: 'same text', proposed: 'same text' },
  ]);
  assert.deepEqual(compareTextRevisions('one\r\ntwo', 'one\ntwo'), [
    { kind: 'same', original: 'one', proposed: 'one' },
    { kind: 'same', original: 'two', proposed: 'two' },
  ]);
});

test('rejects invalid, oversized, and overlong-line inputs before comparison', () => {
  assert.throws(() => compareTextRevisions(null, 'x'), { code: 'TEXT_COMPARISON_INVALID' });
  assert.throws(() => compareTextRevisions('x'.repeat(65_537), 'x'), { code: 'TEXT_COMPARISON_LIMIT' });
  assert.throws(() => compareTextRevisions(Array.from({ length: 513 }, () => 'x').join('\n'), 'x'), { code: 'TEXT_COMPARISON_LIMIT' });
  assert.throws(() => compareTextRevisions('x', 'y', { maximumCharacters: 262_145 }), { code: 'TEXT_COMPARISON_LIMITS_INVALID' });
});

test('bounds display rows even when two allowed inputs have no shared lines', () => {
  const original = Array.from({ length: 512 }, (_, index) => `old-${index}`).join('\n');
  const proposed = Array.from({ length: 512 }, (_, index) => `new-${index}`).join('\n');
  assert.throws(() => compareTextRevisions(original, proposed, { maximumRows: 1_000 }), { code: 'TEXT_COMPARISON_ROWS_LIMIT' });
});
