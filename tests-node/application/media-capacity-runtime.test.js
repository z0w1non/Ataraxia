import test from 'node:test';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { createMediaCapacityRuntime } from '../../src/composition/media-capacity-runtime.js';

test('capacity runtime joins GPU and volume observations without starting a process by default', async () => {
  const check = createMediaCapacityRuntime({
    getGPUInfo: async () => ({ gpuDevice: [{ deviceString: 'GPU A' }] }),
    observationPorts: {
      inspectFileSystem: async () => ({ bavail: 100n, bsize: 10n }),
      inspectFile: async () => ({ dev: 1n }),
      readFreeMemory: () => 100, readTotalMemory: () => 200
    }
  });
  const result = await check({
    phase: 'generation', paths: { destination: resolve('destination'), temporary: resolve('temporary') },
    requirements: { ram_bytes: 10, vram_bytes: 10, storage_bytes: 100, temporary_bytes: 100 }
  });
  assert.equal(result.status, 'unknown');
  assert.equal(result.gpu_state, 'unknown');
  assert.equal(result.checks.find((item) => item.kind === 'shared_storage').status, 'available');
});
