import { availableParallelism, freemem } from 'node:os';
import { createMediaDevicePool } from '../application/media-device-pool.js';
import { executeFfmpegFile } from '../platform/ffmpeg-media-processing.js';

// FFmpeg と FFprobe の呼出しを共有 CPU 枠で制限する。
export function createCpuMediaProcessRunner({ run = executeFfmpegFile, observe = () => ({
  freeRam: freemem(), cpuSlots: Math.max(1, Math.min(2, availableParallelism() - 1)), gpus: []
}) } = {}) {
  const executeReserved = createMediaDevicePool({ observe, waitForLocalRelease: true,
    run: (_reservation, { file, args, options }) => run(file, args, options) });
  return (file, args, options = {}) => executeReserved({ device: 'cpu', ram: 256 * 1024 ** 2, vram: 0 },
    { file, args, options }, { signal: options.signal });
}
