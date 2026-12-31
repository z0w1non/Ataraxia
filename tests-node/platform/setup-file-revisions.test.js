import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { setupPathRevision, setupManagedAssetRevision, setupModelDirectoryRevision } from '../../src/platform/setup-file-revisions.js';
import { createTestUserDataEnvironment } from '../test-infrastructure/test-user-data-environment.js';

test('表示用の変更検出は配置、台帳、モデル一覧の変更を区別する', async () => {
  const isolated = createTestUserDataEnvironment(process.cwd());
  try {
    const root = path.join(isolated.root, 'managed'), asset = { id: 'sample', sha256: 'a'.repeat(64) };
    const before = await setupManagedAssetRevision(root, asset);
    assert.ok(before);
    const manual = path.join(root + '-manual', asset.id);
    await mkdir(manual, { recursive: true });
    await writeFile(path.join(manual, 'payload'), 'first');
    const placed = await setupManagedAssetRevision(root, asset);
    assert.notEqual(placed, before);
    await writeFile(path.join(manual, 'payload'), 'different size');
    assert.notEqual(await setupManagedAssetRevision(root, asset), placed);
    const models = path.join(isolated.root, 'models');
    await mkdir(models);
    const empty = await setupModelDirectoryRevision([models], {});
    await writeFile(path.join(models, 'model.gguf'), 'model');
    assert.notEqual(await setupModelDirectoryRevision([models], {}), empty);
    assert.notEqual(await setupPathRevision([models]), await setupPathRevision([manual]));
  } finally { isolated.cleanup(); }
});
