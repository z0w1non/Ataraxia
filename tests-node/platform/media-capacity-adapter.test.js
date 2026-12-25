import test from 'node:test';
import assert from 'node:assert/strict';
import { resolve, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { createNodeMediaCapacityAdapter } from '../../src/platform/node-media-capacity-adapter.js';
import { createApprovedNvidiaCapacityQuery, createElectronMediaGpuInventory, parseNvidiaCapacityQuery,
  nvidiaCapacityQueryArguments, classifyGpuVendor, isSoftwareGpu } from '../../src/platform/electron-media-gpu-inventory.js';

test('software renderers do not count as hardware GPUs for media capacity', async () => {
  const warp = { vendorId: 0x1414, deviceId: 0x008c, deviceString: 'Microsoft Basic Render Driver' };
  const swift = { deviceString: 'Google SwiftShader Device (LLVM 15)' };
  const hardware = { vendorId: 0x1414, deviceId: 0x1234, deviceString: 'Microsoft display adapter' };
  assert.equal(isSoftwareGpu(warp), true);
  assert.equal(isSoftwareGpu(swift), true);
  assert.equal(isSoftwareGpu(hardware), false);
  assert.equal(isSoftwareGpu({ deviceString: 'SwiftShader-compatible hardware' }), false);
  const read = (gpuDevice, queryNvidia) => createElectronMediaGpuInventory({
    getGPUInfo: async () => ({ gpuDevice }), queryNvidia
  })();
  assert.deepEqual(await read([warp, swift]), { status: 'complete', devices: [] });
  assert.equal((await read([warp, hardware])).devices.length, 1);
  assert.equal((await read([warp], async () => { throw new Error('unavailable'); })).status, 'unknown');
  const measured = await read([warp], async () => 'GPU-123, NVIDIA A, 8, 4');
  assert.equal(measured.status, 'complete');
  assert.equal(measured.devices[0].id, 'GPU-123');
});

test('GPU vendors use reported PCI IDs and leave unknown hardware unclassified', async () => {
  assert.equal(classifyGpuVendor({ vendorId: 0x10de, vendorString: 'Intel' }), 'nvidia');
  assert.equal(classifyGpuVendor({ vendorId: 0x1002 }), 'amd');
  assert.equal(classifyGpuVendor({ vendorId: 0x8086 }), 'intel');
  assert.equal(classifyGpuVendor({ vendorString: 'Apple Inc.' }), 'apple');
  assert.equal(classifyGpuVendor({ vendorId: 0x1234, vendorString: 'Intel' }), 'unknown');
  assert.equal(classifyGpuVendor({ deviceString: 'NVIDIA' }), 'unknown');
  assert.equal(parseNvidiaCapacityQuery('GPU-123, A, 1, 1')[0].vendor, 'nvidia');
  const read = createElectronMediaGpuInventory({ getGPUInfo: async () => ({
    gpuDevice: [{ deviceString: 'Radeon', vendorId: 0x1002 }] }) });
  assert.equal((await read()).devices[0].vendor, 'amd');
});

test('GPU query preserves per-device memory and rejects malformed results', async () => {
  const output = 'GPU-123, "NVIDIA, A", 8192, 4096\nGPU-456, B, 1024, [N/A]';
  const parsed = parseNvidiaCapacityQuery(output);
  assert.equal(parsed[0].name, 'NVIDIA, A');
  assert.equal(parsed[0].free_bytes, 4096 * 1024 ** 2);
  assert.equal(parsed[1].free_bytes, null);
  assert.throws(() => parseNvidiaCapacityQuery('GPU-123, A, 1, 2'), TypeError);
  assert.throws(() => parseNvidiaCapacityQuery('GPU-123, A, 1, 1\nGPU-123, B, 1, 1'), TypeError);
  const read = createElectronMediaGpuInventory({
    getGPUInfo: async () => ({ gpuDevice: [{ deviceString: 'NVIDIA, A' }, { deviceString: 'Other' }] }),
    queryNvidia: async (args) => { assert.deepEqual(args, nvidiaCapacityQueryArguments); return output; }
  });
  const inventory = await read();
  assert.equal(inventory.status, 'complete');
  assert.equal(inventory.devices.find((device) => device.name === 'Other').free_bytes, null);
  const unavailable = createElectronMediaGpuInventory({ getGPUInfo: async () => ({ gpuDevice: [] }) });
  assert.equal((await unavailable()).status, 'unknown');
});

test('GPU query only uses fixed arguments through the approved runner', async () => {
  let calls = 0;
  const query = createApprovedNvidiaCapacityQuery({
    executable: resolve('nvidia-smi'), workingDirectory: resolve('.'),
    runApproved: async (command) => {
      calls++;
      assert.deepEqual(command.arguments, nvidiaCapacityQueryArguments);
      return { exit_code: 0, timed_out: false, stdout: 'GPU-123, A, 1, 1' };
    }
  });
  await assert.rejects(query(['--other']), TypeError);
  assert.equal(calls, 0);
  assert.equal(await query([...nvidiaCapacityQueryArguments]), 'GPU-123, A, 1, 1');
  assert.equal(calls, 1);
});

test('observes parent volume for missing paths and preserves unknown on access failure', async () => {
  const destination = resolve('missing-directory', 'models'), temporary = resolve('temp');
  const visited = [];
  const observe = createNodeMediaCapacityAdapter({
    readGpuInventory: async () => ({ status: 'unknown', devices: [] }),
    readFreeMemory: () => 100, readTotalMemory: () => 200,
    inspectFileSystem: async (location) => {
      visited.push(location);
      if (location === destination) throw Object.assign(new Error(), { code: 'ENOENT' });
      if (location === temporary) throw Object.assign(new Error(), { code: 'EACCES' });
      return { bavail: 5n, bsize: 10n };
    },
    inspectFile: async () => ({ dev: 7n })
  });
  const result = await observe({ destination, temporary });
  assert.ok(visited.includes(dirname(destination)));
  assert.deepEqual(result.storage[0], { kind: 'destination', free_bytes: 50, volume_id: '7' });
  assert.equal(result.storage[1].free_bytes, null);
  assert.equal(result.gpu_inventory, 'unknown');
  await assert.rejects(observe({ destination: 'relative', temporary }), TypeError);
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(observe({ destination, temporary }, { signal: controller.signal }), { name: 'AbortError' });
});

test('reads the host memory and existing volumes without modifying them', async () => {
  const observe = createNodeMediaCapacityAdapter({
    readGpuInventory: async () => ({ status: 'unknown', devices: [] })
  });
  const result = await observe({ destination: resolve('.'), temporary: resolve(tmpdir()) });
  assert.equal(result.gpu_inventory, 'unknown');
  assert.ok(Number.isSafeInteger(result.ram.free_bytes) && result.ram.free_bytes >= 0);
  assert.ok(result.ram.total_bytes >= result.ram.free_bytes);
  for (const volume of result.storage) {
    assert.ok(Number.isSafeInteger(volume.free_bytes) && volume.free_bytes >= 0);
    assert.ok(volume.volume_id === null || typeof volume.volume_id === 'string');
  }
});
