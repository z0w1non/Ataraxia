import { isAbsolute } from 'node:path';

const mib = 1024 * 1024;
const vendorsByPciId = new Map([[0x10de, 'nvidia'], [0x1002, 'amd'], [0x8086, 'intel'],
  [0x106b, 'apple'], [0x5143, 'qualcomm']]);

// GPU names alone do not establish a vendor. Prefer the reported PCI ID.
export function classifyGpuVendor(device) {
  const id = device?.vendorId;
  if (Number.isInteger(id) && vendorsByPciId.has(id)) return vendorsByPciId.get(id);
  if (Number.isInteger(id) && id !== 0) return 'unknown';
  const name = typeof device?.vendorString === 'string' ? device.vendorString.trim() : '';
  if (/^NVIDIA(?:\s|$)/iu.test(name)) return 'nvidia';
  if (/^(?:AMD|Advanced Micro Devices)(?:\s|$)/iu.test(name)) return 'amd';
  if (/^Intel(?:\s|$)/iu.test(name)) return 'intel';
  if (/^Apple(?:\s|$)/iu.test(name)) return 'apple';
  if (/^Qualcomm(?:\s|$)/iu.test(name)) return 'qualcomm';
  return 'unknown';
}

// Windows WARP and SwiftShader do not provide hardware VRAM for media work.
export function isSoftwareGpu(device) {
  return (device?.vendorId === 0x1414 && device?.deviceId === 0x008c)
    || (typeof device?.deviceString === 'string'
      && /^(?:Google )?SwiftShader(?: Device(?: \([^\r\n]*\))?)?$/iu.test(device.deviceString.trim()));
}
export const nvidiaCapacityQueryArguments = Object.freeze([
  '--query-gpu=uuid,name,memory.total,memory.free', '--format=csv,noheader,nounits'
]);

// runApproved must enforce the caller's current command policy and task approval.
export function createApprovedNvidiaCapacityQuery({ executable, workingDirectory, runApproved } = {}) {
  if (typeof executable !== 'string' || !isAbsolute(executable)
      || typeof workingDirectory !== 'string' || !isAbsolute(workingDirectory) || typeof runApproved !== 'function') {
    throw new TypeError('An absolute GPU query executable, directory and approved runner are required.');
  }
  return async (args, { signal } = {}) => {
    if (!Array.isArray(args) || args.length !== nvidiaCapacityQueryArguments.length
        || args.some((arg, index) => arg !== nvidiaCapacityQueryArguments[index])) {
      throw new TypeError('Unexpected GPU query arguments.');
    }
    signal?.throwIfAborted();
    const result = await runApproved({ executable, arguments: [...nvidiaCapacityQueryArguments], timeout_seconds: 5 },
      workingDirectory, { signal });
    signal?.throwIfAborted();
    if (result?.exit_code !== 0 || result.timed_out || typeof result.stdout !== 'string') {
      throw new Error('GPU query failed.');
    }
    return result.stdout;
  };
}

function csvFields(line) {
  const fields = [];
  let field = '', quoted = false;
  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (char === '"') {
      if (quoted && line[i + 1] === '"') { field += '"'; i++; }
      else quoted = !quoted;
    } else if (char === ',' && !quoted) { fields.push(field.trim()); field = ''; }
    else field += char;
  }
  if (quoted) throw new TypeError('Malformed GPU query output.');
  return [...fields, field.trim()];
}

export function parseNvidiaCapacityQuery(output) {
  if (typeof output !== 'string' || output.length > 65536) throw new TypeError('Invalid GPU query output.');
  const ids = new Set();
  const memory = (value) => {
    if (value === '[N/A]' || value === 'N/A') return null;
    if (!/^\d+$/u.test(value)) throw new TypeError('Invalid GPU memory observation.');
    const bytes = Number(value) * mib;
    if (!Number.isSafeInteger(bytes)) throw new TypeError('Invalid GPU memory observation.');
    return bytes;
  };
  return output.trim().split(/\r?\n/u).filter(Boolean).map((line) => {
    const [id, name, total, free, ...extra] = csvFields(line);
    if (extra.length || !/^GPU-[A-Za-z0-9-]+$/u.test(id) || !name || ids.has(id)) {
      throw new TypeError('Invalid GPU query device.');
    }
    ids.add(id);
    const totalBytes = memory(total ?? ''), freeBytes = memory(free ?? '');
    if (totalBytes !== null && freeBytes !== null && freeBytes > totalBytes) throw new TypeError('Invalid GPU memory range.');
    return { id, name, vendor: 'nvidia', total_bytes: totalBytes, free_bytes: freeBytes };
  });
}

// The optional NVIDIA query port must be authorized by its caller. No process is started here.
export function createElectronMediaGpuInventory({ getGPUInfo, queryNvidia, gpuInfoTimeoutMs = 3000 } = {}) {
  if (typeof getGPUInfo !== 'function' || (queryNvidia !== undefined && typeof queryNvidia !== 'function')) {
    throw new TypeError('GPU inventory ports are required.');
  }
  if (!Number.isSafeInteger(gpuInfoTimeoutMs) || gpuInfoTimeoutMs < 1) throw new TypeError('Invalid GPU information timeout.');
  return async function readGpuInventory({ signal } = {}) {
    signal?.throwIfAborted();
    let info, measured, queryFailed = false;
    // Electron の詳細照会が停止しても、独立した NVIDIA の実測を待たせない。
    let timer;
    const electronInfo = Promise.race([Promise.resolve().then(() => getGPUInfo('complete')).catch(() => undefined),
      new Promise(resolve => { timer = setTimeout(() => resolve(undefined), gpuInfoTimeoutMs); })]).finally(() => clearTimeout(timer));
    const nvidiaInfo = queryNvidia ? (async () => {
      try { measured = parseNvidiaCapacityQuery(await queryNvidia([...nvidiaCapacityQueryArguments], { signal })); }
      catch { signal?.throwIfAborted(); queryFailed = true; }
    })() : Promise.resolve();
    [info] = await Promise.all([electronInfo, nvidiaInfo]);
    signal?.throwIfAborted();
    if (!Array.isArray(info?.gpuDevice) || !info.gpuDevice.length) return { status: 'unknown', devices: measured ?? [] };
    const devices = [...(measured ?? [])], matched = new Set();
    for (const [index, entry] of info.gpuDevice.entries()) {
      if (!entry || typeof entry !== 'object') return { status: 'unknown', devices };
      const name = typeof entry.deviceString === 'string' ? entry.deviceString.trim() : '';
      if (!name) return { status: 'unknown', devices };
      if (isSoftwareGpu(entry)) continue;
      const match = devices.find((device) => !matched.has(device.id) && device.name.toLowerCase() === name.toLowerCase());
      if (match) { matched.add(match.id); continue; }
      const id = 'electron-' + index;
      devices.push({ id, name, vendor: classifyGpuVendor(entry), total_bytes: null, free_bytes: null });
      matched.add(id);
    }
    return { status: queryFailed && !devices.length ? 'unknown' : 'complete', devices };
  };
}
