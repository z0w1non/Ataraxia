import test from 'node:test';
import assert from 'node:assert/strict';
import { synthesizeSoundEffect } from '../../src/domain/sound-effect.js';

test('効果音は上限内の再現可能なPCM WAVを生成し不正な条件を拒否する', () => {
  const settings = { kind: 'noise', durationMs: 500, volume: 0.5, seed: 42, loop: true };
  const bytes = synthesizeSoundEffect(settings);
  const view = new DataView(bytes.buffer);
  assert.equal(String.fromCharCode(...bytes.subarray(0, 4)), 'RIFF');
  assert.equal(view.getUint32(24, true), 24000);
  assert.equal(view.getUint32(40, true), 24000);
  assert.deepEqual(bytes, synthesizeSoundEffect(settings));
  assert.notDeepEqual(bytes, synthesizeSoundEffect({ ...settings, seed: 43 }));
  for (const change of [{ durationMs: 30001 }, { volume: 2 }, { kind: 'unknown' }, { seed: -1 }, { command: 'x' }]) {
    assert.throws(() => synthesizeSoundEffect({ ...settings, ...change }));
  }
});

test('音の開始と終了およびループの継ぎ目を検査する', () => {
  for (const kind of ['tone', 'sweep', 'noise']) {
    const settings = { kind, durationMs: 500, volume: 0.7, seed: 8, loop: false };
    const samples = bytes => new DataView(bytes.buffer, bytes.byteOffset + 44, bytes.byteLength - 44);
    const view = samples(synthesizeSoundEffect(settings));
    assert.equal(view.getInt16(0, true), 0);
    assert.equal(view.getInt16(view.byteLength - 2, true), 0);
    const loop = samples(synthesizeSoundEffect({ ...settings, loop: true }));
    // 周波数変化の最終サンプルは最大1100 Hzの通常の傾きを持つ。
    assert.ok(Math.abs(loop.getInt16(0, true) - loop.getInt16(loop.byteLength - 2, true)) < 8000);
  }
});
