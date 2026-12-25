import test from 'node:test';
import assert from 'node:assert/strict';
import { assessRepeatedHoverObservations, summarizeHoverGeometryMismatch } from '../../src/electron/gui-smoke-shared-hover.js';

test('同一要素と状態だけを再利用候補とし異なる検出結果を報告する', () => {
  const observations = [
    { identity: 1, signature: 'a', changed: false },
    { identity: 1, signature: 'a', changed: true },
    { identity: 1, signature: 'b', changed: false },
    { identity: 2, signature: 'a', changed: false },
    { identity: 2, signature: 'a', changed: false, exception: true },
    { identity: 2, signature: 'a', changed: false },
  ];
  assert.deepEqual(assessRepeatedHoverObservations(observations),
    { total: 6, selected: 4, repeated: 2, mismatched: 1 });
});

test('ホバー再利用評価は欠測と不正な識別子を拒否する', () => {
  for (const input of [null, [{}], [{ identity: -1, signature: 'a', changed: false }],
    [{ identity: 1, signature: '', changed: false }], [{ identity: 1, signature: 'a' }]]) {
    assert.throws(() => assessRepeatedHoverObservations(input), TypeError);
  }
});

test('ホバー矩形診断は許容差と欠測を区別し数値だけを返す', () => {
  const rect = { x: 1, y: 2, width: 3, height: 4 };
  assert.equal(summarizeHoverGeometryMismatch([rect], [{ ...rect, x: 2 }]), null);
  assert.deepEqual(summarizeHoverGeometryMismatch([rect], [{ ...rect, y: 4 }]),
    { reason: 'geometry', index: 0, key: 'y', before: 2, after: 4 });
  assert.deepEqual(summarizeHoverGeometryMismatch([rect], []), { reason: 'shape' });
  assert.deepEqual(summarizeHoverGeometryMismatch([rect], [{ ...rect, width: NaN }]),
    { reason: 'nonfinite', index: 0, key: 'width' });
});
