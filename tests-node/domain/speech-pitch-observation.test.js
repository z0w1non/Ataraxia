import test from 'node:test';
import assert from 'node:assert/strict';
import { observeSpeechPitch } from '../../src/domain/speech-pitch-observation.js';

function signal(frequency) {
  const rate = 24000, frames = rate * 2, view = new DataView(new ArrayBuffer(44 + frames * 2));
  view.setUint16(22, 1, true); view.setUint32(24, rate, true);
  for (let i = 0; i < frames; i++) view.setInt16(44 + i * 2, Math.round(4000 * Math.sin(2 * Math.PI * frequency(i, rate) * i / rate)), true);
  return view;
}

test('音高の周期と変動を観測し、無信号では推定しない', () => {
  const steady = observeSpeechPitch(signal(() => 200));
  assert.ok(Math.abs(steady.medianHz - 200) <= 3); assert.ok(steady.rangeSemitones < 0.2);
  const varied = observeSpeechPitch(signal((i, rate) => i < rate ? 100 : 200));
  assert.ok(varied.rangeSemitones >= 11 && varied.rangeSemitones <= 13);
  assert.equal(observeSpeechPitch(signal(() => 0)), null);
});
