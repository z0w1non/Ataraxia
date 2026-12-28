import { randomUUID } from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { lstat, mkdir, readFile, readdir, realpath, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { createManagedAssetRuntime } from '../src/composition/managed-asset-runtime.js';
import { createComfyUiRuntime, createManagedComfyDeviceService } from '../src/composition/comfyui-runtime.js';
import { createMediaGpuLeases } from '../src/application/media-gpu-leases.js';
import { createMediaCapacityApplication } from '../src/application/media-capacity-application.js';
import { createNodeMediaCapacityAdapter } from '../src/platform/node-media-capacity-adapter.js';
import { nvidiaCapacityQueryArguments, parseNvidiaCapacityQuery } from '../src/platform/electron-media-gpu-inventory.js';
import { resolveMediaBackendAsset } from '../src/domain/media-backend-assets.js';

// 明示許可後にローカルの所有バックエンドを一度起動し、接続と解放を確認する。
if (process.platform !== 'win32' || process.argv[2] !== '--approved-managed-gpu-smoke') throw new Error('Explicit approval required.');
const root = path.resolve('runtime'), id = randomUUID(), directory = path.join(root, 'gpu-service-smoke-' + id);
if (path.relative(root, await realpath(root)) !== '') throw new Error('Linked runtime root.');
await mkdir(directory);
await writeFile(path.join(directory, '.owner'), id, { flag: 'wx' });
const signal = AbortSignal.timeout(240000), run = promisify(execFile);
const observe = createNodeMediaCapacityAdapter({ readGpuInventory: async ({ signal }) => {
  const { stdout } = await run('nvidia-smi', [...nvidiaCapacityQueryArguments], { windowsHide: true, timeout: 5000, signal });
  return { status: 'complete', devices: parseNvidiaCapacityQuery(stdout) };
} });
const checkCapacity = createMediaCapacityApplication({ observe });
const installer = createManagedAssetRuntime({ root: path.resolve('runtime/managed-media-evaluation-assets'),
  resolveAsset: resolveMediaBackendAsset, authorize: async () => false, checkCapacity });
const pool = createMediaGpuLeases({ checkCapacity });
let manager, reservation, lease, stopped = false;
try {
  if (!await installer.inspect('comfyui-nvidia', { signal })) throw new Error('Verified backend required.');
  reservation = await pool.acquire({ paths: { destination: directory, temporary: directory },
    requirements: { ram_bytes: 1024 ** 3, vram_bytes: 1024 ** 3, storage_bytes: 0, temporary_bytes: 0 } }, { signal });
  manager = createManagedComfyDeviceService({ selectGpu: async () => reservation.gpuId,
    createRuntime: gpuId => createComfyUiRuntime({ installer, workspace: path.join(directory, 'workspace'),
      authorize: async () => true, processPorts: { gpuId } }) });
  lease = await manager.acquire(reservation.gpuId, { signal });
  if (!await lease.verifyConnection(lease.connection)) throw new Error('Owned connection not verified.');
  await lease.release(); lease = null;
  await reservation.release(); reservation = null;
  if (manager.status().state !== 'stopped') throw new Error('Backend did not stop.');
  await manager.close(); stopped = true;
  console.log(JSON.stringify({ result: 'pass', ownedConnection: true, released: true, inference: false }));
} finally {
  if (!stopped) {
    try { if (lease) await lease.release(); if (reservation) await reservation.release(); if (manager) await manager.close(); stopped = true; }
    catch { console.error('Owned workspace retained:', directory); }
  }
  if (stopped) {
    const marker = path.join(directory, '.owner');
    if (path.dirname(directory) !== root || path.basename(directory) !== 'gpu-service-smoke-' + id
        || path.relative(directory, await realpath(directory)) !== '' || (await lstat(directory)).isSymbolicLink()
        || !(await lstat(marker)).isFile() || await readFile(marker, 'utf8') !== id) throw new Error('Unsafe cleanup.');
    async function inspect(folder) {
      for (const entry of await readdir(folder, { withFileTypes: true })) {
        const file = path.join(folder, entry.name), info = await lstat(file);
        if (info.isSymbolicLink() || path.relative(file, await realpath(file)) !== '') throw new Error('Linked workspace.');
        if (info.isDirectory()) await inspect(file);
        else if (!info.isFile()) throw new Error('Unexpected workspace entry.');
      }
    }
    await inspect(directory); await rm(directory, { recursive: true });
  }
}
