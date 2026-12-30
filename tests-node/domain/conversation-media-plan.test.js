import test from 'node:test';
import assert from 'node:assert/strict';
import { validateConversationMediaPlan, resolveConversationMediaItem } from '../../src/domain/conversation-media-plan.js';
import { validateAgentMediaRequest } from '../../src/domain/agent-media-request.js';
import { validateGeneratedImageRequest } from '../../src/electron/generated-images-ipc.js';

const validate = request => validateAgentMediaRequest(request, { validateImage: validateGeneratedImageRequest });
const ref = (kind, n) => ({ kind, id: '12345678-1234-4234-8234-' + String(n).padStart(12, '0'), sha256: 'a'.repeat(64) });
const image = { modelId: 'sdxl-base-1', prompt: 'portrait', negative: '', width: 512, height: 512, steps: 20, cfg: 7, seed: 1 };
const video = { prompt: 'walking', negative: '', width: 512, height: 320, frames: 17, steps: 8, cfg: 3, seed: 2 };
const item = (type, settings, extra = {}) => ({ name: type, request: { type, settings }, ...extra });
const plan = (items, assets = {}, visual = []) => validateConversationMediaPlan({ items }, { validate, assets, visual });

test('画像編集、制御、後続動画の参照を検証して解決する', () => {
  const source = ref('image', 1);
  const pose = [{ nose: [0.5, 0.2], neck: [0.5, 0.3], rightShoulder: [0.4, 0.3] }];
  const items = plan([
    item('image', { ...image, parentId: source.id, edit: { mode: 'reference', denoise: 0.5 },
      control: { id: 'controlnet-openpose-sdxl', strength: 1, start: 0, end: 1 },
      loras: [{ id: 'pixel-art-xl', strength: 0.5 }, { id: 'second-lora', strength: 0.3 }] }, { pose }),
    item('video', video, { bindings: [{ field: 'video.image', from: 0 }] })
  ], { references: [source] });
  const generated = ref('image', 2), skeleton = ref('image', 3);
  assert.equal(resolveConversationMediaItem(items[0], [], [], skeleton).settings.control.imageId, skeleton.id);
  assert.deepEqual(resolveConversationMediaItem(items[1], [generated]).settings.image, generated);
  assert.throws(() => resolveConversationMediaItem(items[1], [ref('audio', 4)]));
});

test('未提示の素材、前方参照、種類違いと重複指定を拒否する', () => {
  const unknown = '12345678-1234-4234-8234-123456789abc';
  assert.throws(() => plan([item('image', { ...image, parentId: unknown, edit: { mode: 'reference', denoise: 0.5 } })]));
  assert.throws(() => plan([item('video', video, { bindings: [{ field: 'video.image', from: 0 }] })]));
  assert.throws(() => plan([item('effect', { kind: 'tone', durationMs: 500, volume: 0.2, seed: 1, loop: false }),
    item('video', video, { bindings: [{ field: 'video.image', from: 0 }] })]));
  assert.throws(() => plan([item('video', { ...video, image: ref('image', 1) },
    { bindings: [{ field: 'video.image', visual: 0 }] })], {}, [{ kind: 'background' }]));
});

test('音声混合、映像合成、品質評価の条件を検証する', () => {
  const audio = ref('audio', 1), visual = ref('image', 2);
  const items = plan([
    item('audio-mix', { normalize: true, tracks: [{ source: audio, offsetMs: 0, gain: 1 }] }),
    item('composition', { width: 640, height: 360, scenes: [{ source: visual, duration: 2 }],
      audio: [{ start: 0, gain: 1 }] }, { bindings: [{ field: 'composition.audio.0.source', from: 0 }] })
  ], { references: [audio, visual] });
  assert.equal(resolveConversationMediaItem(items[1], [audio]).settings.audio[0].source.id, audio.id);
  assert.doesNotThrow(() => plan([item('image', image, { quality: { maxAttempts: 2, maxElapsedMs: 30000 } })]));
  assert.throws(() => plan([item('image', image, { quality: { maxAttempts: 100, maxElapsedMs: 30000 } })]));
  assert.doesNotThrow(() => plan([item('video-edit', { source: ref('video', 5), edit: { fps: 30 } })],
    { references: [ref('video', 5)] }));
  assert.doesNotThrow(() => plan([item('audio-separation', { source: audio, stem: 'harmonic' })], { references: [audio] }));
});
