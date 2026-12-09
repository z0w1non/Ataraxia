import test from 'node:test';
import assert from 'node:assert/strict';
import { getMarkdownCodeBlocksClipboardText } from '../../src/domain/markdown-code-copy.js';

test('copies only complete fenced code blocks in source order without fences or language labels', () => {
  const message = 'before\n```js\nconst safe = true;\n```\nafter\n  ```python\nprint("ok")\n  ```';
  assert.equal(getMarkdownCodeBlocksClipboardText(message), 'const safe = true;\r\n\r\nprint("ok")');
});

test('ignores unclosed fences and messages without complete code blocks', () => {
  assert.equal(getMarkdownCodeBlocksClipboardText('text only'), '');
  assert.equal(getMarkdownCodeBlocksClipboardText('```js\nnot closed'), '');
  assert.equal(getMarkdownCodeBlocksClipboardText('```js\nfirst\n```\n```ts\npartial'), 'first');
});

test('rejects message, block-count, clipboard, and invalid configured limits', () => {
  assert.throws(() => getMarkdownCodeBlocksClipboardText('x'.repeat(11), { maximumCharacters: 10 }), RangeError);
  const blocks = Array.from({ length: 2 }, () => '```\nx\n```').join('\n');
  assert.throws(() => getMarkdownCodeBlocksClipboardText(blocks, { maximumBlocks: 1 }), RangeError);
  assert.throws(() => getMarkdownCodeBlocksClipboardText('```\n123456\n```', { maximumClipboardCharacters: 5 }), RangeError);
  assert.throws(() => getMarkdownCodeBlocksClipboardText('text', { maximumBlocks: 0 }), RangeError);
});
