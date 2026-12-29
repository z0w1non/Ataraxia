import test from 'node:test';
import assert from 'node:assert/strict';
import { readAudioGalleryRecipe } from '../../src/domain/audio-gallery-recipe.js';

test('音素材の条件は検査できる場合だけ再構成する', () => {
  const base = { kind: 'audio', label: 'sample', source: 'effect', settings: { kind: 'tone', durationMs: 1000, volume: 0.5, seed: 1, loop: false } };
  assert.deepEqual(readAudioGalleryRecipe(base), { kind: 'effect', settings: base.settings });
  assert.equal(readAudioGalleryRecipe({ ...base, settings: { ...base.settings, durationMs: -1 } }), null);
  const speech = { ...base, source: 'speech', prompt: 'onetwo', settings: {
    segments: JSON.stringify([{ length: 3, speaker: 1, pauseMs: 0, settings: { speed: 1 } },
      { length: 3, speaker: 2, pauseMs: 100, settings: {}, morph: { target: 3, rate: 0.4 } }]), processing: '{"normalize":true}' } };
  assert.deepEqual(readAudioGalleryRecipe(speech).segments.map(item => item.text), ['one', 'two']);
  assert.deepEqual(readAudioGalleryRecipe(speech).segments[1].morph, { target: 3, rate: 0.4 });
  assert.equal(readAudioGalleryRecipe({ ...speech, prompt: 'one' }), null);
  const windows = { ...speech, prompt: 'one', settings: { ...speech.settings,
    segments: JSON.stringify([{ length: 3, speaker: 1, pauseMs: 0, settings: {}, backend: 'windows' }]) } };
  assert.equal(readAudioGalleryRecipe(windows).segments[0].backend, 'windows');
  const source = { kind: 'audio', id: '12345678-1234-4234-8234-123456789abc', sha256: 'a'.repeat(64) };
  const mix = { ...base, source: 'mix', parents: [source], settings: { normalize: true,
    tracks: JSON.stringify([{ source, offsetMs: 5, gain: 1, loopMs: null }]) } };
  assert.equal(readAudioGalleryRecipe(mix).kind, 'mix');
  assert.equal(readAudioGalleryRecipe({ ...mix, parents: [] }), null);
});

test('楽曲パートの再利用は既知のパートだけを保持する', () => {
  const music = { prompt: 'sample', duration: 4, bpm: 100, key: 60, mode: 'major', style: 'ambient', seed: 1, volume: 0.5, loop: false };
  const { prompt, ...settings } = music;
  const metadata = { kind: 'music', label: 'sample', source: 'music', prompt, settings: { ...settings, stem: 'bass' } };
  assert.deepEqual(readAudioGalleryRecipe(metadata), { kind: 'music', settings: { ...music, vocal: null }, stem: 'bass' });
  assert.equal(readAudioGalleryRecipe({ ...metadata, settings: { ...settings, stem: 'unknown' } }), null);
});
