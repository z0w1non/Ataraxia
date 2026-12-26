import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createBackgroundTagStore } from '../../src/platform/background-tag-store.js';

test('背景タグの保存は直列化し、不正な既存ファイルを保持する', async () => {
  const files = new Map(), file = path.join('managed', '.background-tags.json');
  const fileSystem = {
    async lstat(name) {
      if (!files.has(name)) throw Object.assign(new Error('missing'), { code: 'ENOENT' });
      return { isFile: () => true, isSymbolicLink: () => false, size: Buffer.byteLength(files.get(name)) };
    },
    async readFile(name) { return files.get(name); }, async mkdir() {},
    async writeFile(name, value) {
      if (files.has(name)) throw Object.assign(new Error('exists'), { code: 'EEXIST' });
      files.set(name, value);
    },
    async rename(from, to) { files.set(to, files.get(from)); files.delete(from); },
    async unlink(name) { files.delete(name); },
  };
  const store = createBackgroundTagStore({ directory: 'managed', pathApi: path, fileSystem });
  assert.equal((await store.read()).autoTag, false);
  await Promise.all([store.update(data => ({ ...data, autoTag: true })),
    store.update(data => ({ ...data, tags: { ['a'.repeat(64)]: ['海'] } }))]);
  assert.equal((await store.read()).autoTag, true);
  files.set(file, '{"version":2}');
  await assert.rejects(store.update(data => data));
  assert.equal(files.get(file), '{"version":2}');
  assert.equal(files.size, 1);
});
