import test from 'node:test';
import assert from 'node:assert/strict';
import { inheritConversationMediaSettings, validateConversationMediaSettings } from '../../src/domain/conversation-media-settings.js';
import { inheritOtherMediaSettings } from '../../src/domain/conversation-other-media-settings.js';

test('画像と動画を独立して継承し、明示された項目だけ上書きする', () => {
  const defaults = validateConversationMediaSettings({ image: { modelId: 'sdxl-base-1', width: 768, height: 512, cfg: 6, seed: 42, negative: 'blur' },
    video: { modelId: 'wan22-ti2v-5b', width: 768, height: 512, frames: 33 } });
  assert.deepEqual(inheritConversationMediaSettings('image', { width: 512, height: 768, cfg: 0, negative: '' }, defaults),
    { modelId: 'sdxl-base-1', width: 512, height: 768, cfg: 0, seed: 42, negative: '' });
  assert.equal(inheritConversationMediaSettings('video', { frames: 17 }, defaults).width, 768);
  assert.equal(defaults.image.width, 768);
  assert.throws(() => validateConversationMediaSettings({ video: { width: 513 } }));
  assert.throws(() => validateConversationMediaSettings({ image: { prompt: 'unexpected' } }));
});

test('音声と編集は項目ごとに継承し素材と明示値を保持する', () => {
  const defaults = validateConversationMediaSettings({
    music: { music: { duration: 20, bpm: 90, loop: true }, part: 'mix' },
    speech: { segment: { backend: 'voicevox', speaker: 3, pauseMs: 100, settings: { speed: 1.2, pitch: 0.1 } },
      processing: { normalize: true } },
    effect: { kind: 'noise', durationMs: 2000, volume: 0.5, seed: 1, loop: true },
    'video-edit': { speed: 2, scale: { width: 1280, height: 720 } },
    composition: { width: 1280, height: 720, sceneDuration: 5, audioGain: 0.5 },
    'audio-mix': { normalize: true, gain: 0.8 }
  });
  assert.deepEqual(inheritOtherMediaSettings('music', { music: { prompt: 'calm', loop: false } }, defaults.music),
    { music: { duration: 20, bpm: 90, loop: false, prompt: 'calm' }, part: 'mix' });
  assert.deepEqual(inheritOtherMediaSettings('speech', { segments: [{ text: 'Hi', settings: { speed: 1 } }],
    processing: { normalize: false } }, defaults.speech), { segments: [{ backend: 'voicevox', speaker: 3, pauseMs: 100,
    text: 'Hi', settings: { speed: 1, pitch: 0.1 } }], processing: { normalize: false } });
  assert.equal(inheritOtherMediaSettings('effect', { volume: 0, loop: false }, defaults.effect).volume, 0);
  assert.deepEqual(inheritOtherMediaSettings('video-edit', { source: 'ref', edit: { start: 2 } }, defaults['video-edit']).edit,
    { speed: 2, scale: { width: 1280, height: 720 }, start: 2 });
  assert.deepEqual(inheritOtherMediaSettings('composition', { scenes: [{ source: 'ref' }], audio: [{ source: 'sound', gain: 0 }] }, defaults.composition),
    { width: 1280, height: 720, scenes: [{ source: 'ref', duration: 5 }], audio: [{ source: 'sound', gain: 0 }] });
  assert.deepEqual(inheritOtherMediaSettings('audio-mix', { tracks: [{ source: 'ref' }], normalize: false }, defaults['audio-mix']),
    { tracks: [{ source: 'ref', gain: 0.8 }], normalize: false });
  assert.throws(() => validateConversationMediaSettings({ speech: { segment: { text: 'private' } } }));
  assert.equal(defaults.speech.processing.normalize, true);
});

