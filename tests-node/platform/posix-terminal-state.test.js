import test from 'node:test';
import assert from 'node:assert/strict';
import { parsePosixProcessTerminal } from '../test-infrastructure/posix-process-terminal.js';

test('ps の端末欄を正規化し不正な出力は判定不能にする', () => {
  assert.equal(parsePosixProcessTerminal(' ?\n'), null);
  assert.equal(parsePosixProcessTerminal(' ??\n'), null);
  assert.equal(parsePosixProcessTerminal('  pts/2\n'), 'pts/2');
  assert.equal(parsePosixProcessTerminal(' ttys001\n'), 'ttys001');
  for (const value of ['', '\n', ' ?\nother', undefined]) {
    assert.throws(() => parsePosixProcessTerminal(value), TypeError);
  }
});
