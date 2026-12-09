export function createElectronGpuInfoAdapter({ getGPUInfo } = {}) {
  if (typeof getGPUInfo !== 'function') throw new TypeError('Electron GPU information adapter requires getGPUInfo.');
  return async function readVideoControllerNames() {
    const info = await getGPUInfo('complete');
    if (!info || typeof info !== 'object' || Array.isArray(info) || !Array.isArray(info.gpuDevice)) {
      throw new TypeError('Electron returned malformed GPU information.');
    }
    const names = [];
    for (const device of info.gpuDevice) {
      if (!device || typeof device !== 'object' || Array.isArray(device)) throw new TypeError('Electron GPU device record is invalid.');
      for (const field of ['deviceString', 'vendorString']) {
        const value = device[field];
        if (value !== undefined && typeof value !== 'string') throw new TypeError('Electron GPU device name is invalid.');
        if (typeof value === 'string' && value.trim() && !names.includes(value.trim())) names.push(value.trim());
      }
    }
    return names;
  };
}
