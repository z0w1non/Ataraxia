import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';
import { createReadStream, constants } from 'node:fs';
import { copyFile, lstat, mkdir, open, realpath, appendFile, readFile, unlink, writeFile } from 'node:fs/promises';
import { createHash, randomUUID } from 'node:crypto';
import path from 'node:path';
import { createManagedAssetRuntime } from '../src/composition/managed-asset-runtime.js';
import { createComfyUiRuntime } from '../src/composition/comfyui-runtime.js';
import { createComfyImageRuntime } from '../src/composition/comfy-image-runtime.js';
import { resolveMediaBackendAsset, resolveMediaModelAsset } from '../src/domain/media-backend-assets.js';
import { createMediaCapacityApplication } from '../src/application/media-capacity-application.js';
import { createNodeMediaCapacityAdapter } from '../src/platform/node-media-capacity-adapter.js';
import { nvidiaCapacityQueryArguments, parseNvidiaCapacityQuery } from '../src/platform/electron-media-gpu-inventory.js';
import { createComfyUiWorkspace } from '../src/platform/comfyui-workspace.js';

// 承認された画像推論だけを一度実行し、要求前に回数を台帳へ記録する。
const mode = process.argv.slice(2).join(' ');
if (process.platform !== 'win32' || process.arch !== 'x64'
    || !['--run-approved-sdxl', '--continue-approved-sdxl'].includes(mode)) throw new Error('明示実行が必要です。');
const ledger = path.resolve('runtime/approved-sdxl-evaluation.jsonl');
if (mode === '--run-approved-sdxl') {
  const file = await open(ledger, 'wx');
  const started = Date.now(), deadline = started + 1800000;
  try { await file.writeFile(JSON.stringify({ phase: 'start', started, deadline, limit: 3 }) + '\n'); }
  finally { await file.close(); }
}
const lockPath = ledger + '.lock';
const lock = await open(lockPath, 'wx');
await lock.writeFile(JSON.stringify({ owner: 'ataraxia-sdxl-evaluation-v1', pid: process.pid }));
await lock.close();
const entries = (await readFile(ledger, 'utf8')).trim().split('\n').map(line => JSON.parse(line));
const { started, deadline, limit } = entries[0] ?? {};
if (entries[0]?.phase !== 'start' || limit !== 3 || !Number.isSafeInteger(deadline)
    || deadline - started !== 1800000 || Date.now() >= deadline || entries.some(entry => entry.phase === 'complete')) {
  await unlink(lockPath);
  throw new Error('評価台帳を再開できません。');
}
const controller = new AbortController();
const timer = setTimeout(() => controller.abort(new Error('評価時間の上限に達しました。')), deadline - Date.now());
const signal = controller.signal;
const record = async value => { const line = JSON.stringify(value); await appendFile(ledger, line + '\n'); console.log(line); };
const run = promisify(execFile);
const observe = createNodeMediaCapacityAdapter({ readGpuInventory: async ({ signal: querySignal }) => {
  const { stdout } = await run('nvidia-smi', [...nvidiaCapacityQueryArguments], { windowsHide: true, timeout: 5000, signal: querySignal });
  return { status: 'complete', devices: parseNvidiaCapacityQuery(stdout) };
} });
const checkCapacity = createMediaCapacityApplication({ observe });
const install = createManagedAssetRuntime({ root: path.resolve('runtime/managed-media-evaluation-assets'),
  resolveAsset: id => id === 'sdxl-base-1' ? resolveMediaModelAsset(id) : resolveMediaBackendAsset(id),
  authorize: async () => false, checkCapacity });
const workspace = path.resolve('runtime/managed-sdxl-evaluation-workspace');
const prepare = createComfyUiWorkspace(workspace);
const checkpoint = 'sd_xl_base_1.0.safetensors';
async function digest(location) {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(location, { signal })) hash.update(chunk);
  return hash.digest('hex');
}
async function ownedDirectory(directory) {
  await mkdir(directory, { recursive: true });
  const info = await lstat(directory);
  if (!info.isDirectory() || info.isSymbolicLink() || path.relative(directory, await realpath(directory)) !== '') {
    throw new Error('Untrusted evaluation directory.');
  }
}
let runtime, calls = entries.filter(entry => entry.phase === 'request').length;
try {
  await record({ phase: 'verify-assets' });
  const model = await install.inspect('sdxl-base-1', { signal });
  const backend = await install.inspect('comfyui-nvidia', { signal });
  if (!model || !backend) throw new Error('Verified assets are required.');
  await record({ phase: 'assets-verified' });
  await prepare({ signal });
  const checkpoints = path.join(workspace, 'models', 'checkpoints');
  await ownedDirectory(checkpoints);
  const target = path.join(checkpoints, checkpoint);
  const expected = resolveMediaModelAsset('sdxl-base-1').sha256;
  try {
    await copyFile(path.join(model.directory, checkpoint), target, constants.COPYFILE_EXCL);
  } catch (error) { if (error.code !== 'EEXIST') throw error; }
  const info = await lstat(target);
  if (!info.isFile() || info.isSymbolicLink() || path.relative(target, await realpath(target)) !== ''
      || await digest(target) !== expected) throw new Error('Checkpoint verification failed.');
  await record({ phase: 'checkpoint-staged' });
  runtime = createComfyUiRuntime({ installer: { inspect: async () => backend }, workspace, authorize: async () => true,
    processPorts: { spawnImpl: (file, args, options) => {
      const child = spawn(file, args, { ...options, stdio: ['ignore', 'pipe', 'pipe'] });
      let tail = '';
      const collect = chunk => { tail = (tail + chunk.toString('utf8')).slice(-8192); };
      child.stdout?.on('data', collect); child.stderr?.on('data', collect);
      child.once('exit', code => {
        if (code !== 0) console.error(JSON.stringify({ phase: 'backend-exit', code,
          diagnostic: tail.split(/\r?\n/u).filter(line => /error|exception|traceback|failed|unrecognized/iu.test(line)).slice(-8) }));
      });
      return child;
    } } });
  const output = path.join(workspace, 'evaluation-results');
  await ownedDirectory(output);
  const generate = createComfyImageRuntime({
    resolveModel: async id => id === 'sdxl-base-1' ? { id, sha256: expected, checkpoint } : null,
    planCapacity: async () => ({ paths: { destination: output, temporary: workspace }, requirements: {
      generation: { ram_bytes: 4 * 1024 ** 3, vram_bytes: 4 * 1024 ** 3, storage_bytes: 64 * 1024 ** 2, temporary_bytes: 0 }
    } }),
    checkCapacity, backendConnection: { ensure: runtime.ensure, verifyConnection: runtime.verifyConnection },
    artifacts: { save: async ({ bytes, width, height, seed }) => {
      const name = randomUUID() + '.png';
      await writeFile(path.join(output, name), bytes, { flag: 'wx', signal });
      return { name, bytes: bytes.length, width, height, seed };
    } }
  });
  const prompts = ['A watercolor landscape of a quiet alpine lake, mountains and pine trees, morning light',
    'A small ceramic teapot on a wooden table, soft studio lighting, detailed still life',
    'A simple geometric sculpture in a bright gallery, architectural photography'];
  for (const prompt of prompts.slice(calls)) {
    signal.throwIfAborted();
    if (calls >= 3 || Date.now() >= deadline) throw new Error('Image budget exhausted.');
    calls++;
    await record({ phase: 'request', number: calls });
    const result = await generate({ modelId: 'sdxl-base-1', prompt, negative: '', width: 768, height: 768,
      steps: 20, cfg: 6, seed: 123 + calls }, { signal });
    await record({ phase: 'image', number: calls, result });
  }
  await record({ phase: 'complete', calls });
} catch (error) {
  await record({ phase: 'failure', code: typeof error?.code === 'string' ? error.code : 'EVALUATION_FAILED',
    type: error?.name ?? 'Error' });
  throw error;
} finally {
  try { if (runtime) await runtime.lifecycle.stop('comfyui-nvidia'); }
  finally { clearTimeout(timer); await unlink(lockPath); }
}
