import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { createComfyImageHttpPort } from '../../src/platform/comfy-image-http-port.js';
import { createComfyUiWorkspace } from '../../src/platform/comfyui-workspace.js';
import { createComfyCheckpointStaging } from '../../src/platform/comfyui-checkpoint-staging.js';
import { createConfirmedNvidiaCapacityQuery } from '../../src/platform/confirmed-nvidia-capacity-query.js';
import { nvidiaCapacityQueryArguments } from '../../src/platform/electron-media-gpu-inventory.js';
import { createComfyUiProcessPort } from '../../src/platform/comfyui-process-port.js';
import { createManagedAssetStorage } from '../../src/platform/managed-asset-storage.js';
import { createMediaModelFileStorage } from '../../src/platform/media-model-catalog-storage.js';
import { validateGeneratedPng } from '../../src/platform/validate-generated-png.js';
import { createTestUserDataEnvironment } from '../test-infrastructure/test-user-data-environment.js';

test('媒体アダプターは未所有接続、破損画像と所有外ファイルの削除を拒否する', async () => {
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
