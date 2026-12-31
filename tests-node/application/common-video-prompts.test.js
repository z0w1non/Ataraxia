import test from 'node:test';
import assert from 'node:assert/strict';
import { createComfyVideoGeneration } from '../../src/application/comfy-video-generation.js';

test('動画生成はバックエンドへ合成済み条件を渡す', async () => {
  let received;
  const noop = async () => {};
  const generate = createComfyVideoGeneration({ stageReference: noop, readImage: noop, save: noop, createId: () => 'id',
    frames: { begin: noop, add: noop, finish: noop, release: noop },
    getCommonPrompts: () => ({ positive: 'detail', negative: 'blur' }),
    withBackend: async settings => { received = settings; throw new Error('test boundary'); } });
  await assert.rejects(generate({ prompt: 'lake', negative: 'people', width: 512, height: 320,
    frames: 17, steps: 8, seed: 1, cfg: 3, promptPolicy: { negative: { mode: 'off', reason: '省略を指定' } }
  }), /test boundary/u);
  assert.equal(received.prompt, 'lake, detail');
  assert.equal(received.negative, 'people');
  assert.equal(received.promptPolicy, undefined);
});
