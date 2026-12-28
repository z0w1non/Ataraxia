import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createRemoteMediaArtifactStorage } from '../../src/platform/remote-media-artifact-storage.js';
import { synthesizeSoundEffect } from '../../src/domain/sound-effect.js';
import { createTestUserDataEnvironment } from '../test-infrastructure/test-user-data-environment.js';

test('外部音声は指紋と WAV を検査してから管理領域に保存する', async () => {
  const isolated = createTestUserDataEnvironment(process.cwd());
  const save = createRemoteMediaArtifactStorage({ directory: isolated.root,
    getVideoTools: async () => { throw new Error('unexpected video'); } });
  const bytes = synthesizeSoundEffect({ kind: 'tone', durationMs: 100, volume: 0.2, seed: 1, loop: false });
  const artifact = { kind: 'audio', bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') };
  try {
    await assert.rejects(save({ ...artifact, sha256: 'a'.repeat(64) }, bytes));
    const result = await save(artifact, bytes);
    assert.equal(result.kind, 'audio'); assert.equal(result.sha256, artifact.sha256);
  } finally { isolated.cleanup(); }
});
