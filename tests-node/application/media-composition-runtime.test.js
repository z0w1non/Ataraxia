import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createTestUserDataEnvironment } from '../test-infrastructure/test-user-data-environment.js';
import { createMediaCompositionRuntime } from '../../src/composition/media-composition-runtime.js';
import { createManagedVideoGeneration } from '../../src/composition/managed-video-generation.js';

test('媒体実行環境は参照権限と必須ポートを要求する', async () => {
  const env = createTestUserDataEnvironment(process.cwd());
  try {
    assert.throws(() => createManagedVideoGeneration({}), /ports/u);
    const runtime = createMediaCompositionRuntime({ directory: env.root, canRead: () => false,
      ffmpeg: 'unused', ffprobe: 'unused' });
    assert.equal(typeof runtime.list, 'function');
    await assert.rejects(runtime.render({ width: 640, height: 360, scenes: [{
      source: { kind: 'image', id: '12345678-1234-4234-8234-123456789abc', sha256: 'a'.repeat(64) }, duration: 1
    }] }));
  } finally { await env.cleanup(); }
});

test('動画の容量不足は検査結果を返しバックエンドを起動しない', async () => {
  const assessment = { status: 'insufficient', checks: [{ kind: 'ram', status: 'insufficient' }], gpu_ids: [] };
  let started = false;
  const { generate } = createManagedVideoGeneration({
    directory: process.cwd(), ffmpeg: path.resolve('unused-ffmpeg'), ffprobe: path.resolve('unused-ffprobe'),
    installer: { inspect: async () => ({ directory: 'unused' }) },
    backendManager: { acquire: async () => { started = true; } },
    resourceCoordinator: { acquireMedia: async () => { started = true; } },
    checkCapacity: async () => assessment, canReadImage: () => false
  });
  await assert.rejects(generate({ prompt: 'Synthetic', width: 512, height: 320, frames: 9, steps: 8, seed: 1, cfg: 3 }),
    error => error.code === 'MEDIA_CAPACITY_UNAVAILABLE' && error.assessment === assessment);
  assert.equal(started, false);
});
