import test from 'node:test';
import assert from 'node:assert/strict';
import { separateReferencePcm } from '../../src/domain/audio-reference-separation.js';

function wave(tones, rate = 24000) {
  const frames = 12000, bytes = new Uint8Array(44 + frames * 4), view = new DataView(bytes.buffer);
  const tag = (offset, text) => bytes.set([...text].map(char => char.charCodeAt(0)), offset);
  tag(0, 'RIFF'); view.setUint32(4, bytes.length - 8, true); tag(8, 'WAVEfmt '); view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); view.setUint16(22, 2, true); view.setUint32(24, rate, true);
  view.setUint32(28, rate * 4, true); view.setUint16(32, 4, true); view.setUint16(34, 16, true);
  tag(36, 'data'); view.setUint32(40, frames * 4, true);
  for (let i = 0; i < frames; i++) {
    const value = Math.round(tones.reduce((sum, [frequency, amplitude]) => sum + amplitude * Math.sin(2 * Math.PI * frequency * i / rate), 0));
    view.setInt16(44 + i * 4, value, true); view.setInt16(46 + i * 4, value, true);
  }
  return bytes;
}
function finish(steps) { let result; do { result = steps.next(); } while (!result.done); return result.value; }
function amplitude(bytes, frequency) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let sin = 0, cos = 0;
  for (let i = 1024; i < 11000; i++) {
    const sample = view.getInt16(44 + i * 4, true), phase = 2 * Math.PI * frequency * i / 24000;
    sin += sample * Math.sin(phase); cos += sample * Math.cos(phase);
  }
  return Math.hypot(sin, cos);
}
test('参照スペクトルで混合音を分離し、残差との和が元の PCM に一致する', () => {
  const target = 468.75, other = 1171.875;
  const mix = wave([[target, 7000], [other, 7000]]), reference = wave([[target, 7000]]);
  const extracted = finish(separateReferencePcm(mix, reference, 'reference'));
  const residual = finish(separateReferencePcm(mix, reference, 'residual'));
  assert.ok(amplitude(extracted, target) > 10 * amplitude(extracted, other));
  assert.ok(amplitude(residual, other) > 10 * amplitude(residual, target));
  const views = [mix, extracted, residual].map(bytes => new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength));
  for (let offset = 44; offset < mix.length; offset += 2) {
    assert.equal(views[1].getInt16(offset, true) + views[2].getInt16(offset, true), views[0].getInt16(offset, true));
  }
  assert.throws(() => finish(separateReferencePcm(mix, wave([[target, 1]], 48000), 'reference')), /rates/u);
  assert.throws(() => finish(separateReferencePcm(mix, wave([]), 'reference')), /Silent/u);
});

test('競合参照を使って似た音色の混合から対象の成分を抽出する', () => {
  const a = 468.75, b = 1171.875;
  const target = wave([[a, 5000], [b, 3000]]);
  const competing = wave([[a, 3000], [b, 5000]]);
  const mix = wave([[a, 11000], [b, 13000]]);
  const extracted = finish(separateReferencePcm(mix, target, 'reference', competing));
  const residual = finish(separateReferencePcm(mix, target, 'residual', competing));
  const ratio = amplitude(extracted, a) / amplitude(extracted, b);
  assert.ok(Math.abs(ratio - 5 / 3) < 0.12, `target ratio ${ratio}`);
  const views = [mix, extracted, residual].map(bytes => new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength));
  for (let offset = 44; offset < mix.length; offset += 2) {
    assert.equal(views[1].getInt16(offset, true) + views[2].getInt16(offset, true), views[0].getInt16(offset, true));
  }
  assert.throws(() => finish(separateReferencePcm(mix, target, 'reference', target)), /indistinguishable/u);
  assert.throws(() => finish(separateReferencePcm(mix, target, 'reference', wave([[a, 1]], 48000))), /rates/u);
});
