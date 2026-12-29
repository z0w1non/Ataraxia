import test from 'node:test';
import assert from 'node:assert/strict';
import { createTextModelAcquisitionRuntime } from '../../src/composition/text-model-acquisition-runtime.js';

test('モデル取得の構成は候補と観測資源を取得サービスへ渡す', async () => {
  const service = createTextModelAcquisitionRuntime({ getDirectory: () => 'models',
    readGpuInventory: async () => ({ devices: [{ name: 'test GPU', free_bytes: 1024 }] }) });
  assert.ok(service.list().length > 0);
  const recommendation = await service.recommend({ purpose: 'general' });
  assert.equal(recommendation.resources.freeVram, 1024);
  assert.ok(recommendation.resources.freeRam > 0);
});

test('GPU 系列ごとの空き容量で候補を評価し未知の GPU を保証しない', async () => {
  const service = createTextModelAcquisitionRuntime({ getDirectory: () => 'models', readGpuInventory: async () => ({ devices: [
    { name: 'NVIDIA RTX 3060', free_bytes: 8 * 1024 ** 3 },
    { name: 'NVIDIA RTX 4090', free_bytes: 24 * 1024 ** 3 },
    { name: 'Other GPU', free_bytes: null },
  ] }) });
  const result = await service.recommend({ purpose: 'work', context: 4096 });
  assert.deepEqual(result.resources.gpus.map(gpu => gpu.family), ['RTX 30', 'RTX 40']);
  assert.ok(result.byGpuFamily['RTX 30'].some(row => row.status === 'gpu'));
  assert.ok(result.byGpuFamily['RTX 40'].filter(row => row.status === 'gpu').length
    > result.byGpuFamily['RTX 30'].filter(row => row.status === 'gpu').length);
});
