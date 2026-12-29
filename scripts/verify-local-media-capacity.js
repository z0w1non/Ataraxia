import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { realpath } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createMediaCapacityApplication } from '../src/application/media-capacity-application.js';
import { createMediaCapacityExecutionApplication } from '../src/application/media-capacity-execution-application.js';
import { createNodeMediaCapacityAdapter } from '../src/platform/node-media-capacity-adapter.js';
import { createApprovedNvidiaCapacityQuery, parseNvidiaCapacityQuery } from '../src/platform/electron-media-gpu-inventory.js';

// 明示実行時だけ Windows の NVIDIA 読取り照会を行う。メディアファイルは作成しない。
if (process.platform !== 'win32' || process.argv.slice(2).join(' ') !== '--nvidia-query' || !process.env.SystemRoot) {
  throw new Error('Windows で --nvidia-query を明示してください。');
}
const directory = path.join(process.env.SystemRoot, 'System32');
const executable = await realpath(path.join(directory, 'nvidia-smi.exe'));
if (path.dirname(executable).toLowerCase() !== (await realpath(directory)).toLowerCase()) {
  throw new Error('GPU 照会の実行先が不正です。');
}
const runFile = promisify(execFile);
const query = createApprovedNvidiaCapacityQuery({ executable, workingDirectory: directory,
  runApproved: async (command, workingDirectory, { signal }) => {
    if (command.executable !== executable || workingDirectory !== directory) throw new Error('照会先が不正です。');
    const { stdout } = await runFile(executable, command.arguments, { cwd: directory, signal,
      timeout: 5000, maxBuffer: 65536, windowsHide: true });
    return { exit_code: 0, stdout };
  } });
let observations = 0;
const observe = createNodeMediaCapacityAdapter({ readGpuInventory: async (options) => {
  const devices = parseNvidiaCapacityQuery(await query([
    '--query-gpu=uuid,name,memory.total,memory.free', '--format=csv,noheader,nounits'
  ], options));
  observations++;
  return { status: 'complete', devices };
} });
const checkCapacity = createMediaCapacityApplication({ observe });
const phases = ['acquisition', 'extraction', 'generation'];
const operations = Object.fromEntries(phases.map(phase => [phase, {
  prepare: async input => ({ input, paths: { destination: process.cwd(), temporary: os.tmpdir() },
    requirements: { ram_bytes: 1048576, vram_bytes: 1048576, storage_bytes: 1048576, temporary_bytes: 1048576 } }),
  execute: async (_input, { gpuId }) => ({ phase, gpuSelected: Boolean(gpuId) })
}]));
const execute = createMediaCapacityExecutionApplication({ checkCapacity, operations });
const results = [];
for (const phase of phases) results.push(await execute({ phase }));
if (observations !== phases.length || results.some(result => !result.gpuSelected)) throw new Error('再測定を確認できません。');
console.log(JSON.stringify({ observations, results, mediaGenerated: false }));
