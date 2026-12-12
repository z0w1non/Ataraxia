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

test('matches the legacy default maxima and line-ending behavior at exact boundaries', () => {
  const maximumMessage = 'x'.repeat(1_048_576);
  assert.equal(getMarkdownCodeBlocksClipboardText(maximumMessage), '');
  assert.throws(() => getMarkdownCodeBlocksClipboardText(`${maximumMessage}x`), RangeError);

  const fence = '`'.repeat(3);
  const sixtyFourBlocks = Array.from({ length: 64 }, (_, index) => `${fence}text\rline-${index}\r${fence}`).join('\r');
  assert.equal(getMarkdownCodeBlocksClipboardText(sixtyFourBlocks).split('\r\n\r\n').length, 64);
  assert.throws(() => getMarkdownCodeBlocksClipboardText(`${sixtyFourBlocks}\r${fence}\rextra\r${fence}`), RangeError);

  const clipboardLimit = `${fence}\n${'x'.repeat(262_144)}\n${fence}`;
  assert.equal(getMarkdownCodeBlocksClipboardText(clipboardLimit).length, 262_144);
  assert.throws(() => getMarkdownCodeBlocksClipboardText(`${fence}\n${'x'.repeat(262_145)}\n${fence}`), RangeError);
  assert.equal(getMarkdownCodeBlocksClipboardText('   \r\t\r'), '');
  assert.equal(getMarkdownCodeBlocksClipboardText('~~~js\rnot a supported fence\r~~~'), '');
});
