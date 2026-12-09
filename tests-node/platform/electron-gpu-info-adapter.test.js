import test from 'node:test';
import assert from 'node:assert/strict';
import { createElectronGpuInfoAdapter } from '../../src/platform/electron-gpu-info-adapter.js';

test('reads portable GPU device names from Electron GPU info without OS-specific probes', async () => {
  let requested;
  const readNames = createElectronGpuInfoAdapter({ getGPUInfo: async (kind) => {
    requested = kind;
    return { gpuDevice: [
      { deviceString: 'NVIDIA GeForce RTX 4090', vendorString: 'NVIDIA Corporation' },
      { deviceString: 'AMD Radeon Graphics', vendorString: 'AMD' },
      { deviceString: 'NVIDIA GeForce RTX 4090', vendorString: 'NVIDIA Corporation' },
    ] };
  } });
  assert.deepEqual(await readNames(), ['NVIDIA GeForce RTX 4090', 'NVIDIA Corporation', 'AMD Radeon Graphics', 'AMD']);
  assert.equal(requested, 'complete');
});

test('rejects malformed GPU information and propagates an unavailable Electron probe for domain fallback', async () => {
  const malformed = createElectronGpuInfoAdapter({ getGPUInfo: async () => ({ gpuDevice: [{ deviceString: 4 }] }) });
  await assert.rejects(malformed());
  const unavailable = createElectronGpuInfoAdapter({ getGPUInfo: async () => { throw new Error('GPU disabled'); } });
  await assert.rejects(unavailable());
});
