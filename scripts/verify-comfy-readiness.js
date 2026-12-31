import path from 'node:path';
import { spawn } from 'node:child_process';
import { promisify } from 'node:util';
import { execFile } from 'node:child_process';
import { createManagedAssetRuntime } from '../src/composition/managed-asset-runtime.js';
import { createComfyUiProcessPort } from '../src/platform/comfyui-process-port.js';
import { createComfyUiWorkspace } from '../src/platform/comfyui-workspace.js';
import { createKoboldCppPortOwnershipInspector } from '../src/platform/koboldcpp-port-ownership.js';
import { createTestUserDataEnvironment } from '../tests-node/test-infrastructure/test-user-data-environment.js';

// 既存の管理資産を読み取り、所有プロセスの起動準備だけを検証する。
if (process.platform !== 'win32' || process.argv[2] !== '--run-local' || process.argv.length !== 3 || !process.env.APPDATA) {
  throw new Error('Windows で --run-local を指定してください。');
}
const isolated = createTestUserDataEnvironment(process.cwd());
const root = path.join(process.env.APPDATA, 'Ataraxia', 'media-backend-assets');
const assets = createManagedAssetRuntime({ root, authorize: async () => false, checkCapacity: async () => {} });
const started = performance.now(), observations = new Set(), ownership = new Map();
const inspectPort = createKoboldCppPortOwnershipInspector();
const signal = AbortSignal.timeout(360000);
let handle, port;
try {
  const { stdout } = await promisify(execFile)('nvidia-smi', ['--query-gpu=uuid,memory.free', '--format=csv,noheader,nounits'],
    { windowsHide: true, timeout: 5000, signal });
  const match = /^(GPU-[A-Za-z0-9-]+),\s*(\d+)/mu.exec(stdout);
  if (!match || Number(match[2]) < 4096) throw new Error('GPU capacity unavailable.');
  port = createComfyUiProcessPort({
    gpuId: match[1], inspectInstallation: options => assets.inspect('comfyui-nvidia', options),
    prepareWorkspace: createComfyUiWorkspace(path.join(isolated.root, 'comfy-workspace')),
    async inspectPort(options) {
      const result = await inspectPort(options);
      ownership.set(result, (ownership.get(result) ?? 0) + 1);
      return result;
    },
    spawnImpl(file, args, options) {
      const child = spawn(file, args, { ...options, stdio: ['ignore', 'pipe', 'pipe'] });
      for (const stream of [child.stdout, child.stderr]) {
        let tail = '';
        stream.on('data', chunk => {
          tail = (tail + chunk.toString()).slice(-8192);
          for (const [name, pattern] of Object.entries({
            server: /starting server|to see the GUI go to/iu, cudaMemory: /out of memory|cuda error/iu,
            traceback: /traceback/iu, importError: /importerror|modulenotfounderror/iu,
            runtimeError: /runtimeerror/iu, pythonError: /(?:fatal python error|access violation)/iu
          })) if (pattern.test(tail)) observations.add(name);
        });
      }
      return child;
    }
  });
  await port.inspect({ id: 'comfyui-nvidia' }, { signal });
  const reservation = await port.reserveEndpoint({}, { signal });
  try { handle = await port.launch({}, reservation, { signal }); }
  finally { await port.releaseEndpoint(reservation); }
  await port.waitReady(handle, { signal: AbortSignal.any([signal, AbortSignal.timeout(180000)]) });
  console.log(JSON.stringify({ result: 'ready', elapsed_ms: Math.round(performance.now() - started),
    observations: [...observations], ownership: Object.fromEntries(ownership) }));
} catch (error) {
  console.log(JSON.stringify({ result: 'failed', code: error.code ?? error.name,
    elapsed_ms: Math.round(performance.now() - started), observations: [...observations], ownership: Object.fromEntries(ownership) }));
  process.exitCode = 1;
} finally {
  if (handle) await port.stop(handle);
  isolated.cleanup();
}
