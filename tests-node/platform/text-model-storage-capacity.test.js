import test from 'node:test';
import assert from 'node:assert/strict';
import { checkTextModelStorageCapacity } from '../../src/platform/text-model-storage-capacity.js';

test('保存容量の確認は相対パスと不正な必要量を拒否する', async () => {
  assert.equal(await checkTextModelStorageCapacity('relative', 1), false);
  assert.equal(await checkTextModelStorageCapacity(process.cwd(), 0), false);
  assert.equal(typeof await checkTextModelStorageCapacity(process.cwd(), 1), 'boolean');
});
