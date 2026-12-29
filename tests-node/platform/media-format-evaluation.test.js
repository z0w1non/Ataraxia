import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateMediaFormats } from '../../scripts/media-format-evaluation.js';

test('メディア形式の比較は合成素材を検査し、各形式の採否と表示制約を記録する', () => {
  const result = evaluateMediaFormats();
  assert.equal(result.length, 8);
  assert.equal(new Set(result.map(r => r.kind)).size, 8);
  for (const entry of result) {
    assert.equal(entry.valid, true);
    assert.ok(entry.preview && entry.decision);
  }
});
