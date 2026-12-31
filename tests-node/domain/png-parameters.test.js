import test from 'node:test';
import assert from 'node:assert/strict';
import { parsePngParameters } from '../../src/domain/png-parameters.js';

test('PNG の生成条件から検証済みの基本設定だけを読む', () => {
  const result = parsePngParameters('A scene\nNegative prompt: blur\nSteps: 20, Sampler: Euler, Schedule type: normal, CFG scale: 6, Seed: 42, Size: 512x512');
  assert.equal(result.prompt, 'A scene');
  assert.equal(result.negative, 'blur');
  assert.equal(result.width, 512);
  assert.deepEqual(result.sampling, { sampler: 'euler', scheduler: 'normal' });
  assert.equal(parsePngParameters('Steps: 999, Size: 512x512'), null);
  assert.equal(parsePngParameters(null), null);
});
