import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, writeFile, access } from 'node:fs/promises';
import path from 'node:path';
import { createMediaModelCatalogRuntime } from '../../src/composition/media-model-catalog-runtime.js';
import { createMediaModelCatalogStore } from '../../src/platform/media-model-catalog-storage.js';
import { createTestUserDataEnvironment } from '../test-infrastructure/test-user-data-environment.js';

test('実ファイルの登録・共有・移動と所有外の削除拒否を検証する', async () => {
  const isolated = createTestUserDataEnvironment(process.cwd());
  try {
    const source = path.join(isolated.root, 'external.bin'), managed = path.join(isolated.root, 'managed');
    const data = Buffer.from('synthetic model');
    await writeFile(source, data);
    let allowed = true;
    const catalog = createMediaModelCatalogRuntime({ directory: isolated.root, managedDirectory: managed,
      authorize: async () => allowed, now: () => '2026-12-26T00:00:00.000Z' });
    const metadata = { id: 'sample', backend: 'generator', capabilities: ['image'], platforms: [process.platform],
      version: '1', ram_bytes: 1, vram_bytes: 1, quality: 80, speed: 60, license: 'synthetic' };
    const request = { mode: 'balanced', capability: 'image', platform: process.platform, backends: ['generator'],
      ram_bytes: 2, vram_bytes: 2 };
    await catalog.register(metadata, source);
    assert.equal((await catalog.select(request)).model.id, 'sample');
    await assert.rejects(catalog.removeLocation('sample', source, { deleteFile: true }));
    assert.deepEqual(await readFile(source), data);
    const first = path.join(managed, 'first.bin'), second = path.join(managed, 'second.bin');
    await catalog.copyLocation('sample', source, first);
    const moved = await catalog.moveLocation('sample', first, second);
    assert.equal(moved.sourceRemoved, true);
    await assert.rejects(access(first));
    assert.deepEqual(await readFile(second), data);
    await catalog.markUsed('sample');
    assert.equal((await catalog.select(request)).model.last_used, '2026-12-26T00:00:00.000Z');
    allowed = false;
    await assert.rejects(catalog.removeLocation('sample', second, { deleteFile: true }), { code: 'CATALOG_APPROVAL_REQUIRED' });
    allowed = true;
    await catalog.removeLocation('sample', second, { deleteFile: true });
    await assert.rejects(access(second));
    assert.deepEqual(await readFile(source), data);
    const store = createMediaModelCatalogStore({ directory: isolated.root });
    await assert.rejects(store.save([], 0), { code: 'CATALOG_CONFLICT' });
    await catalog.unregister('sample');
    assert.equal((await catalog.select(request)).model, null);
  } finally { isolated.cleanup(); }
});
