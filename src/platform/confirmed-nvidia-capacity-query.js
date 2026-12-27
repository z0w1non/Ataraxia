import { execFile } from 'node:child_process';
import { lstat, realpath } from 'node:fs/promises';
import { promisify } from 'node:util';
import path from 'node:path';
import { nvidiaCapacityQueryArguments, parseNvidiaCapacityQuery } from './electron-media-gpu-inventory.js';

const run = promisify(execFile);

// 呼出し側が利用者に確認した後だけ実行する固定の読み取り照会。
export function createConfirmedNvidiaCapacityQuery({ systemRoot, programFiles, execute = run } = {}) {
  if (![systemRoot, programFiles].every(value => typeof value === 'string' && path.isAbsolute(value))
      || typeof execute !== 'function') throw new TypeError('Windows GPU query paths are required.');
  const candidates = [path.join(systemRoot, 'System32', 'nvidia-smi.exe'),
    path.join(programFiles, 'NVIDIA Corporation', 'NVSMI', 'nvidia-smi.exe')];
  return async function query(args, { signal } = {}) {
    if (!Array.isArray(args) || args.length !== nvidiaCapacityQueryArguments.length
        || args.some((arg, index) => arg !== nvidiaCapacityQueryArguments[index])) throw new TypeError('Invalid GPU query.');
    signal?.throwIfAborted();
    for (const executable of candidates) {
      let info;
      try { info = await lstat(executable); } catch (error) { if (error.code === 'ENOENT') continue; throw error; }
      if (!info.isFile() || info.isSymbolicLink() || path.relative(executable, await realpath(executable)) !== '') {
        throw new Error('Untrusted NVIDIA query executable.');
      }
      const result = await execute(executable, [...nvidiaCapacityQueryArguments], {
        windowsHide: true, shell: false, timeout: 5000, maxBuffer: 65536, signal
      });
      parseNvidiaCapacityQuery(result.stdout);
      return result.stdout;
    }
    throw new Error('NVIDIA query executable is unavailable.');
  };
}
