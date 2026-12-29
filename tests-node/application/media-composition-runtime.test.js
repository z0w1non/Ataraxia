import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { writeFile } from 'node:fs/promises';
import { crc32, deflateSync } from 'node:zlib';
import { createTestUserDataEnvironment } from '../test-infrastructure/test-user-data-environment.js';
import { createMediaCompositionRuntime } from '../../src/composition/media-composition-runtime.js';
import { createMediaCompositionApplication } from '../../src/application/media-composition.js';
import { createManagedVideoGeneration } from '../../src/composition/managed-video-generation.js';
import { createAudioGalleryStorage } from '../../src/platform/audio-gallery-storage.js';
import { createGeneratedVideoStorage } from '../../src/platform/generated-video-storage.js';
import { createGeneratedImageStorage } from '../../src/platform/generated-image-storage.js';
import { createSyntheticSpeechWave } from '../../src/electron/gui-smoke-speech.js';

test('合成中に生成元が失効した場合は保存せず変換領域を解放する', async () => {
  const source = { kind: 'image', id: '12345678-1234-4234-8234-123456789abc', sha256: 'a'.repeat(64) };
  let allowed = true, saved = false, released = false;
  const render = createMediaCompositionApplication({
    readAuthorized: async () => ({ sha256: source.sha256 }),
    compose: async () => { allowed = false; return { operation: { file: 'synthetic' } }; },
    save: async () => { saved = true; }, release: async () => { released = true; }
  });
  await assert.rejects(render({ width: 640, height: 360, scenes: [{ source, duration: 1 }], audio: [] }, {
    originSession: { project: 'sample', session: 'session-example' }, authorizeOrigin: async () => allowed
  }), /origin is not authorized/u);
  assert.equal(saved, false);
  assert.equal(released, true);
});

test('メディアの合成の素材一覧は画像・音声・動画の既定上限を超えて取得する', async () => {
  const env = createTestUserDataEnvironment(process.cwd());
  try {
    const audio = createAudioGalleryStorage({ root: path.join(env.root, 'audio-gallery'), canRead: async () => true });
    const video = createGeneratedVideoStorage({ root: path.join(env.root, 'generated-videos'), canRead: async () => true });
    const images = createGeneratedImageStorage({ root: path.join(env.root, 'generated-images') });
    function chunk(type, body) {
      const name = Buffer.from(type), length = Buffer.alloc(4), checksum = Buffer.alloc(4);
      length.writeUInt32BE(body.length); checksum.writeUInt32BE(crc32(Buffer.concat([name, body])));
      return Buffer.concat([length, name, body, checksum]);
    }
    const header = Buffer.alloc(13); header.writeUInt32BE(1); header.writeUInt32BE(1, 4); header[8] = 8; header[9] = 2;
    const png = Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', header),
      chunk('IDAT', deflateSync(Buffer.alloc(4))), chunk('IEND', Buffer.alloc(0))]);
    const imageRefs = [];
    const originSession = { project: 'sample', session: 'session-example' };
    for (let i = 0; i < 101; i++) imageRefs.push(await images.save({ bytes: png, width: 1, height: 1,
      modelId: 'synthetic', modelSha256: 'a'.repeat(64), seed: i, steps: 1, cfg: 1,
      ...(i === 0 ? { originSession } : {}) }));
    const wave = createSyntheticSpeechWave(), file = path.join(env.root, 'synthetic.mp4');
    await writeFile(file, Buffer.from('\x00\x00\x00\x18ftypisomsynthetic', 'binary'));
    const audioRefs = [], videoRefs = [];
    for (let i = 0; i < 101; i++) audioRefs.push(await audio.save(wave, { kind: 'audio', label: 'Synthetic', source: 'imported',
      ...(i === 0 ? { originSession } : {}) }));
    for (let i = 0; i < 51; i++) videoRefs.push(await video.save({ file, ...(i === 0 ? { originSession } : {}) }));
    const runtime = createMediaCompositionRuntime({ directory: env.root, canRead: async () => true,
      ffmpeg: 'unused', ffprobe: 'unused' });
    const records = await runtime.list();
    for (const ref of [imageRefs[0], audioRefs[0], videoRefs[0]]) {
      assert.deepEqual(records.find(record => record.id === ref.id)?.originSession, originSession);
    }
    let authorized = true;
    const restricted = createMediaCompositionRuntime({ directory: env.root, canRead: () => true,
      authorizeSource: async () => authorized });
    const source = { kind: 'image', id: imageRefs[0].id, sha256: imageRefs[0].sha256 };
    assert.equal(await restricted.verifySource(source), true);
    authorized = false;
    await assert.rejects(restricted.verifySource(source), /authorized/u);
    assert.equal(records.filter(record => record.kind === 'image').length, 101);
    assert.equal(records.filter(record => record.kind === 'audio').length, 101);
    assert.equal(records.filter(record => record.kind === 'video').length, 51);
    assert.deepEqual(new Set(records.map(record => record.id)), new Set([...imageRefs, ...audioRefs, ...videoRefs].map(ref => ref.id)));
    const first = await audio.list({ limit: 100 });
    await writeFile(path.join(env.root, 'audio-gallery', first[0].id + '.wav'), 'corrupt');
    const firstImages = await images.list({ limit: 100, withNextOffset: true });
    await writeFile(path.join(env.root, 'generated-images', firstImages.records[0].id + '.png'), 'corrupt');
    const remaining = await runtime.list();
    assert.equal(remaining.filter(record => record.kind === 'image').length, 100);
    assert.ok(remaining.some(record => record.id === imageRefs.find(ref => !firstImages.records.some(item => item.id === ref.id)).id));
    assert.equal(remaining.filter(record => record.kind === 'audio').length, 100);
    assert.ok(remaining.some(record => record.id === audioRefs.find(ref => !first.some(item => item.id === ref.id)).id));
    const controller = new AbortController(); controller.abort();
    await assert.rejects(runtime.list({ signal: controller.signal }), { name: 'AbortError' });
  } finally { await env.cleanup(); }
});

test('メディア実行環境は参照権限と必須ポートを要求する', async () => {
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
