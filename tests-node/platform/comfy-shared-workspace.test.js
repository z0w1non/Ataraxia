import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { access, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { createComfyUiWorkspace, prepareComfyUiGpuTemporaryDirectory } from '../../src/platform/comfyui-workspace.js';
import { createComfyCheckpointStaging } from '../../src/platform/comfyui-checkpoint-staging.js';
import { createTestUserDataEnvironment } from '../test-infrastructure/test-user-data-environment.js';

test('並行するモデル配置は直列化し、GPU一時領域は実行ごとに分離する', async () => {
  const isolated = createTestUserDataEnvironment(process.cwd());
  try {
    const workspace = path.join(isolated.root, 'workspace');
    const prepare = createComfyUiWorkspace(workspace);
    assert.deepEqual(await Promise.all([prepare(), prepare()]), [workspace, workspace]);
    const node = path.join(workspace, 'custom_nodes', 'ataraxia_face_detailer', '__init__.py');
    assert.match(await readFile(node, 'utf8'), /NODE_CLASS_MAPPINGS/u);
    const bytes = Buffer.from('synthetic checkpoint'), ref = path.join(isolated.root, 'model.bin');
    await writeFile(ref, bytes);
    const descriptor = { ref, bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') };
    const stage = createComfyCheckpointStaging({ prepareWorkspace: prepare });
    const names = await Promise.all([stage(descriptor), stage(descriptor)]);
    assert.equal(names[0], names[1]);
    const [a, b] = await Promise.all([
      prepareComfyUiGpuTemporaryDirectory(workspace, 'GPU-a'), prepareComfyUiGpuTemporaryDirectory(workspace, 'GPU-b')
    ]);
    assert.notEqual(a.directory, b.directory);
    await a.cleanup(); await assert.rejects(access(a.directory));
    await access(b.directory); await b.cleanup(); await b.cleanup();
    await writeFile(node, 'unowned modification');
    await assert.rejects(prepare(), /Unowned custom node/u);
  } finally { isolated.cleanup(); }
});
