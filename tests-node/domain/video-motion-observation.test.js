import test from 'node:test';
import assert from 'node:assert/strict';
import { observeVideoFrameChanges } from '../../src/domain/video-motion-observation.js';

test('輝度変化は三つの固定標本から算出し欠測を区別する', () => {
  const samples = [0, 128, 255].map(value => Buffer.alloc(4096, value));
  assert.deepEqual(observeVideoFrameChanges(samples), { status: 'observed', differences: [0.502, 0.498] });
  assert.equal(observeVideoFrameChanges([samples[0], null, samples[2]]).status, 'indeterminate');
});
