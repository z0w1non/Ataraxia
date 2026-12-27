import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { createSyntheticGlb, inspectSyntheticGlb, previewSyntheticGlb } from '../../scripts/evaluate-media-extensions.js';
import { createTestUserDataEnvironment } from '../test-infrastructure/test-user-data-environment.js';

test('合成GLBの能力と形状を検査しプレビューを保存する', async () => {
  const isolated = createTestUserDataEnvironment(process.cwd());
  try {
    const glb = createSyntheticGlb();
    const result = inspectSyntheticGlb(glb);
    assert.equal(result.points.length, 3);
    assert.deepEqual(result.faces, [0, 1, 2]);
    assert.equal(result.animations, 0);
    const preview = previewSyntheticGlb(glb);
    assert.match(preview, /<polygon points="/u);
    const file = path.join(isolated.root, 'preview.svg');
    await writeFile(file, preview, { flag: 'wx' });
    assert.equal(await readFile(file, 'utf8'), preview);
  } finally { isolated.cleanup(); }
});

test('GLB評価は破損した長さと不正な頂点参照を拒否する', () => {
  const header = createSyntheticGlb();
  header.writeUInt32LE(header.length + 4, 8);
  assert.throws(() => inspectSyntheticGlb(header));
  const indices = createSyntheticGlb();
  indices.writeUInt16LE(999, indices.length - 4);
  assert.throws(() => previewSyntheticGlb(indices));
});
