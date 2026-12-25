import test from 'node:test';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { createMediaCapacityExecutionRuntime, createMediaCapacityRuntime } from '../../src/composition/media-capacity-runtime.js';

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

test('media phases reobserve the requested GPU and stop before generation when it becomes busy', async () => {
  const events = [];
  let free = 4;
  const paths = { destination: resolve('destination'), temporary: resolve('temporary') };
  const requirements = { ram_bytes: 10, vram_bytes: 1024 * 1024, gpu_id: 'GPU-A',
    storage_bytes: 100, temporary_bytes: 100 };
  const operations = Object.fromEntries(['acquisition', 'extraction', 'generation'].map(phase => [phase, {
    prepare: () => ({ paths, requirements, input: phase }),
    execute: (input, { gpuId }) => {
      events.push([input, gpuId]);
      if (input === 'extraction') free = 0;
    }
  }]));
  const execute = createMediaCapacityExecutionRuntime({ operations,
    getGPUInfo: async () => ({ gpuDevice: [{ deviceString: 'A' }, { deviceString: 'B' }] }),
    queryNvidia: async () => { events.push('observe'); return `GPU-A, A, 8, ${free}\nGPU-B, B, 8, 8`; },
    observationPorts: {
      inspectFileSystem: async () => ({ bavail: 100n, bsize: 10n }),
      inspectFile: async () => ({ dev: 1n }), readFreeMemory: () => 100, readTotalMemory: () => 200
    }
  });
  await execute({ phase: 'acquisition' });
  await execute({ phase: 'extraction' });
  await assert.rejects(execute({ phase: 'generation' }), error => {
    assert.equal(error.code, 'MEDIA_CAPACITY_UNAVAILABLE');
    assert.equal(error.assessment.gpu_state, 'contended');
    return true;
  });
  free = 4;
  await execute({ phase: 'generation' });
  assert.deepEqual(events, ['observe', ['acquisition', 'GPU-A'], 'observe', ['extraction', 'GPU-A'],
    'observe', 'observe', ['generation', 'GPU-A']]);
});
