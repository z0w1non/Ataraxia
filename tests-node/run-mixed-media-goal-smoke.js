import assert from 'node:assert/strict';
import path from 'node:path';
import { crc32, deflateSync } from 'node:zlib';
import { createMixedMediaGoal } from '../src/composition/mixed-media-goal.js';
import { createMixedGoalExample } from '../src/electron/mixed-media-goal-ui.js';
import { validateGeneratedImageRequest } from '../src/electron/generated-images-ipc.js';
import { createGeneratedImageStorage } from '../src/platform/generated-image-storage.js';
import { createAudioGalleryStorage } from '../src/platform/audio-gallery-storage.js';
import { createMusicGeneration } from '../src/application/music-generation.js';
import { createSpeechGeneration } from '../src/application/speech-generation.js';
import { synthesizeSoundEffect } from '../src/domain/sound-effect.js';
import { createManagedAssetRuntime } from '../src/composition/managed-asset-runtime.js';
import { createManagedVoicevoxRuntime } from '../src/composition/voicevox-runtime.js';
import { createVoicevoxHttpPort, createVoicevoxSpeakerListPort } from '../src/platform/voicevox-http-port.js';
import { createTestUserDataEnvironment } from './test-infrastructure/test-user-data-environment.js';

// 画像は合成 PNG。音楽と効果音は製品の手続き生成と保存経路を使用する。
function syntheticPng(width, height, seed) {
  const chunk = (type, body) => {
    const name = Buffer.from(type), length = Buffer.alloc(4), checksum = Buffer.alloc(4);
    length.writeUInt32BE(body.length); checksum.writeUInt32BE(crc32(Buffer.concat([name, body])));
    return Buffer.concat([length, name, body, checksum]);
  };
  const header = Buffer.alloc(13); header.writeUInt32BE(width); header.writeUInt32BE(height, 4);
  header[8] = 8; header[9] = 2;
  const pixels = Buffer.alloc((width * 3 + 1) * height);
  for (let y = 0; y < height; y++) pixels.fill(seed % 256, y * (width * 3 + 1) + 1, (y + 1) * (width * 3 + 1));
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', header),
    chunk('IDAT', deflateSync(pixels, { level: 1 })), chunk('IEND', Buffer.alloc(0))]);
}

const args = process.argv.slice(2);
if (args.length && !(args.length === 1 && args[0] === '--voicevox-cpu')) throw new TypeError('Invalid smoke arguments.');
const isolated = createTestUserDataEnvironment(process.cwd());
const signal = AbortSignal.timeout(120000);
const images = createGeneratedImageStorage({ root: path.join(isolated.root, 'images') });
const audio = createAudioGalleryStorage({ root: path.join(isolated.root, 'audio'), canRead: async () => true });
const unexpected = async () => { throw new Error('Unexpected backend.'); };
const music = createMusicGeneration({ sing: unexpected, save: async result => result });
let imageCount = 0, musicCount = 0, effectCount = 0, speechCount = 0, voiceRuntime, speech = unexpected;
const goal = createMixedMediaGoal({ directory: isolated.root, validateImage: validateGeneratedImageRequest,
  authorizeOrigin: async () => true,
  async generateImage(request, options) {
    if (request.parentId) await images.read(request.parentId);
    imageCount++;
    return images.save({ bytes: syntheticPng(request.width, request.height, request.seed),
      width: request.width, height: request.height, modelId: 'synthetic-fixture', modelSha256: 'a'.repeat(64),
      seed: request.seed, prompt: request.prompt, negative: '', steps: request.steps, cfg: request.cfg,
      parentId: request.parentId, edit: request.edit }, options);
  },
  async generateMusic(request, options) { musicCount++; return music(request, options); },
  async generateEffect(settings) { effectCount++; return synthesizeSoundEffect(settings); },
  async generateSpeech(settings, options) { speechCount++; return speech(settings, options); },
  saveAudio: audio.save, readImage: images.read, readAudio: audio.read,
});
try {
  let speaker;
  if (args.length) {
    const installer = createManagedAssetRuntime({ root: path.resolve('runtime/managed-media-evaluation-assets'),
      authorize: async () => false, checkCapacity: unexpected });
    voiceRuntime = createManagedVoicevoxRuntime({ installer });
    const origin = await voiceRuntime.origin({ signal });
    const styles = await createVoicevoxSpeakerListPort({ origin })({ signal });
    if (!styles.length) throw new Error('VOICEVOX style is unavailable.');
    speaker = styles[0].id;
    speech = createSpeechGeneration({ synthesize: createVoicevoxHttpPort({ origin }), save: async result => result });
  }
  const plan = { ...createMixedGoalExample(), mode: 'active' };
  if (voiceRuntime) {
    plan.maxJobs++;
    plan.items.push({ id: 'speech-1', kind: 'audio', dependsOn: [],
      request: { type: 'speech', settings: [{ text: '合成目標の検証です。', speaker, backend: 'voicevox' }] } });
  }
  const state = await goal.save(plan, 0);
  const result = await goal.run({ revision: state.revision, signal });
  assert.equal(result.assessment?.complete, true);
  assert.deepEqual([imageCount, musicCount, effectCount], [30, 5, 30]);
  assert.equal((await goal.run({ revision: result.state.revision, signal })).completed, 0);
  const stored = await audio.list({ limit: 100, signal });
  assert.equal(stored.length, voiceRuntime ? 36 : 35);
  assert.equal(speechCount, voiceRuntime ? 1 : 0);
  const artifacts = result.assessment.artifacts;
  const portrait = await images.read(artifacts['portrait-22'].id);
  assert.equal(portrait.metadata.parentId, artifacts['portrait-21'].id);
  await audio.revoke(artifacts['effect-1'], { signal });
  assert.equal((await goal.reconcile(result.state.plan, { signal })).complete, false);
  assert.equal((await goal.run({ revision: result.state.revision, signal })).completed, 0);
  assert.deepEqual([imageCount, musicCount, effectCount], [30, 5, 30]);
  console.log(JSON.stringify({ result: 'pass', syntheticImages: imageCount, proceduralMusic: musicCount,
    proceduralEffects: effectCount, voicevoxSpeech: speechCount, verifiedAudio: stored.length, revokedArtifactRejected: true, repeatedGeneration: 0 }));
} finally { try { await goal.close(); } finally { try { await voiceRuntime?.close(); } finally { isolated.cleanup(); } } }
