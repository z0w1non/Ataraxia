import test from 'node:test';
import assert from 'node:assert/strict';
import { crc32, deflateSync } from 'node:zlib';
import { readFile, writeFile } from 'node:fs/promises';
import { writeFileSync } from 'node:fs';
import { readdir } from 'node:fs/promises';
import path from 'node:path';
import { createComfyImageReferenceStage } from '../../src/platform/comfy-image-reference-stage.js';
import { createGeneratedImageStorage, readSelectedReferencePng } from '../../src/platform/generated-image-storage.js';
import { readPngGenerationInfo } from '../../src/platform/png-generation-info.js';
import { createGeneratedImageThumbnail } from '../../src/platform/electron-generated-image-thumbnail.js';
import { createElectronBackgroundRemoval, createElectronForegroundMaskApplication } from '../../src/platform/electron-background-removal.js';
import { birefnetSha256 } from '../../src/domain/image-background-removal.js';
import { readImageWorkflowFile } from '../../src/platform/read-image-workflow-file.js';
import { createComfyImageWorkflow } from '../../src/domain/comfy-image-workflow.js';
import { createTestUserDataEnvironment } from '../test-infrastructure/test-user-data-environment.js';


test('工程ファイルの取込はサイズと構造を検査し、元ファイルを保持する', async () => {
  const isolated = createTestUserDataEnvironment(process.cwd());
  try {
    const file = path.join(isolated.root, 'workflow.json');
    const graph = createComfyImageWorkflow({ prompt: 'synthetic', width: 64, height: 64, seed: 1, steps: 2, cfg: 5 },
      { checkpoint: 'sample.safetensors', outputPrefix: 'ataraxia-1234567890123456' });
    const original = JSON.stringify(graph);
    await writeFile(file, original);
    assert.deepEqual(await readImageWorkflowFile(file), { graph, mode: 'text' });
    assert.equal(await readFile(file, 'utf8'), original);
    await writeFile(file, JSON.stringify({ '1': { class_type: 'PythonScript', inputs: {} } }));
    await assert.rejects(readImageWorkflowFile(file));
    await writeFile(file, ' '.repeat(64001));
    await assert.rejects(readImageWorkflowFile(file));
    await assert.rejects(readImageWorkflowFile(file + '.exe'));
  } finally { isolated.cleanup(); }
});

function png(width = 1, height = 1) {
  function chunk(type, body) {
    const name = Buffer.from(type), length = Buffer.alloc(4), checksum = Buffer.alloc(4);
    length.writeUInt32BE(body.length); checksum.writeUInt32BE(crc32(Buffer.concat([name, body])));
    return Buffer.concat([length, name, body, checksum]);
  }
  const header = Buffer.alloc(13); header.writeUInt32BE(width); header.writeUInt32BE(height, 4);
  header[8] = 8; header[9] = 2;
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', header),
    chunk('IDAT', deflateSync(Buffer.alloc((width * 3 + 1) * height))), chunk('IEND', Buffer.alloc(0))]);
}

test('画像の派生保存開始後に参照が取り消された場合は成果を残さない', async () => {
  const isolated = createTestUserDataEnvironment(process.cwd());
  try {
    const root = path.join(isolated.root, 'images');
    let revokeId = null;
    const store = createGeneratedImageStorage({ root, now: () => {
      if (revokeId) writeFileSync(path.join(root, revokeId + '.revoked'), 'ataraxia-generated-images-v1:' + revokeId, { flag: 'wx' });
      return new Date().toISOString();
    } });
    const input = { bytes: png(), width: 1, height: 1, modelId: 'sdxl-base-1', modelSha256: 'a'.repeat(64),
      seed: 5, prompt: 'synthetic', negative: '', steps: 20, cfg: 6 };
    const parent = await store.save(input);
    const before = (await readdir(root)).sort();
    revokeId = parent.id;
    await assert.rejects(store.save({ ...input, parentId: parent.id }), /revoked/u);
    assert.deepEqual((await readdir(root)).sort(), [...before, parent.id + '.revoked'].sort());
  } finally { isolated.cleanup(); }
});

test('画像一覧は破損や取消で短いページになっても後続位置を返す', async () => {
  const isolated = createTestUserDataEnvironment(process.cwd());
  try {
    const root = path.join(isolated.root, 'images'), store = createGeneratedImageStorage({ root });
    const input = { bytes: png(), width: 1, height: 1, modelId: 'sdxl-base-1', modelSha256: 'a'.repeat(64),
      seed: 5, prompt: 'synthetic', negative: '', steps: 20, cfg: 6 };
    for (let i = 0; i < 3; i++) await store.save(input);
    const all = await store.list();
    await writeFile(path.join(root, all[0].id + '.png'), Buffer.from('corrupt'));
    await store.revoke(all[1].id);
    const first = await store.list({ offset: 0, limit: 2, withNextOffset: true });
    assert.deepEqual(first.records, []); assert.equal(first.nextOffset, 2);
    const last = await store.list({ offset: first.nextOffset, limit: 2, withNextOffset: true });
    assert.deepEqual(last.records.map(record => record.id), [all[2].id]); assert.equal(last.nextOffset, null);
    await assert.rejects(store.list({ offset: -1, withNextOffset: true }));
    await assert.rejects(store.list({ signal: AbortSignal.abort(), withNextOffset: true }), { name: 'AbortError' });
  } finally { isolated.cleanup(); }
});

test('画像変換は BGRA の色と透明度を扱い、検証済み PNG だけを返す', () => {
  const bytes = png(3, 3), bitmap = Buffer.alloc(36, 255);
  bitmap.set([0, 0, 0, 255], 16);
  let output;
  const codec = { createFromBuffer: () => ({ isEmpty: () => false, getSize: () => ({ width: 3, height: 3 }), toBitmap: () => bitmap }),
    createFromBitmap: value => { output = value; return { toPNG: () => bytes }; } };
  const input = { imageId: '12345678-1234-4234-8234-123456789abc', color: '#ffffff', tolerance: 0 };
  assert.deepEqual(createElectronBackgroundRemoval(codec)(bytes, input), bytes);
  assert.deepEqual([...output.subarray(16, 20)], [0, 0, 0, 255]);
  assert.deepEqual([...output.subarray(0, 4)], [0, 0, 0, 0]);
  assert.equal(bitmap[0], 255);
});

test('前景マスクは元画像の透明度を乗算し、寸法不一致を拒否する', () => {
  const source = png(2, 1), mask = png(2, 1), original = Buffer.from([100, 80, 60, 128, 20, 30, 40, 255]);
  let output;
  const codec = { createFromBuffer: bytes => ({ isEmpty: () => false, getSize: () => ({ width: 2, height: 1 }),
    toBitmap: () => bytes === source ? original : Buffer.from([0, 0, 0, 255, 128, 128, 128, 255]) }),
    createFromBitmap: value => { output = value; return { toPNG: () => source }; } };
  const apply = createElectronForegroundMaskApplication(codec);
  assert.deepEqual(apply(source, mask), source);
  assert.deepEqual([...output], [0, 0, 0, 0, 10, 15, 20, 128]);
  assert.equal(original[0], 100);
  assert.throws(() => apply(source, png(1, 1)), /dimensions/u);
});

test('背景透明化の保存は元画像と同じ寸法と処理条件を保持する', async () => {
  const isolated = createTestUserDataEnvironment(process.cwd());
  try {
    const store = createGeneratedImageStorage({ root: path.join(isolated.root, 'images') });
    const parent = await store.save({ bytes: png(3, 3), width: 3, height: 3, modelId: 'sample',
      modelSha256: 'a'.repeat(64), seed: 1, steps: 2, cfg: 5, originSession: { project: 'Sample', session: 'session-test' } });
    const request = { imageId: parent.id, color: '#FFFFFF', tolerance: 20 };
    await assert.rejects(store.saveBackgroundRemoved({ bytes: png(2, 2), request }));
    const child = await store.saveBackgroundRemoved({ bytes: png(3, 3), request });
    assert.equal(child.parentId, parent.id); assert.equal(child.source, 'background_removed');
    assert.deepEqual(child.originSession, { project: 'Sample', session: 'session-test' });
    assert.deepEqual((await store.read(child.id)).metadata.backgroundRemoval, { color: '#ffffff', tolerance: 20 });
    const semantic = await store.saveBackgroundRemoved({ bytes: png(3, 3), request: { imageId: parent.id, method: 'birefnet' } });
    assert.deepEqual((await store.read(semantic.id)).metadata.backgroundRemoval, { method: 'birefnet', modelSha256: birefnetSha256 });
    await store.revoke(semantic.id);
    await store.revoke(parent.id);
    await assert.rejects(store.read(parent.id), /revoked/u);
    await assert.rejects(store.saveBackgroundRemoved({ bytes: png(3, 3), request }), /revoked/u);
    const remaining = await store.list();
    assert.deepEqual(remaining.map(item => item.id), [child.id]);
    assert.equal(remaining[0].parentId, null);
    assert.equal(remaining[0].sourceReferenceRevoked, true);
  } finally { isolated.cleanup(); }
});

test('画像サムネイルは縦横比を保ち、復号失敗時に元画像を返さない', () => {
  let size;
  const image = { isEmpty: () => false, getSize: () => ({ width: 1000, height: 500 }),
    resize: value => { size = value; return { toDataURL: () => 'data:image/png;base64,AA==' }; } };
  assert.equal(createGeneratedImageThumbnail({ createFromBuffer: () => image })(png()), 'data:image/png;base64,AA==');
  assert.deepEqual(size, { width: 180, height: 90, quality: 'good' });
  assert.throws(() => createGeneratedImageThumbnail({ createFromBuffer: () => ({ isEmpty: () => true }) })(png()));
});

test('参照PNGは選択ファイルを保持して検証済みコピーを登録する', async () => {
  const isolated = createTestUserDataEnvironment(process.cwd());
  try {
    const file = path.join(isolated.root, 'reference.png'), bytes = png(64, 64);
    await writeFile(file, bytes);
    const selected = await readSelectedReferencePng(file);
    const store = createGeneratedImageStorage({ root: path.join(isolated.root, 'images') });
    const imported = await store.importReference(selected);
    assert.equal(imported.source, 'imported'); assert.equal(imported.modelId, undefined);
    assert.deepEqual((await store.read(imported.id)).bytes, bytes);
    assert.deepEqual(await readFile(file), bytes);
    await assert.rejects(store.importReference(png(1, 1)), /dimensions/u);
    await assert.rejects(readSelectedReferencePng(file + '.exe'));
  } finally { isolated.cleanup(); }
});

test('生成画像は検証して保存し、再読込と書出しで内容を照合する', async () => {
  const isolated = createTestUserDataEnvironment(process.cwd());
  try {
    const root = path.join(isolated.root, 'images'), store = createGeneratedImageStorage({ root });
    assert.deepEqual(await store.list(), []);
    const input = { bytes: png(), width: 1, height: 1, modelId: 'sdxl-base-1', modelVersion: '1.0', modelSha256: 'a'.repeat(64),
      seed: 5, prompt: 'synthetic', negative: '', steps: 20, cfg: 6 };
    const stage = createComfyImageReferenceStage(path.join(isolated.root, 'workspace'));
    const reference = await stage(input.bytes);
    const stagedFile = path.join(isolated.root, 'workspace', 'input', reference.name);
    assert.deepEqual(await readFile(stagedFile), input.bytes);
    await reference.release(); await reference.release();
    await assert.rejects(readFile(stagedFile), { code: 'ENOENT' });
    const saved = await store.save(input);
    assert.equal((await store.read(saved.id)).metadata.modelVersion, '1.0');
    await assert.rejects(store.save({ ...input, modelVersion: ' ' }), /version/u);
    assert.equal((await store.list())[0].id, saved.id);
    await store.setFavorite(saved.id, true);
    assert.equal((await createGeneratedImageStorage({ root }).list())[0].favorite, true);
    await store.setFavorite(saved.id, false);
    assert.notEqual((await store.read(saved.id)).metadata.favorite, true);
    await assert.rejects(store.setFavorite('../outside', true));
    await assert.rejects(store.setFavorite(saved.id, 'true'));
    const savedBytes = (await store.read(saved.id)).bytes;
    const embedded = readPngGenerationInfo(savedBytes);
    assert.ok(embedded.parameters.includes(input.prompt));
    assert.deepEqual(savedBytes.subarray(0, input.bytes.length - 12), input.bytes.subarray(0, -12));
    assert.deepEqual(savedBytes.subarray(-12), input.bytes.subarray(-12));
    const destination = path.join(isolated.root, 'export.png');
    await store.exportTo(saved.id, destination);
    assert.deepEqual(await readFile(destination), savedBytes);
    await assert.rejects(store.exportTo(saved.id, destination));
    await assert.rejects(store.read('../outside'));
    await writeFile(path.join(root, saved.id + '.png'), Buffer.from('corrupt'));
    await assert.rejects(store.read(saved.id));
    const loras = [{ id: 'first', strength: 0.5, sha256: 'b'.repeat(64) },
      { id: 'second', strength: -0.2, sha256: 'c'.repeat(64) }];
    const combined = await store.save({ ...input, loras });
    assert.deepEqual((await store.read(combined.id)).metadata.loras, loras);
    await assert.rejects(store.save({ ...input, loras: [{ ...loras[0], sha256: '' }] }), /fingerprint/u);
  } finally { isolated.cleanup(); }
});
