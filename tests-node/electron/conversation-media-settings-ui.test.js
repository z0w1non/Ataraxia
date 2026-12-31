import test from 'node:test';
import assert from 'node:assert/strict';
import { readConversationMediaSettings } from '../../src/electron/conversation-media-settings-ui.js';
import { readOtherConversationMediaSettings } from '../../src/electron/conversation-other-media-settings-ui.js';

test('送信時の専用画面の数値と LTX 選択を取得する', () => {
  const fields = { 'generated-image-width': { value: '512', validity: { valid: true } },
    'video-generation-model': { value: '' }, 'video-generation-frames': { value: '33', validity: { valid: true } },
    'generated-image-negative': { value: '' } };
  assert.deepEqual(readConversationMediaSettings({ getElementById: id => fields[id] }),
    { image: { width: 512, negative: '' }, video: { modelId: null, frames: 33 } });
});

test('音声と編集の画面設定から本文と素材を除いて取得する', () => {
  const fields = { 'music-duration': { value: '24' }, 'music-bpm': { value: '90' }, 'music-loop': { checked: false },
    'sound-effect-kind': { value: 'noise' }, 'sound-effect-volume': { value: '0' },
    'video-edit-speed': { value: '2' }, 'video-edit-use-scale': { checked: false },
    'audio-mix-normalize': { checked: false }, 'media-composition-plan': { value: '{"width":1280,"height":720,"scenes":[]}' },
    'media-composition-duration': { value: '5' } };
  const result = readOtherConversationMediaSettings({ getElementById: id => fields[id] });
  assert.deepEqual(result.music.music, { duration: 24, bpm: 90, loop: false });
  assert.deepEqual(result.effect, { kind: 'noise', volume: 0 });
  assert.deepEqual(result['video-edit'], { speed: 2 });
  assert.deepEqual(result.composition, { width: 1280, height: 720, sceneDuration: 5 });
  assert.deepEqual(result['audio-mix'], { normalize: false, gain: 1 });
});
