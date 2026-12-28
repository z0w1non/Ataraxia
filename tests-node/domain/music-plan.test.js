import test from 'node:test';
import assert from 'node:assert/strict';
import { createMusicPlan, renderMusicStems } from '../../src/domain/music-plan.js';

const settings = { prompt: 'synthetic ambient', duration: 4, bpm: 100, key: 60, mode: 'minor',
  style: 'ambient', seed: 42, volume: 0.5, loop: true };
test('楽曲条件から再現可能な音符と独立パートを生成する', () => {
  const plan = createMusicPlan(settings);
  assert.deepEqual(plan, createMusicPlan(settings));
  assert.ok(plan.notes.some(n => n.stem === 'bass'));
  const output = renderMusicStems(settings);
  assert.deepEqual(Object.keys(output.stems), ['harmony', 'bass', 'melody']);
  assert.equal(output.mix.length, 44 + 4 * 24000 * 2);
  assert.equal(String.fromCharCode(...output.mix.slice(0, 4)), 'RIFF');
  assert.deepEqual(output.mix, renderMusicStems(settings).mix);
  assert.notDeepEqual(output.mix, renderMusicStems({ ...settings, seed: 43 }).mix);
  assert.throws(() => createMusicPlan({ ...settings, duration: 61 }));
  assert.throws(() => createMusicPlan({ ...settings, style: 'unknown' }));
});
