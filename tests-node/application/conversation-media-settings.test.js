import test from 'node:test';
import assert from 'node:assert/strict';
import { createAgentMediaGeneration } from '../../src/application/agent-media-generation.js';
import { validateGeneratedImageRequest } from '../../src/electron/generated-images-ipc.js';

test('会話計画は画面の値を補い明示した項目を優先して検証する', async () => {
  const items = [
    { name: '画像', request: { type: 'image', settings: { prompt: 'Harbor', width: 512 } } },
    { name: '動画', request: { type: 'video', settings: { prompt: 'Moving water', frames: 17 } },
      bindings: [{ field: 'video.image', from: 0 }] }
  ];
  const agent = createAgentMediaGeneration({ validateImage: validateGeneratedImageRequest, getConfig: () => ({}),
    complete: async () => ({ choices: [{ message: { content: JSON.stringify({ items }) } }] }), execute: async () => {} });
  const mediaSettings = { image: { modelId: 'sdxl-base-1', width: 768, height: 512, steps: 30, cfg: 6, seed: 7, negative: '' },
    video: { modelId: 'wan22-ti2v-5b', width: 768, height: 512, frames: 33, steps: 20, cfg: 5, seed: 123, negative: '' } };
  const plan = await agent.proposePlan('画像を作って動画にして', { mediaSettings });
  assert.equal(plan[0].request.settings.width, 512);
  assert.equal(plan[0].request.settings.height, 512);
  assert.equal(plan[0].request.settings.steps, 30);
  assert.equal(plan[1].request.settings.frames, 17);
  assert.equal(plan[1].request.settings.width, 768);
  assert.deepEqual(plan[1].bindings, [{ field: 'video.image', from: 0 }]);
  items[1].request.settings.width = 513;
  await assert.rejects(agent.proposePlan('動画', { mediaSettings }));
});

test('音声生成と編集の計画は継承後に既存の検証を通す', async () => {
  const ref = (kind, prefix) => ({ kind, id: prefix + '2345678-1234-4234-8234-123456789abc', sha256: 'a'.repeat(64) });
  const audio = ref('audio', '1'), video = ref('video', '2'), image = ref('image', '3');
  const items = [
    { name: '曲', request: { type: 'music', settings: { music: { prompt: 'Calm', loop: false } } } },
    { name: '声', request: { type: 'speech', settings: { segments: [{ text: 'こんにちは', settings: { speed: 1.5 } }] } } },
    { name: '音', request: { type: 'effect', settings: { volume: 0 } } },
    { name: '編集', request: { type: 'video-edit', settings: { source: video, edit: { start: 1, end: 3 } } } },
    { name: '合成', request: { type: 'composition', settings: { scenes: [{ source: image }], audio: [{ source: audio, start: 0 }] } } },
    { name: '混合', request: { type: 'audio-mix', settings: { tracks: [{ source: audio }] } } },
    { name: '分離', request: { type: 'audio-separation', settings: { source: audio, stem: 'center' } } }
  ];
  const agent = createAgentMediaGeneration({ validateImage: validateGeneratedImageRequest, getConfig: () => ({}),
    getAssets: async () => ({ references: [audio, video, image] }), execute: async () => {},
    complete: async () => ({ choices: [{ message: { content: JSON.stringify({ items }) } }] }) });
  const mediaSettings = { music: { music: { duration: 20, bpm: 90, key: 60, mode: 'major', style: 'ambient', seed: 1, volume: 0.5, loop: true }, part: 'mix' },
    speech: { segment: { speaker: 2, pauseMs: 100, backend: 'voicevox', settings: { speed: 1, pitch: 0.1, intonation: 1, volume: 1 } },
      processing: { normalize: true } }, effect: { kind: 'noise', durationMs: 2000, volume: 0.5, seed: 1, loop: false },
    'video-edit': { speed: 0.25, fps: 30 }, composition: { width: 1280, height: 720, sceneDuration: 5, audioGain: 0.5 },
    'audio-mix': { normalize: false, gain: 0.8 } };
  const plan = await agent.proposePlan('素材を使って生成と編集', { mediaSettings });
  assert.equal(plan[0].request.settings.music.loop, false);
  assert.equal(plan[1].request.settings.segments[0].settings.speed, 1.5);
  assert.equal(plan[1].request.settings.segments[0].settings.pitch, 0.1);
  assert.equal(plan[2].request.settings.volume, 0);
  assert.equal(plan[3].request.settings.edit.speed, 0.25);
  assert.equal(plan[3].request.settings.edit.fps, 30);
  assert.equal(plan[4].request.settings.scenes[0].duration, 5);
  assert.equal(plan[5].request.settings.tracks[0].gain, 0.8);
  assert.equal(plan[6].request.settings.stem, 'center');
});
