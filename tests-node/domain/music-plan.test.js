import test from 'node:test';
import assert from 'node:assert/strict';
import { createMusicPlan, renderMusicStems, resolveMusicArrangement } from '../../src/domain/music-plan.js';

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

test('楽曲の説明は明示した調性とテンポを保持して密度と拍の配置に反映する', () => {
  const quiet = createMusicPlan({ ...settings, prompt: '静かで穏やか', style: 'electronic' });
  const active = createMusicPlan({ ...settings, prompt: 'energetic offbeat', style: 'electronic' });
  assert.deepEqual(quiet.arrangement, { density: 'sparse', pulse: 'default' });
  assert.deepEqual(active.arrangement, { density: 'active', pulse: 'syncopated' });
  assert.equal(active.bpm, settings.bpm); assert.equal(active.mode, settings.mode); assert.equal(active.key, settings.key);
  assert.ok(active.notes.filter(note => note.stem === 'melody').length > quiet.notes.filter(note => note.stem === 'melody').length);
  assert.deepEqual(resolveMusicArrangement('quiet and energetic'), { density: 'default', pulse: 'default' });
  assert.deepEqual(resolveMusicArrangement('not quiet'), { density: 'default', pulse: 'default' });
  assert.deepEqual(active, createMusicPlan({ ...settings, prompt: 'energetic offbeat', style: 'electronic' }));
});
