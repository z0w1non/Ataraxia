import test from 'node:test';
import assert from 'node:assert/strict';
import { createPersonalMemoryApplication } from '../../src/application/personal-memory-application.js';
import { createPersonalMemoryCatalog } from '../../src/domain/personal-memory.js';
import { hashUtf8Sha256 } from '../../src/platform/node-sha256.js';

test('個人メモリ管理はpreviewとfingerprintを使い、取消・競合時には保存しない', async () => {
  let catalog = createPersonalMemoryCatalog([{ id: 'one', type: 'user', path: '', text: 'Original' }]);
  let writes = 0;
  const app = createPersonalMemoryApplication({ loadCatalog: async () => catalog,
    saveCatalog: async (next) => { writes += 1; catalog = next; return next; }, hashText: hashUtf8Sha256 });
  const preview = await app.prepareManagement();
  assert.equal(preview.catalog.entries[0].text, 'Original');
  assert.equal(writes, 0);
  const cancelled = await app.manage({ edit: async () => null });
  assert.equal(cancelled.status, 'cancelled'); assert.equal(writes, 0);
  catalog = createPersonalMemoryCatalog([]);
  await assert.rejects(app.saveReviewed({ fingerprint: preview.fingerprint, json: JSON.stringify(preview.catalog) }), { code: 'PERSONAL_MEMORY_STALE' });
  assert.equal(writes, 0);
});

test('管理内容を検証して一度だけ保存し、挿入は最新entryを出典付きで取得する', async () => {
  let catalog = createPersonalMemoryCatalog([]); let writes = 0;
  const app = createPersonalMemoryApplication({ loadCatalog: async () => catalog,
    saveCatalog: async (next) => { writes += 1; catalog = next; return next; }, hashText: hashUtf8Sha256 });
  const preview = await app.prepareManagement();
  const saved = await app.saveReviewed({ fingerprint: preview.fingerprint, json: JSON.stringify({ schema_version: 1,
    entries: [{ id: 'style', type: 'context', path: 'writing', text: 'Use active voice.' }] }) });
  assert.equal(saved.catalog.entries.length, 1); assert.equal(writes, 1);
  assert.equal((await app.search({ query: 'active voice', path: 'writing' })).length, 1);
  assert.deepEqual(await app.getInsertionCandidates({ query: 'voice' }), { status: 'ready', entries: catalog.entries });
  assert.equal((await app.formatInsertion('style')).text, '[Personal memory: context / writing]\nUse active voice.');
  assert.equal((await app.formatInsertion('missing')), null);
});
