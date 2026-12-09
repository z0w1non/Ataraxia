import test from 'node:test';
import assert from 'node:assert/strict';
import { convertNarrationText } from '../../src/domain/narration.js';

test('converts final answer Markdown to bounded plain speech text', () => {
  assert.equal(convertNarrationText('# Summary\n\n- Read [the guide](https://example.test) and `run` it.\n\n```js\nsecret()\n```'), 'Summary Read the guide and run it. [code omitted]');
});

test('rejects empty, oversized, and markup-only narration input', () => {
  for (const value of ['', '   ', '<tag></tag>', 'x'.repeat(32769)]) {
    assert.throws(() => convertNarrationText(value));
  }
});

test('rejects invalid input types', () => {
  assert.throws(() => convertNarrationText(null));
});
