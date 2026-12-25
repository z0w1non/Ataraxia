import { stat, statfs } from 'node:fs/promises';
import { freemem, totalmem } from 'node:os';
import { dirname, isAbsolute } from 'node:path';

const safeBytes = (value) => Number.isSafeInteger(value) && value >= 0 ? value : null;
const bigBytes = (value) => typeof value === 'bigint' && value >= 0n && value <= BigInt(Number.MAX_SAFE_INTEGER)
  ? Number(value) : null;

// A destination may not exist yet. Observe the nearest existing parent volume.
async function inspectVolume(location, inspectFileSystem, inspectFile, signal) {
  let current = location;
  while (true) {
    signal?.throwIfAborted();
    try {
      const [space, entry] = await Promise.all([
        inspectFileSystem(current, { bigint: true }), inspectFile(current, { bigint: true })
      ]);
      const free = typeof space.bavail === 'bigint' && typeof space.bsize === 'bigint'
        && space.bavail >= 0n && space.bsize > 0n ? bigBytes(space.bavail * space.bsize) : null;
      const volume = typeof entry.dev === 'bigint' && entry.dev > 0n ? String(entry.dev) : null;
      return { free_bytes: free, volume_id: volume };
    } catch (error) {
      const parent = dirname(current);
      if (['ENOENT', 'ENOTDIR'].includes(error?.code) && parent !== current) { current = parent; continue; }
      signal?.throwIfAborted();
      return { free_bytes: null, volume_id: null };
    }
  }
}

// GPU inspection is a read-only port. Missing telemetry stays unknown.
export function createNodeMediaCapacityAdapter({ readGpuInventory, inspectFileSystem = statfs,
  inspectFile = stat, readFreeMemory = freemem, readTotalMemory = totalmem } = {}) {
  if (![readGpuInventory, inspectFileSystem, inspectFile, readFreeMemory, readTotalMemory]
    .every((port) => typeof port === 'function')) throw new TypeError('Media capacity observation ports are required.');
  return async function observe({ destination, temporary }, { signal } = {}) {
    if (![destination, temporary].every((location) => typeof location === 'string' && isAbsolute(location))) {
      throw new TypeError('Absolute destination and temporary paths are required.');
    }
    signal?.throwIfAborted();
    let gpu;
    try { gpu = await readGpuInventory({ signal }); }
    catch { signal?.throwIfAborted(); gpu = { status: 'unknown', devices: [] }; }
    signal?.throwIfAborted();
    const [target, temp] = await Promise.all([
      inspectVolume(destination, inspectFileSystem, inspectFile, signal),
      inspectVolume(temporary, inspectFileSystem, inspectFile, signal)
    ]);
    signal?.throwIfAborted();
    const validGpu = gpu && ['complete', 'unknown'].includes(gpu.status) && Array.isArray(gpu.devices);
    return {
      gpu_inventory: validGpu ? gpu.status : 'unknown',
      gpus: validGpu ? gpu.devices : [],
      ram: { free_bytes: safeBytes(readFreeMemory()), total_bytes: safeBytes(readTotalMemory()) },
      storage: [{ kind: 'destination', ...target }, { kind: 'temporary', ...temp }]
    };
  };
}
