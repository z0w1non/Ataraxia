import test from 'node:test';
import assert from 'node:assert/strict';
import { createPersonalMemoryStore } from '../../src/application/personal-memory-store.js';

test('個人メモリStoreは専用ファイルをatomic保存し欠損時だけ空catalogを返す', async () => {
  let value; const writes = [];
  const store = createPersonalMemoryStore({ filePath: '/userdata/personal-memories.json', fileSystem: {
    async readJson(file) { if (!value) throw Object.assign(new Error('missing'), { code: 'ENOENT' }); assert.equal(file, '/userdata/personal-memories.json'); return value; },
    async writeJsonAtomically(file, content) { writes.push([file, content]); value = structuredClone(content); },
  } });
  assert.deepEqual(await store.load(), { schema_version: 1, entries: [] });
  const saved = await store.save({ schema_version: 1, entries: [{ id: 'one', type: 'user', path: '', text: 'Local only.' }] });
  assert.deepEqual(await store.load(), saved);
  assert.equal(writes.length, 1);
});

test('破損catalogは保存で修復せず、atomic writeを呼ばない', async () => {
  let writes = 0;
  const store = createPersonalMemoryStore({ filePath: '/userdata/personal-memories.json', fileSystem: {
    async readJson() { return { schema_version: 9, entries: [] }; },
    async writeJsonAtomically() { writes += 1; },
  } });
  await assert.rejects(store.load(), { code: 'PERSONAL_MEMORY_INVALID' });
  await assert.rejects(store.save({ schema_version: 1, entries: [{ id: 'bad', type: 'system', path: '', text: 'x' }] }), { code: 'PERSONAL_MEMORY_INVALID' });
  assert.equal(writes, 0);
});
