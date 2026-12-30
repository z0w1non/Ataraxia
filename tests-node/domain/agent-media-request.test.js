import test from 'node:test';
import assert from 'node:assert/strict';
import { validateAgentMediaRequest } from '../../src/domain/agent-media-request.js';
import { validateGeneratedImageRequest } from '../../src/electron/generated-images-ipc.js';

const image = { type: 'image', settings: { modelId: 'sdxl-base-1', prompt: 'Landscape', negative: '',
  width: 512, height: 512, steps: 20, cfg: 7, seed: 12, count: 2, seriesDenoise: 0.4,
  loras: [{ id: 'pixel-art-xl', strength: 0.8 }], detailer: { id: 'anime-face-detector', confidence: 0.5, denoise: 0.3 } } };

test('生成エージェントは各媒体の条件を検証し、画像の詳細設定を保持する', () => {
  const validate = request => validateAgentMediaRequest(request, { validateImage: validateGeneratedImageRequest });
  assert.equal(validate(image).settings.seriesDenoise, 0.4);
  assert.deepEqual(validate(image).settings.detailer, image.settings.detailer);
  assert.throws(() => validate({ ...image, settings: { ...image.settings, command: 'anything' } }));
  const video = { type: 'video', settings: { modelId: 'wan22-ti2v-5b', prompt: 'Clouds', negative: '',
    width: 512, height: 320, frames: 17, steps: 20, seed: 5, cfg: 5 } };
  assert.equal(validate(video).settings.modelId, video.settings.modelId);
  assert.throws(() => validate({ ...video, settings: { ...video.settings, image: { kind: 'image', id: 'bad' } } }));
  const music = { type: 'music', settings: { music: { prompt: 'Calm', duration: 12, bpm: 100, key: 60,
    mode: 'major', style: 'ambient', seed: 1, volume: 0.4, loop: true }, part: 'bass' } };
  assert.deepEqual(validate(music), music);
  assert.throws(() => validate({ ...music, settings: { ...music.settings, part: 'command' } }));
  assert.equal(validate({ type: 'effect', settings: { kind: 'noise', durationMs: 500, volume: 0.2, seed: 1, loop: false } }).type, 'effect');
  assert.equal(validate({ type: 'speech', settings: { segments: [{ text: 'Hello', speaker: 1, settings: { speed: 1.2 } }],
    processing: { normalize: true } } }).settings.processing.normalize, true);
});

