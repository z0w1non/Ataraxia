import test from 'node:test';
import assert from 'node:assert/strict';
import { createConversationImageReference } from '../../src/platform/electron-image-reference.js';
import { createPoseControlPng } from '../../scripts/pose-control-fixture.js';

test('有効な参照 PNG は再変換せず不正な入力を拒否する', () => {
  const convert = createConversationImageReference({ createFromBuffer() { throw new Error('decode'); } });
  const bytes = createPoseControlPng(64);
  assert.equal(convert(bytes), bytes);
  assert.throws(() => convert(Buffer.alloc(0)));
  assert.throws(() => convert(Buffer.from('invalid')));
});
