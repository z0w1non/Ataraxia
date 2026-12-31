import test from 'node:test';
import { inflateSync } from 'node:zlib';
import { createPoseControlPng, createPoseComparisonRequests, posePoints, poseLinks } from '../../scripts/pose-control-fixture.js';

test('姿勢の比較入力は制御の有無以外を一致させる', () => {
  const [controlled, baseline] = createPoseComparisonRequests('synthetic-image');
  const { control, ...settings } = controlled;
  assert.deepEqual(settings, baseline);
  assert.deepEqual(control, { id: 'controlnet-openpose-sdxl', imageId: 'synthetic-image', strength: 0.8, start: 0, end: 1 });
  assert.equal(Object.hasOwn(baseline, 'control'), false);
  assert.throws(() => createPoseComparisonRequests(''));
});
import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { createComfyImageHttpPort } from '../../src/platform/comfy-image-http-port.js';
import { openComfyProgressSocket } from '../../src/platform/comfy-progress-socket.js';
import { createElectronMediaGpuInventory } from '../../src/platform/electron-media-gpu-inventory.js';

test('Electron の GPU 詳細照会が停止しても NVIDIA の実測を返す', async () => {
  const read = createElectronMediaGpuInventory({ getGPUInfo: () => new Promise(() => {}), gpuInfoTimeoutMs: 5,
    queryNvidia: async () => 'GPU-test, NVIDIA Test, 12282, 8694' });
  const result = await read();
  assert.equal(result.devices[0].id, 'GPU-test');
  assert.equal(result.devices[0].free_bytes, 8694 * 1024 ** 2);
});

test('ComfyUI の専用接続は要求 ID ごとの実測進捗だけを受け取る', async () => {
  let socket;
  class FakeSocket extends EventTarget {
    constructor(url) { super(); socket = this; this.url = url; queueMicrotask(() => this.dispatchEvent(new Event('open'))); }
    close() { this.closed = true; }
    sendMessage(data) { this.dispatchEvent(new MessageEvent('message', { data: JSON.stringify(data) })); }
  }
  const progress = await openComfyProgressSocket(1234, { WebSocketImpl: FakeSocket });
  assert.match(socket.url, /^ws:\/\/127\.0\.0\.1:1234\/ws\?clientId=/u);
  socket.sendMessage({ type: 'progress', data: { prompt_id: 'other', value: 1, max: 2 } });
  socket.sendMessage({ type: 'progress', data: { prompt_id: 'mine', value: 21, max: 50 } });
  socket.sendMessage({ type: 'progress', data: { prompt_id: 'mine', value: 90, max: 0 } });
  assert.equal(progress.get('mine'), 42);
  assert.equal(progress.get('unknown'), undefined);
  progress.close();
  assert.equal(socket.closed, true);
  assert.equal(progress.get('mine'), undefined);
});

test('画像の待機は所有要求の進捗を通知し完了後に接続を閉じる', async () => {
  const id = '12345678-1234-4234-8234-123456789abc', connection = { port: 1234 };
  let polls = 0, closed = 0;
  const progress = [];
  const port = createComfyImageHttpPort({ ensure: async () => connection, verifyConnection: async value => value === connection,
    openProgress: async () => ({ clientId: 'client', get: key => key === id ? 42 : undefined, close: () => closed++ }),
    wait: async () => {}, fetchImpl: async (url, options) => {
      if (url.endsWith('/prompt')) { assert.equal(JSON.parse(options.body).client_id, 'client'); return Response.json({ prompt_id: id }); }
      return Response.json({ [id]: ++polls === 1 ? { status: { completed: false } } : {
        status: { completed: true }, outputs: { '7': { images: [{ filename: 'result.png' }] } } } });
    } });
  const graph = Object.fromEntries(Array.from({ length: 7 }, (_, index) => [String(index + 1), { class_type: 'KSampler' }]));
  const prompt = await port.submit(connection, graph, { trackProgress: true });
  assert.deepEqual(await port.wait(connection, prompt, { onProgress: value => progress.push(value) }), { filename: 'result.png' });
  assert.deepEqual(progress, [42]);
  assert.equal(closed, 1);
});
import { createComfyUiWorkspace } from '../../src/platform/comfyui-workspace.js';
import { createComfyCheckpointStaging } from '../../src/platform/comfyui-checkpoint-staging.js';
import { createConfirmedNvidiaCapacityQuery } from '../../src/platform/confirmed-nvidia-capacity-query.js';
import { nvidiaCapacityQueryArguments } from '../../src/platform/electron-media-gpu-inventory.js';
import { createComfyUiProcessPort } from '../../src/platform/comfyui-process-port.js';

test('口唇同期の静的照合入口は取得済み定義だけを明示実行で読む', async () => {
  const source = await readFile(new URL('../../scripts/verify-local-lip-sync-schema.js', import.meta.url), 'utf8');
  assert.match(source, /--inspect-installed-comfy/u);
  assert.match(source, /active-comfyui-nvidia\.json/u);
  assert.match(source, /\['-I', '-S', '-c', inspect\]/u);
  assert.match(source, /ast\.parse/u);
  assert.doesNotMatch(source, /\b(?:fetch|https?\.request)\s*\(/u);
});
import { createManagedAssetStorage } from '../../src/platform/managed-asset-storage.js';
import { createMediaModelFileStorage } from '../../src/platform/media-model-catalog-storage.js';

test('モデルの再検証は変更されたファイルの指紋を更新する', async () => {
  const isolated = createTestUserDataEnvironment(process.cwd());
  try {
    const ref = path.join(isolated.root, 'synthetic.safetensors');
    const files = createMediaModelFileStorage({ managedDirectory: path.join(isolated.root, 'managed') });
    await writeFile(ref, 'first');
    const first = await files.inspect(ref);
    assert.equal((await files.inspect(ref)).sha256, first.sha256);
    await writeFile(ref, 'other');
    const changed = await files.inspect(ref);
    assert.notEqual(changed.sha256, first.sha256);
  } finally { isolated.cleanup(); }
});
import { validateGeneratedPng } from '../../src/platform/validate-generated-png.js';
import { createTestUserDataEnvironment } from '../test-infrastructure/test-user-data-environment.js';
import { syntheticFace } from '../../scripts/synthetic-lip-sync-face.js';

test('所有 ComfyUI のモデル解放はワーカーの完了を確認する', async () => {
  const connection = { port: 1234 }, calls = [];
  let polls = 0;
  const port = createComfyImageHttpPort({ ensure: async () => connection, verifyConnection: async value => value === connection,
    wait: async () => {}, fetchImpl: async (url, options) => {
      calls.push(url);
      if (url.endsWith('/free')) {
        assert.deepEqual(JSON.parse(options.body), { unload_models: true, free_memory: true });
        return Response.json({});
      }
      return Response.json({ devices: [{ torch_vram_total: ++polls === 1 ? 1024 ** 3 : 0 }] });
    } });
  await assert.rejects(port.unload({ port: 1234 }));
  assert.deepEqual(calls, []);
  await port.unload(connection);
  assert.equal(polls, 2);
});

test('手動配置は信頼済みハッシュを照合して登録し、元ファイルを保持する', async () => {
  const isolated = createTestUserDataEnvironment(process.cwd());
  try {
    const root = path.join(isolated.root, 'assets');
    const source = path.join(root + '-manual', 'sample-model');
    const bytes = Buffer.from('GGUFsynthetic');
    const asset = { id: 'sample-model', version: 'v1', format: 'file', entry: 'model.gguf',
      bytes: bytes.length, expandedBytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex'),
      magic: '47475546', url: 'https://example.com/model', hosts: ['example.com'],
      platforms: [process.platform] };
    await mkdir(source, { recursive: true });
    await writeFile(path.join(source, asset.entry), bytes);
    const storage = createManagedAssetStorage({ root, fetchImpl: async () => { throw new Error('network forbidden'); } });
    assert.equal(await storage.inspect(asset), null);
    const result = await storage.reconcile(asset);
    assert.equal(result.version, 'v1');
    assert.deepEqual(await readFile(path.join(result.directory, asset.entry)), bytes);
    assert.deepEqual(await readFile(path.join(source, asset.entry)), bytes);
    assert.deepEqual(await storage.inspect(asset), result);
    // 表示用は容量と構成を確認し、完全検証は同じ容量の改変も検出する。
    const installedFile = path.join(result.directory, asset.entry);
    await writeFile(installedFile, Buffer.alloc(bytes.length, 0x41));
    assert.deepEqual(await storage.inspect(asset, { statusOnly: true }), result);
    await assert.rejects(storage.inspect(asset, { reportIntegrity: true }), { code: 'ASSET_INTEGRITY_FAILED' });
    await writeFile(installedFile, bytes.subarray(0, 4));
    await assert.rejects(storage.inspect(asset, { statusOnly: true, reportIntegrity: true }), { code: 'ASSET_INTEGRITY_FAILED' });
    await writeFile(installedFile, bytes);
    const bad = { ...asset, id: 'bad-model', sha256: 'a'.repeat(64) };
    const badSource = path.join(root + '-manual', bad.id);
    await mkdir(badSource, { recursive: true });
    await writeFile(path.join(badSource, 'payload'), bytes);
    await assert.rejects(storage.reconcile(bad), { code: 'ASSET_INTEGRITY_FAILED' });
    assert.equal(await storage.inspect(bad), null);
  } finally { isolated.cleanup(); }
});

test('手動配置アーカイブは検証後に展開し、管理用一覧を再構築する', async () => {
  const isolated = createTestUserDataEnvironment(process.cwd());
  try {
    const root = path.join(isolated.root, 'assets'), source = path.join(root + '-manual', 'sample-runtime');
    const bytes = Buffer.from('PK\x03\x04synthetic');
    const asset = { id: 'sample-runtime', version: 'v1', format: 'zip-inventory', bytes: bytes.length,
      expandedBytes: 1024, sha256: createHash('sha256').update(bytes).digest('hex'), magic: '504b0304',
      requiredFiles: ['run.exe'], url: 'https://example.com/runtime', hosts: ['example.com'], platforms: [process.platform] };
    await mkdir(source, { recursive: true });
    await writeFile(path.join(source, 'payload'), bytes);
    await mkdir(path.join(source, 'content'));
    await writeFile(path.join(source, 'content', 'run.exe'), 'synthetic executable');
    let extractions = 0;
    const storage = createManagedAssetStorage({ root, fetchImpl: async () => { throw new Error('network forbidden'); },
      extractZipInventory: async (_archive, destination) => {
        extractions++;
        await writeFile(path.join(destination, 'run.exe'), 'synthetic executable');
      } });
    await writeFile(path.join(source, 'content', 'run.exe'), 'tampered');
    await assert.rejects(storage.reconcile(asset), { code: 'ASSET_INTEGRITY_FAILED' });
    assert.equal(await storage.inspect(asset), null);
    await writeFile(path.join(source, 'content', 'run.exe'), 'synthetic executable');
    const result = await storage.reconcile(asset);
    assert.equal(extractions, 2);
    assert.deepEqual(await storage.inspect(asset), result);
    assert.deepEqual(await readFile(path.join(source, 'payload')), bytes);
    await writeFile(path.join(result.directory, 'run.exe'), 'changed');
    assert.equal(await storage.inspect(asset), null);
  } finally { isolated.cleanup(); }
});

test('口唇同期の合成顔は決定的なPNGを生成し不正寸法を拒否する', () => {
  const bytes = syntheticFace(384);
  assert.deepEqual(validateGeneratedPng(bytes), { format: 'png', width: 384, height: 384 });
  assert.deepEqual(bytes, syntheticFace(384));
  for (const size of [0, 63, 65, 769, NaN]) assert.throws(() => syntheticFace(size));
});

test('背景除去実測入口は固定資産と期限付きの所有領域を要求する', async () => {
  const source = await readFile('scripts/verify-approved-birefnet.js', 'utf8');
  for (const pattern of [/--evaluate-birefnet/u, /AbortSignal\.timeout\(600000\)/u,
    /authorize: async \(\) => false/u, /installer\.inspect\(id/u, /manager\.close\(\)/u, /isolated\.cleanup\(\)/u]) {
    assert.match(source, pattern);
  }
});

test('姿勢制御の合成骨格は片腕を頭上に置き、反対の腕を下げる', () => {
  assert.ok(posePoints[4][1] < posePoints[0][1]);
  assert.ok(posePoints[7][1] > posePoints[11][1]);
  assert.ok(poseLinks.every(([a, b]) => a !== b && posePoints[a] && posePoints[b]));
  const png = createPoseControlPng(256);
  const image = validateGeneratedPng(png);
  assert.equal(image.width, 256); assert.equal(image.height, 256);
  const length = png.readUInt32BE(33);
  const pixels = inflateSync(png.subarray(41, 41 + length));
  for (const index of [4, 7]) {
    const [x, y] = posePoints[index].map(value => Math.round(value * 256));
    const offset = y * (256 * 3 + 1) + 1 + x * 3;
    assert.ok(pixels.subarray(offset, offset + 3).some(value => value > 0));
  }
  assert.throws(() => createPoseControlPng(0), RangeError);
});

test('姿勢制御実測入口は固定資産と所有領域、期限を要求する', async () => {
  const source = await readFile('scripts/verify-approved-openpose.js', 'utf8');
  for (const pattern of [/--evaluate-openpose/u, /visual \? 840000 : 480000/u, /ATARAXIA_EVAL_DEADLINE_MS/u,
    /AbortSignal\.timeout\(Math\.min\(maxDuration, deadline - Date\.now\(\)\)\)/u, /controlnet-openpose-sdxl/u,
    /authorize: async \(\) => false/u, /action === 'use'/u, /manager\.close\(\)/u, /isolated\.cleanup\(\)/u]) assert.match(source, pattern);
  assert.ok(source.indexOf('await checkCapacity(') < source.indexOf('await installer.inspect(id'));
  assert.match(source, /capacity\.status !== 'available'/u);
});

test('口唇同期実測入口は固定資産と所有領域、期限を要求する', async () => {
  const source = await readFile('scripts/verify-approved-lip-sync.js', 'utf8');
  for (const pattern of [/--evaluate-lip-sync/u, /AbortSignal\.timeout\(570000\)/u,
    /authorize: async \(\) => false/u, /installer\.inspect\(id/u,
    /manager\.close\(\)/u, /isolated\.cleanup\(\)/u, /semanticLipSync: 'indeterminate'/u]) assert.match(source, pattern);
});

test('背景マスク工程は所有接続へ固定グラフだけを送信し、取消で所有要求だけを停止する', async () => {
  const connection = { port: 1234 }, id = '12345678-1234-4234-8234-123456789abc', calls = [];
  const port = createComfyImageHttpPort({ ensure: async () => connection, verifyConnection: async value => value === connection,
    fetchImpl: async (url, options) => {
      calls.push({ url, body: JSON.parse(options.body) });
      return new Response(JSON.stringify(url.endsWith('/prompt') ? { prompt_id: id } : {}));
    } });
  const assets = { filename: 'a'.repeat(64) + '.safetensors', referenceName: 'ataraxia-input-' + id + '.png', outputPrefix: 'ataraxia-' + id };
  assert.equal(await port.submitBackground(connection, assets), id);
  assert.equal(calls[0].body.prompt['3'].class_type, 'RemoveBackground');
  await port.cancelOwned(id);
  assert.deepEqual(calls.slice(1).map(call => call.body), [{ delete: [id] }, { prompt_id: id }]);
  await assert.rejects(port.cancelOwned(id));
  await assert.rejects(port.submitBackground({ port: 1234 }, assets));
  assert.equal(calls.length, 3);
});

test('メディアアダプターは未所有接続、破損画像と所有外ファイルの削除を拒否する', async () => {
  const isolated = createTestUserDataEnvironment(process.cwd());
  try {
    const workspace = createComfyUiWorkspace(path.join(isolated.root, 'workspace'));
    assert.equal(await workspace(), await workspace());
    const processPort = createComfyUiProcessPort({ inspectInstallation: async () => null, prepareWorkspace: workspace });
    assert.equal((await processPort.inspect()).condition, 'uninstalled');
    assert.equal(await processPort.verifyConnection({ port: 1234 }), false);
    const external = path.join(isolated.root, 'external.safetensors');
    await writeFile(external, 'synthetic');
    const files = createMediaModelFileStorage({ managedDirectory: path.join(isolated.root, 'managed') });
    await assert.rejects(files.removeOwned(external));
    assert.throws(() => validateGeneratedPng(Buffer.from('invalid')));
    let fetched = false;
    const backend = createComfyImageHttpPort({ ensure: async () => ({}), verifyConnection: async () => false,
      fetchImpl: async () => { fetched = true; } });
    await assert.rejects(backend.read({ port: 1234 }, { filename: 'ataraxia-1234567890123456_1.png',
      type: 'output', subfolder: '' }));
    assert.equal(fetched, false);
    const root = path.join(isolated.root, 'assets');
    await mkdir(root);
    const storage = createManagedAssetStorage({ root });
    await assert.rejects(storage.partial({ sha256: 'a'.repeat(64) }));
  } finally { isolated.cleanup(); }
});

test('画像モデルは検証して複製し、所有と内容を確認して再利用する', async () => {
  const isolated = createTestUserDataEnvironment(process.cwd());
  try {
    const prepareWorkspace = createComfyUiWorkspace(path.join(isolated.root, 'workspace'));
    const stage = createComfyCheckpointStaging({ prepareWorkspace });
    const ref = path.join(isolated.root, 'source.safetensors'), content = Buffer.from('synthetic checkpoint');
    await writeFile(ref, content);
    const descriptor = { ref, bytes: content.length, sha256: createHash('sha256').update(content).digest('hex') };
    const checkpoint = await stage(descriptor);
    assert.equal(await stage(descriptor), checkpoint);
    const lora = await stage({ ...descriptor, kind: 'lora' });
    assert.equal(lora, checkpoint);
    assert.deepEqual(await readFile(path.join(isolated.root, 'workspace', 'models', 'loras', lora)), content);
    await writeFile(path.join(isolated.root, 'workspace', 'models', 'checkpoints', checkpoint), 'corrupted');
    await assert.rejects(stage(descriptor), /integrity/u);
    await assert.rejects(stage({ ...descriptor, sha256: 'a'.repeat(64) }), /integrity/u);
  } finally { isolated.cleanup(); }
});

test('GPU照会は固定の実行物と読み取り引数だけを明示呼出しで使用する', async () => {
  const isolated = createTestUserDataEnvironment(process.cwd());
  try {
    const systemRoot = path.join(isolated.root, 'system'), programFiles = path.join(isolated.root, 'programs');
    await mkdir(path.join(systemRoot, 'System32'), { recursive: true });
    await writeFile(path.join(systemRoot, 'System32', 'nvidia-smi.exe'), 'synthetic');
    let calls = 0;
    const query = createConfirmedNvidiaCapacityQuery({ systemRoot, programFiles, execute: async (file, args, options) => {
      calls++; assert.equal(path.basename(file), 'nvidia-smi.exe');
      assert.deepEqual(args, [...nvidiaCapacityQueryArguments]); assert.equal(options.shell, false);
      return { stdout: 'GPU-test, NVIDIA test, 8192, 4096' };
    } });
    assert.equal(calls, 0);
    await assert.rejects(query(['--anything']));
    assert.equal(calls, 0);
    assert.match(await query([...nvidiaCapacityQueryArguments]), /GPU-test/u);
    assert.equal(calls, 1);
  } finally { isolated.cleanup(); }
});

import { createPublicModelInspector } from '../../src/platform/public-model-inspector.js';
import { applyModelRedeployment, configureRedeployedModels } from '../../scripts/redeploy-model-assets.js';

test('再配備は照合済みファイルを上書きせず元ファイルを保持する', async () => {
  const isolated = createTestUserDataEnvironment(process.cwd());
  try {
    const source = path.join(isolated.root, 'source.gguf');
    const destination = path.join(isolated.root, 'models', 'llm', 'checkpoints', 'sample.gguf');
    const bytes = Buffer.from('GGUFsynthetic');
    await writeFile(source, bytes);
    const job = { source, destination, bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') };
    await applyModelRedeployment([job], isolated.root);
    assert.deepEqual(await readFile(source), bytes);
    assert.deepEqual(await readFile(destination), bytes);
    await assert.rejects(applyModelRedeployment([job], isolated.root), { code: 'EEXIST' });
    await assert.rejects(applyModelRedeployment([{ ...job, destination: destination + '.bad', sha256: '0'.repeat(64) }], isolated.root), /指紋/u);
  } finally { isolated.cleanup(); }
});

test('再配備設定は原本を保存し確認済みの選択だけを更新する', async () => {
  const isolated = createTestUserDataEnvironment(process.cwd());
  try {
    const destination = path.join(isolated.root, 'models'), configFile = path.join(isolated.root, 'config.json');
    const original = JSON.stringify({ model_storage_directory: '', koboldcpp: { paths: {
      model_file: 'missing.gguf', transcription_model_file: 'missing.bin', embedding_model_file: 'missing.gguf',
      model_directories: [], transcription_model_directories: [], embedding_model_directories: [] },
      connection_profiles: [{ embedding_model_id: 'missing.gguf' }] } });
    await writeFile(configFile, original);
    const source = path.join(isolated.root, 'sample');
    const bytes = Buffer.from('synthetic'); await writeFile(source, bytes);
    const jobs = ['llm/checkpoints/Phi-4-mini-instruct-Q4_K_M.gguf', 'transcription/whisper-small-q5_1.bin'].map(name => ({
      source, destination: path.join(destination, ...name.split('/')), bytes: bytes.length,
      sha256: createHash('sha256').update(bytes).digest('hex') }));
    await applyModelRedeployment(jobs, isolated.root);
    const result = await configureRedeployedModels(jobs, destination, configFile);
    assert.equal(await readFile(result.backup, 'utf8'), original);
    const saved = JSON.parse(await readFile(configFile, 'utf8'));
    assert.equal(saved.koboldcpp.paths.model_file, jobs[0].destination);
    assert.equal(saved.koboldcpp.paths.transcription_model_file, jobs[1].destination);
    assert.equal(saved.koboldcpp.paths.embedding_model_file, '');
  } finally { isolated.cleanup(); }
});
test('公開配置モデルは指紋を照合し元ファイルを保持する', async () => {
  const isolated = createTestUserDataEnvironment(process.cwd());
  try {
    const directory = path.join(isolated.root, 'video');
    await mkdir(directory);
    const bytes = Buffer.from('synthetic-model');
    const file = path.join(directory, 'sample.safetensors');
    await writeFile(file, bytes);
    const asset = { format: 'file', entry: 'sample.safetensors', bytes: bytes.length,
      sha256: createHash('sha256').update(bytes).digest('hex'), version: '1' };
    const inspect = createPublicModelInspector({ resolveAsset: () => asset });
    assert.deepEqual(await inspect('sample', directory), { id: 'sample', version: '1', directory });
    assert.deepEqual(await readFile(file), bytes);
    await writeFile(file, Buffer.alloc(bytes.length));
    assert.equal(await inspect('sample', directory), null);
    assert.equal(await inspect('sample', path.join(directory, 'missing')), null);
  } finally { isolated.cleanup(); }
});

function store(name, installed = {}, partial = {}) {
  const install = async (id, options) => ({ name, id, options });
  install.inspect = async id => installed[id] ?? null;
  install.partial = async id => partial[id] ?? null;
  return install;
}

