import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createLocalExecutionObservation, createWindowsCudaLoaderObservation } from '../../src/platform/local-execution-resource-observation.js';

test('GPU observation excludes software devices and tolerates unavailable loaders', async () => {
  const root = path.resolve('synthetic-windows');
  const observe = createLocalExecutionObservation({ platform: 'win32', systemRoot: root,
    getGPUInfo: async () => ({ gpuDevice: [{ vendorId: 0x1414, deviceId: 0x008c }] }),
    checkAccess: async () => { throw new Error('unavailable'); }, readThreads: () => 4, readMemory: () => 1024 });
  assert.deepEqual(await observe(), { hardwareGpu: false, vulkanLoader: false, availableThreads: 4, freeRam: 1024 });
  const cuda = createWindowsCudaLoaderObservation({ platform: 'win32', systemRoot: root,
    checkAccess: async file => assert.equal(file, path.join(root, 'System32', 'nvcuda.dll')) });
  assert.equal(await cuda(), true);
});
