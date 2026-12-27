import { createImageWorkflowStorage } from '../../src/platform/image-workflow-storage.js';
import { createComfyImageWorkflow } from '../../src/domain/comfy-image-workflow.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createMediaJobStorage } from '../../src/platform/media-job-storage.js';
import { createTestUserDataEnvironment } from '../test-infrastructure/test-user-data-environment.js';

test('媒体ジョブ台帳は版競合と不正状態を拒否する', async () => {
  const isolated = createTestUserDataEnvironment(process.cwd());
  try {
    const store = createMediaJobStorage({ directory: isolated.root });
    assert.deepEqual(await store.read(), { revision: 0, jobs: [] });
    const job = { id: 'job-1', request: { type: 'image' }, priority: 0, sequence: 0, attempt: 0, status: 'queued' };
    assert.equal(await store.save([job], 0), 1);
    await assert.rejects(store.save([job], 0));
    await assert.rejects(store.save([{ ...job, status: 'unknown' }], 1));
    assert.equal((await store.read()).jobs[0].status, 'queued');
  } finally { isolated.cleanup(); }
});

test('画像工程台帳は版を保持し競合を拒否する', async () => {
  const isolated = createTestUserDataEnvironment(process.cwd());
  try {
    const store = createImageWorkflowStorage({ directory: isolated.root });
    assert.deepEqual(await store.read(), { revision: 0, entries: [] });
    const graph = createComfyImageWorkflow({ prompt: 'sample', negative: '', width: 64, height: 64,
      seed: 1, steps: 2, cfg: 5 }, { checkpoint: 'model.safetensors', outputPrefix: 'ataraxia-1234567890123456' });
    const entries = [{ id: '12345678-1234-4234-8234-123456789abc', versions: [{ version: 1, name: 'Sample',
      modelId: 'sample', automatic: false, graph, created: 'now' }] }];
    const invalid = structuredClone(entries); invalid[0].versions[0].mode = 'region';
    await assert.rejects(store.save(invalid, 0), /mode/u);
    await store.save(entries, 0);
    assert.deepEqual((await store.read()).entries, entries);
    await assert.rejects(store.save(entries, 0), /revision/u);
  } finally { isolated.cleanup(); }
});
