import test from 'node:test';
import assert from 'node:assert/strict';
import { createAgentProfileStore } from '../../src/application/agent-profile-store.js';

test('プロフィールStoreは専用JSONを原子的に保存し欠損時は空catalogを返す', async () => {
  let value; let writes = 0;
  const store = createAgentProfileStore({ filePath: '/userdata/agent-profiles.json', fileSystem: {
    async readJson(path) { assert.equal(path, '/userdata/agent-profiles.json'); if (!value) throw Object.assign(new Error('missing'), { code: 'ENOENT' }); return value; },
    async writeJsonAtomically(path, catalog) { assert.equal(path, '/userdata/agent-profiles.json'); writes += 1; value = structuredClone(catalog); },
  } });
  assert.deepEqual(await store.load(), { schema_version: 1, default_profile_id: '', profiles: [] });
  const saved = await store.save({ schema_version: 1, default_profile_id: 'a', profiles: [{ id: 'a', name: 'A', description: '', instructions: 'Do it.' }] });
  assert.deepEqual(await store.load(), saved);
  assert.equal(writes, 1);
});

test('不正なプロフィールcatalogは読込時に拒否し書込みを行わない', async () => {
  let writes = 0;
  const store = createAgentProfileStore({ filePath: '/userdata/agent-profiles.json', fileSystem: {
    async readJson() { return { schema_version: 9, profiles: [] }; }, async writeJsonAtomically() { writes += 1; },
  } });
  await assert.rejects(store.load(), { code: 'AGENT_PROFILE_INVALID' });
  await assert.rejects(store.save({ schema_version: 1, profiles: [{ id: '../x' }] }), { code: 'AGENT_PROFILE_INVALID' });
  assert.equal(writes, 0);
});
