import test from 'node:test';
import assert from 'node:assert/strict';
import { draftStoryboardScenes } from '../../src/domain/manuscript-storyboard.js';

test('原稿を順序と総時間を保って未割当の場面に分ける', () => {
  const scenes = draftStoryboardScenes({ text: '映像：朝の港\nナレーション：船が出ます。\n\n夕方の帰港。', seconds: 30, speaker: 3 });
  assert.deepEqual(scenes, [
    { source: null, start: 0, duration: 15, description: '朝の港', narration: { text: '船が出ます。', speaker: 3 } },
    { source: null, start: 0, duration: 15, description: '夕方の帰港。', narration: { text: '夕方の帰港。', speaker: 3 } }
  ]);
  const thirds = draftStoryboardScenes({ text: 'a\n\nb\n\nc', seconds: 1, speaker: 0 });
  assert.equal(Math.round(thirds.reduce((sum, scene) => sum + scene.duration, 0) * 1000), 1000);
  assert.throws(() => draftStoryboardScenes({ text: 'a\n\nb', seconds: 0.04, speaker: 0 }));
  assert.throws(() => draftStoryboardScenes({ text: 'a', seconds: 30, speaker: -1 }));
  assert.throws(() => draftStoryboardScenes({ text: Array(7).fill('a').join('\n\n'), seconds: 30, speaker: 0 }));
});

test('原稿のWindows話者指定を各場面の音声エンジンへ引き継ぐ', () => {
  const input = { text: '最初の文。\n\n次の文。', seconds: 12, speaker: 123, backend: 'windows' };
  const scenes = draftStoryboardScenes(input);
  assert.deepEqual(scenes.map(scene => scene.narration.backend), ['windows', 'windows']);
  assert.deepEqual(scenes.map(scene => scene.narration.speaker), [123, 123]);
  assert.throws(() => draftStoryboardScenes({ ...input, backend: 'unknown' }));
});
