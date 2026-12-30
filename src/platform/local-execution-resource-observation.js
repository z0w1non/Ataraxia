import { access } from 'node:fs/promises';
import { availableParallelism, freemem } from 'node:os';
import path from 'node:path';
import { classifyGpuVendor, isSoftwareGpu } from './electron-media-gpu-inventory.js';

export function createWindowsCudaLoaderObservation({ platform = process.platform, systemRoot = process.env.SystemRoot,
  checkAccess = access } = {}) {
  return async () => {
    if (platform !== 'win32' || typeof systemRoot !== 'string' || !path.isAbsolute(systemRoot)) return false;
    try { await checkAccess(path.join(systemRoot, 'System32', 'nvcuda.dll')); return true; }
    catch { return false; }
  };
}

export function createLocalExecutionObservation({ getGPUInfo, platform = process.platform,
  systemRoot = process.env.SystemRoot, checkAccess = access,
  readThreads = availableParallelism, readMemory = freemem } = {}) {
  return async function observe() {
    let hardwareGpu = false, vulkanLoader = false;
    try {
      const info = await getGPUInfo('complete');
      hardwareGpu = Array.isArray(info?.gpuDevice) && info.gpuDevice.some(device =>
        !isSoftwareGpu(device) && classifyGpuVendor(device) !== 'unknown');
    } catch { /* GPU情報は不明のまま扱う。 */ }
    if (platform === 'win32' && typeof systemRoot === 'string' && path.isAbsolute(systemRoot)) {
      try { await checkAccess(path.join(systemRoot, 'System32', 'vulkan-1.dll')); vulkanLoader = true; }
      catch { /* ローダーの存在を確認できない。 */ }
    }
    let availableThreads, freeRam;
    try { availableThreads = readThreads(); } catch { /* 不明 */ }
    try { freeRam = readMemory(); } catch { /* 不明 */ }
    return { hardwareGpu, vulkanLoader, availableThreads, freeRam };
  };
}
