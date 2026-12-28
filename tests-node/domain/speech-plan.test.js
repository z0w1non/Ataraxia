import test from 'node:test';
import assert from 'node:assert/strict';
import { joinSpeechWaves, processSpeechWave, splitSpeechPlan, validateSpeechPlan } from '../../src/domain/speech-plan.js';

function wave(rate = 24000, channels = 1) {
  const bytes = new Uint8Array(44 + channels * 4), view = new DataView(bytes.buffer);
  const put = (offset, text) => bytes.set([...text].map(c => c.charCodeAt(0)), offset);
  put(0, 'RIFF'); view.setUint32(4, bytes.length - 8, true); put(8, 'WAVEfmt '); view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); view.setUint16(22, channels, true); view.setUint32(24, rate, true);
  view.setUint32(28, rate * channels * 2, true); view.setUint16(32, channels * 2, true); view.setUint16(34, 16, true);
  put(36, 'data'); view.setUint32(40, channels * 4, true); bytes.fill(7, 44);
  return bytes;
}

test('音声計画は話者・調整値・長さを検証し、PCMと無音を連結する', () => {
  assert.equal(validateSpeechPlan([{ text: '  読み上げ ', speaker: 1 }])[0].text, '読み上げ');
  for (const segment of [{ text: '', speaker: 1 }, { text: 'a', speaker: -1 },
    { text: 'a', speaker: 1, settings: { speed: 9 } }, { text: 'a', speaker: 1, pauseMs: -1 }]) {
    assert.throws(() => validateSpeechPlan([segment]));
  }
  const result = joinSpeechWaves([{ bytes: wave(), pauseMs: 10 }, { bytes: wave(), pauseMs: 0 }]);
  assert.equal(result.length, 44 + 4 + 480 + 4);
  assert.ok(result.subarray(48, 528).every(byte => byte === 0));
  assert.throws(() => joinSpeechWaves([{ bytes: wave(), pauseMs: 0 }, { bytes: wave(48000), pauseMs: 0 }]), /differ/u);
  const corrupt = wave(); corrupt[4] = 0;
  assert.throws(() => joinSpeechWaves([{ bytes: corrupt, pauseMs: 0 }]));
});

test('音声後処理は無音の端とピークを調整し、不正な指定を拒否する', () => {
  const input = wave(), view = new DataView(input.buffer);
  for (let offset = 44; offset < input.length; offset += 2) view.setInt16(offset, 0, true);
  view.setInt16(46, 10000, true);
  const output = processSpeechWave(input, { trimSilence: true, normalize: true });
  assert.equal(new DataView(output.buffer).getInt16(46, true), 20000);
  const silent = wave(); silent.fill(0, 44);
  assert.throws(() => processSpeechWave(silent, { trimSilence: true }), /audible/u);
  assert.throws(() => processSpeechWave(input, { arbitrary: true }));
  const quiet = wave();
  for (let offset = 44; offset < quiet.length; offset += 2) new DataView(quiet.buffer).setInt16(offset, 100, true);
  const gated = processSpeechWave(quiet, { noiseGate: true });
  assert.ok(Math.abs(new DataView(gated.buffer).getInt16(46, true)) < 100);
});

test('長文を文末で分割し、話者と最後の間を保持する', () => {
  const first = 'あ'.repeat(1400) + '。', second = 'い'.repeat(1000);
  const plan = splitSpeechPlan([{ text: first + second, speaker: 7, pauseMs: 800, settings: { speed: 1.2 } },
    { text: '次の話者', speaker: 8 }]);
  assert.deepEqual(plan.map(item => [item.text, item.speaker, item.pauseMs]),
    [[first, 7, 0], [second, 7, 800], ['次の話者', 8, 0]]);
  assert.deepEqual(plan[1].settings, { speed: 1.2 });
  const unicode = splitSpeechPlan([{ text: 'a'.repeat(1999) + '😀' + 'b', speaker: 1 }]);
  assert.equal(unicode.map(item => item.text).join(''), 'a'.repeat(1999) + '😀b');
  assert.throws(() => splitSpeechPlan([{ text: 'a'.repeat(20001), speaker: 1 }]));
  assert.throws(() => splitSpeechPlan([{ text: 'a\u0000b', speaker: 1 }]));
});

test('声質変換の指定を分割後も保持し、不正な組と割合を拒否する', () => {
  const morph = { target: 9, rate: 0.25 };
  const segments = splitSpeechPlan([{ text: 'あ'.repeat(2100), speaker: 7, morph }]);
  assert.equal(segments.length, 2);
  assert.deepEqual(segments.map(segment => segment.morph), [morph, morph]);
  for (const invalid of [{ target: 7, rate: 0.5 }, { target: 9, rate: NaN }, { target: 9, rate: -1 }]) {
    assert.throws(() => validateSpeechPlan([{ text: '合成', speaker: 7, morph: invalid }]));
  }
});

test('Windows音声は分割後もエンジンを保持し非対応設定と混在を拒否する', () => {
  const segment = { text: 'あ'.repeat(2100), speaker: 10, backend: 'windows', settings: { speed: 1.2 } };
  assert.deepEqual(splitSpeechPlan([segment]).map(item => item.backend), ['windows', 'windows']);
  assert.throws(() => validateSpeechPlan([{ ...segment, text: 'a', settings: { pitch: 0.1 } }]));
  assert.throws(() => validateSpeechPlan([{ ...segment, text: 'a', morph: { target: 20, rate: 0.5 } }]));
  assert.throws(() => validateSpeechPlan([{ ...segment, text: 'a' }, { text: 'b', speaker: 1 }]));
});
