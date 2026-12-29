import test from 'node:test';
import assert from 'node:assert/strict';
import { mixPcmWaves } from '../../src/domain/audio-mix.js';
import { separateStereoPcm } from '../../src/domain/audio-stem-separation.js';
import { summarizeAudioWaveform, inspectAudioOutput } from '../../src/domain/audio-waveform.js';

function wave(samples, rate = 8000) {
  const bytes = new Uint8Array(44 + samples.length * 2), view = new DataView(bytes.buffer);
  const put = (offset, text) => bytes.set([...text].map(char => char.charCodeAt(0)), offset);
  put(0, 'RIFF'); view.setUint32(4, bytes.length - 8, true); put(8, 'WAVEfmt '); view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); view.setUint16(22, 1, true); view.setUint32(24, rate, true);
  view.setUint32(28, rate * 2, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true);
  put(36, 'data'); view.setUint32(40, samples.length * 2, true);
  samples.forEach((sample, index) => view.setInt16(44 + index * 2, sample, true));
  return bytes;
}
function samples(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return Array.from({ length: (bytes.length - 44) / 2 }, (_, index) => view.getInt16(44 + index * 2, true));
}

test('出力検査は尺・形式・飽和とループ境界の段差を計測する', () => {
  const bytes = wave([0, 32767, -32768, 8192]);
  const result = inspectAudioOutput(bytes, { loop: true });
  assert.equal(result.format, 'PCM16'); assert.equal(result.rate, 8000); assert.equal(result.channels, 1);
  assert.equal(result.durationMs, 1); assert.equal(result.peak, 1); assert.equal(result.clippedSamples, 2);
  assert.equal(result.seamStep, 0.25); assert.ok(result.rms > 0.7 && result.rms < 0.8);
  assert.equal(inspectAudioOutput(bytes).seamStep, null);
  assert.throws(() => inspectAudioOutput(bytes, { loop: 'yes' }));
  const invalid = bytes.slice(); invalid[0] = 0; assert.throws(() => inspectAudioOutput(invalid));
});

test('音声一覧の波形は区間のピークを保持し不正な WAV を拒否する', () => {
  const source = wave([0, 16384, 0, -32768, 0, 0, 8192, 0]);
  assert.deepEqual(summarizeAudioWaveform(source, 8), [0, 0.5, 0, 1, 0, 0, 0.25, 0]);
  assert.throws(() => summarizeAudioWaveform(source, 7));
  const invalid = source.slice(); invalid[0] = 0;
  assert.throws(() => summarizeAudioWaveform(invalid));
});

test('音素材を指定位置と音量で混合し、ループと正規化を適用する', () => {
  const source = wave([1000, -1000]);
  const output = mixPcmWaves([{ bytes: source, loopMs: 1 }, { bytes: source, offsetMs: 1, gain: 0.5 }]);
  assert.deepEqual(samples(output), [1000, -1000, 1000, -1000, 1000, -1000, 1000, -1000, 500, -500]);
  assert.deepEqual(samples(mixPcmWaves([{ bytes: wave([30000]) }, { bytes: wave([30000]) }], { normalize: true })), [32767]);
  assert.deepEqual(samples(mixPcmWaves([{ bytes: wave([30000]), gain: 2 }])), [32767]);
});

test('音声ループは反復境界を重ね合わせて不連続を抑え、指定尺を保つ', () => {
  const original = [...Array(40).fill(12000), ...Array(40).fill(-12000)];
  const source = wave(original);
  assert.deepEqual(samples(mixPcmWaves([{ bytes: source }])), original);
  const output = samples(mixPcmWaves([{ bytes: source, loopMs: 30 }]));
  assert.equal(output.length, 240);
  assert.ok(output.slice(61, 86).every((value, index) => Math.abs(value - output[index + 60]) < 24000));
  assert.ok(output.every(value => Math.abs(value) <= 12000));
  const stereo = wave(original.flatMap(value => [value, -value])), view = new DataView(stereo.buffer);
  view.setUint16(22, 2, true); view.setUint32(28, 32000, true); view.setUint16(32, 4, true);
  const paired = samples(mixPcmWaves([{ bytes: stereo, loopMs: 30 }]));
  assert.ok(paired.every((value, index) => index % 2 === 0 || value === -paired[index - 1]));
});

test('不正な音素材・形式の違い・過大な処理を拒否する', () => {
  assert.throws(() => mixPcmWaves([]));
  assert.throws(() => mixPcmWaves([{ bytes: wave([1]), gain: -1 }]));
  assert.throws(() => mixPcmWaves([{ bytes: wave([1]) }, { bytes: wave([1], 16000) }]));
  assert.throws(() => mixPcmWaves(Array.from({ length: 32 }, () => ({ bytes: wave([1]), loopMs: 600000 }))));
  const invalid = wave([1]); invalid[0] = 0;
  assert.throws(() => mixPcmWaves([{ bytes: invalid }]));
});

test('ステレオ中央と左右差は極値を含め元の PCM に合成できる', () => {
  const source = wave([1000, -500, -32768, 32767, 32767, -32768, 1200, 800]);
  const view = new DataView(source.buffer);
  view.setUint16(22, 2, true); view.setUint32(28, 32000, true); view.setUint16(32, 4, true);
  const center = separateStereoPcm(source, 'center'), side = separateStereoPcm(source, 'side');
  assert.deepEqual(samples(center), [250, 250, 0, 0, 0, 0, 1000, 1000]);
  assert.deepEqual(samples(side), [750, -750, -32768, 32767, 32767, -32768, 200, -200]);
  assert.deepEqual(samples(center).map((value, index) => value + samples(side)[index]), samples(source));
  assert.throws(() => separateStereoPcm(wave([1]), 'center'));
  assert.throws(() => separateStereoPcm(source, 'unknown'));
  const invalid = source.slice(); invalid[0] = 0;
  assert.throws(() => separateStereoPcm(invalid, 'side'));
});

test('持続音と打音はステレオ位置と尺を保ち元の PCM に再合成できる', () => {
  const length = 8192, input = [];
  for (let i = 0; i < length; i++) {
    const tone = Math.round(6000 * Math.sin(2 * Math.PI * 440 * i / 8000));
    const hit = i === 4096 ? 16000 : 0;
    input.push(tone + hit, Math.round(tone * 0.5) + hit);
  }
  const source = wave(input), view = new DataView(source.buffer);
  view.setUint16(22, 2, true); view.setUint32(28, 32000, true); view.setUint16(32, 4, true);
  const harmonic = separateStereoPcm(source, 'harmonic'), percussive = separateStereoPcm(source, 'percussive');
  const h = samples(harmonic), p = samples(percussive);
  assert.equal(harmonic.length, source.length);
  assert.equal(new DataView(harmonic.buffer).getUint32(24, true), 8000);
  assert.deepEqual(h.map((value, i) => value + p[i]), input);
  assert.ok(h.reduce((sum, value) => sum + value ** 2, 0) > p.reduce((sum, value) => sum + value ** 2, 0));
  assert.ok(Math.abs(p[8192]) > 1000);
  assert.ok(h.some((value, i) => i % 2 === 0 && Math.abs(value - 2 * h[i + 1]) < 5));
});

test('スペクトル分離は短い入力と無音を扱い、不正な形式を拒否する', () => {
  for (const input of [[0, 0], [-32768, 32767], [100, -100, 0, 0]]) {
    const source = wave(input), view = new DataView(source.buffer);
    view.setUint16(22, 2, true); view.setUint32(28, 32000, true); view.setUint16(32, 4, true);
    const h = samples(separateStereoPcm(source, 'harmonic')), p = samples(separateStereoPcm(source, 'percussive'));
    assert.deepEqual(h.map((value, i) => value + p[i]), input);
  }
  assert.throws(() => separateStereoPcm(wave([1]), 'harmonic'));
});
