import assert from 'node:assert/strict';
import path from 'node:path';
import { crc32, deflateSync } from 'node:zlib';
import { createMixedMediaGoal } from '../src/composition/mixed-media-goal.js';
import { createMixedGoalExample } from '../src/electron/mixed-media-goal-ui.js';
import { validateGeneratedImageRequest } from '../src/electron/generated-images-ipc.js';
import { createGeneratedImageStorage } from '../src/platform/generated-image-storage.js';
import { createAudioGalleryStorage } from '../src/platform/audio-gallery-storage.js';
import { createMusicGeneration } from '../src/application/music-generation.js';
import { synthesizeSoundEffect } from '../src/domain/sound-effect.js';
import { createTestUserDataEnvironment } from './test-infrastructure/test-user-data-environment.js';

// 推論を使わず、所有領域の実ストレージと手続き生成で混合目標を確認する。
function png(width, height, seed) {
  function chunk(type, body) {
    const name = Buffer.from(type), length = Buffer.alloc(4), checksum = Buffer.alloc(4);
    length.writeUInt32BE(body.length); checksum.writeUInt32BE(crc32(Buffer.concat([name, body])));
    return Buffer.concat([length, name, body, checksum]);
  }
  const header = Buffer.alloc(13); header.writeUInt32BE(width); header.writeUInt32BE(height, 4);
  header[8] = 8; header[9] = 2;
  const pixels = Buffer.alloc((width * 3 + 1) * height, seed % 256);
  for (let y = 0; y < height; y++) pixels[y * (width * 3 + 1)] = 0;
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', header),
    chunk('IDAT', deflateSync(pixels)), chunk('IEND', Buffer.alloc(0))]);
}

const isolated = createTestUserDataEnvironment(process.cwd());
const images = createGeneratedImageStorage({ root: path.join(isolated.root, 'images') });
const audio = createAudioGalleryStorage({ root: path.join(isolated.root, 'audio'), canRead: async () => true });
let calls = 0, goal;
const ports = { directory: isolated.root, validateImage: validateGeneratedImageRequest, authorizeOrigin: async () => false,
  async generateImage(request, options) {
    calls++;
    return images.save({ ...request, bytes: png(request.width, request.height, request.seed), modelSha256: 'a'.repeat(64) }, options);
  },
  generateMusic: createMusicGeneration({ sing: async () => { throw Error('Unexpected singing.'); },
    save: async output => { calls++; return output; } }),
  generateEffect(settings) { calls++; return synthesizeSoundEffect(settings); },
  generateSpeech: async () => { throw Error('Unexpected speech.'); },
  saveAudio: (bytes, metadata, options) => audio.save(bytes, metadata, options),
  readImage: id => images.read(id), readAudio: (ref, options) => audio.read(ref, options) };
try {
  goal = createMixedMediaGoal(ports);
  const plan = { ...createMixedGoalExample(), mode: 'active' };
  const state = await goal.save(plan, 0);
  const result = await goal.run({ revision: state.revision, signal: AbortSignal.timeout(120000) });
  assert.equal(result.completed, 65); assert.equal(calls, 65);
  await goal.close();
  goal = createMixedMediaGoal(ports);
  const restored = await goal.read(), assessment = await goal.reconcile(restored.plan);
  assert.equal(assessment.complete, true); assert.equal(assessment.entries.length, 65);
  assert.equal((await goal.run({ revision: restored.revision })).completed, 0); assert.equal(calls, 65);
  const first = restored.plan.items[0], jobs = await goal.jobs();
  await images.revoke(jobs.find(job => job.id === first.jobId).result.id);
  assert.equal((await goal.reconcile(restored.plan)).complete, false);
  console.log(JSON.stringify({ result: 'pass', images: 30, music: 5, effects: 30, restored: true, revoked: true }));
} finally { if (goal) await goal.close(); isolated.cleanup(); }
