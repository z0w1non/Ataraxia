import test from 'node:test';
import assert from 'node:assert/strict';
import { parseTestDetectionArguments } from '../../scripts/test-detection-arguments.js';

test('変異評価の引数は許可された比較と反復だけを受け入れる', () => {
  const ids = ['ownership', 'retry-cancel'];
  assert.deepEqual(parseTestDetectionArguments([], ids), { compare: false, compareGraph: false, rounds: 1, selectedMutation: undefined });
  assert.deepEqual(parseTestDetectionArguments(['--compare-stages', '--compare-graph', '--mutation', 'retry-cancel', '--rounds', '3'], ids),
    { compare: true, compareGraph: true, rounds: 3, selectedMutation: 'retry-cancel' });
  for (const args of [['--mutation'], ['--compare-stages', '--mutation', 'unknown'], ['--rounds', '3'],
    ['--compare-graph'], ['--compare-stages', '--compare-graph'], ['--compare-stages', '--rounds', '2'],
    ['--compare-stages', '--compare-stages'], ['--compare-stages', '--mutation', '--rounds']]) {
    assert.throws(() => parseTestDetectionArguments(args, ids), TypeError);
  }
});
