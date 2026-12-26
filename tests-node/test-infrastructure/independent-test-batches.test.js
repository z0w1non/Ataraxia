import test from 'node:test';
import assert from 'node:assert/strict';
import { runIndependentTestBatches } from './independent-test-batches.js';

test('先頭・途中・末尾の失敗後も独立バッチを実行して失敗を返す', async () => {
  for (const failure of [0, 1, 2]) {
    const visited = [];
    const result = await runIndependentTestBatches([0, 1, 2], async (index) => {
      visited.push(index);
      return { code: index === failure ? 1 : 0, signal: null, timedOut: false };
    });
    assert.deepEqual(visited, [0, 1, 2]);
    assert.equal(result.code, 1);
  }
});

test('期限切れと終了未確認では後続バッチを開始しない', async () => {
  for (const failure of [{ code: 124, timedOut: true }, { code: 125 }, { code: null, signal: 'SIGTERM' }]) {
    const visited = [];
    const result = await runIndependentTestBatches([0, 1], async (index) => { visited.push(index); return failure; });
    assert.deepEqual(visited, [0]);
    assert.equal(result, failure);
  }
});
