import test from 'node:test';
import assert from 'node:assert/strict';

// 診断レポーターの失敗経路を明示実行するときだけ使用する。
test('synthetic assertion failure', () => {
  assert.equal('synthetic-private-value', 'expected');
});

test('synthetic dependency failure', () => {
  throw Object.assign(new Error('synthetic-private-detail'), { code: 'ERR_MODULE_NOT_FOUND' });
});
