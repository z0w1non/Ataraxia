import test from 'node:test';
import assert from 'node:assert/strict';
import { createSoundEffectGeneration } from '../../src/application/sound-effect-generation.js';

test('効果音生成は検証済みWAVだけを保存し取消後は保存しない', async () => {
  let writes = 0;
  const generate = createSoundEffectGeneration({ save: bytes => { writes++; assert.equal(bytes[0], 82); return 'effect.wav'; } });
  const settings = { kind: 'tone', durationMs: 100, volume: 0.5, seed: 1, loop: false };
  assert.equal(await generate(settings), 'effect.wav');
  const controller = new AbortController(); controller.abort();
  await assert.rejects(generate(settings, { signal: controller.signal }));
  await assert.rejects(generate({ ...settings, durationMs: -1 }));
  assert.equal(writes, 1);
});
