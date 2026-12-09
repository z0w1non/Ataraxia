import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeSessionTags } from '../../src/domain/session-tags.js';

test('タグ入力をカンマ・改行で分割し、大文字小文字を区別せず重複を除く', () => {
  assert.deepEqual(normalizeSessionTags('design, urgent\nDesign\n review '), ['design', 'urgent', 'review']);
  assert.deepEqual(normalizeSessionTags([]), []);
});

test('タグと入力を上限・制御文字で検証し、拒否時は値を返さない', () => {
  for (const input of ['x'.repeat(2049), 'bad\0tag', Array.from({ length: 17 }, (_, index) => `tag${index}`), ['x'.repeat(33)]]) {
    assert.throws(() => normalizeSessionTags(input));
  }
});
