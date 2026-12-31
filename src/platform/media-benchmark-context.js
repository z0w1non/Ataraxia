import { createHash } from 'node:crypto';
import os from 'node:os';
import { mediaImageBenchmarkSettings } from '../application/media-model-benchmark.js';

const fingerprint = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');

export function createMediaBenchmarkContext({ getGPUInfo, backend, getEvaluator }) {
  return async function context() {
    const info = await getGPUInfo('complete');
    const devices = (info?.gpuDevice ?? []).filter(device => Number.isInteger(device.vendorId) && Number.isInteger(device.deviceId))
      .map(device => [device.vendorId, device.deviceId, device.driverVersion ?? 'unknown']).sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));
    if (!devices.length) return null;
    const evaluator = await getEvaluator();
    return { benchmark_id: 'image-teapot-v1', capability: 'image',
      environment_sha256: fingerprint([os.platform(), os.release(), os.arch(), os.cpus()[0]?.model, os.totalmem(), devices, backend]),
      settings_sha256: fingerprint([mediaImageBenchmarkSettings, evaluator?.identity ?? null]),
      evaluator_id: evaluator ? 'local-vision-v1' : null };
  };
}
