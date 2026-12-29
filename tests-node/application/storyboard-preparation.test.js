import test from 'node:test';
import assert from 'node:assert/strict';
import { createStoryboardPreparation } from '../../src/application/storyboard-preparation.js';
import { validateStoryboard } from '../../src/domain/media-storyboard.js';
import { renderMusicStems } from '../../src/domain/music-plan.js';
import { readAudioGalleryRecipe } from '../../src/domain/audio-gallery-recipe.js';

const source = { kind: 'image', id: '12345678-1234-4234-8234-123456789abc', sha256: 'a'.repeat(64) };
const music = { prompt: 'synthetic', duration: 4, bpm: 100, key: 60, mode: 'major', style: 'ambient', seed: 1, volume: 0.4, loop: true };
const script = { width: 640, height: 360, scenes: [{ source, duration: 5, narration: { text: '合成字幕', speaker: 1 } }], music };

test('絵コンテの保存記録は音声の行別条件と楽曲の生成条件を保持する', async () => {
  const bytes = renderMusicStems(music).mix, metadata = [];
  const prepare = createStoryboardPreparation({ verifySource: async () => true,
    speech: async () => ({ bytes }), music: async () => ({ bytes }),
    saveAudio: async (_, value) => { metadata.push(value); return source; },
    readAudio: async () => { throw new Error('Unexpected read.'); } });
  await prepare({ ...script, scenes: [{ source, duration: 9, narration: {
    text: '一行目\n二行目', speaker: 2, backend: 'windows', settings: { speed: 1.2 }
  } }] });
  assert.deepEqual(JSON.parse(metadata[0].settings.segments), [1, 2].map(() => ({
    length: 3, speaker: 2, pauseMs: 0, settings: { speed: 1.2 }, backend: 'windows'
  })));
  const speechRecipe = readAudioGalleryRecipe(metadata[0]);
  assert.deepEqual(speechRecipe?.segments.map(segment => segment.text), ['一行目', '二行目']);
  assert.deepEqual(speechRecipe.processing, {});
  const { prompt, ...settings } = music;
  assert.equal(metadata[1].prompt, prompt);
  assert.deepEqual(metadata[1].settings, settings);
  assert.deepEqual(readAudioGalleryRecipe(metadata[1])?.settings, { ...music, vocal: null });
});

test('絵コンテ生成中の生成元失効で音声を保存しない', async () => {
  let allowed = true, saves = 0;
  const prepare = createStoryboardPreparation({ verifySource: async () => true,
    speech: async () => { allowed = false; return { bytes: renderMusicStems(music).mix }; },
    music: async () => { throw new Error('Unexpected music.'); },
    saveAudio: async () => { saves++; return source; }, readAudio: async () => { throw new Error('Unexpected read.'); } });
  await assert.rejects(prepare(script, { originSession: { project: 'sample', session: 'session-example' },
    authorizeOrigin: async () => allowed }), /origin is not authorized/u);
  assert.equal(saves, 0);
});

test('絵コンテのWindows音声は選択したバックエンドと生成元を保持する', async () => {
  const bytes = renderMusicStems(music).mix;
  let segment, metadata;
  const prepare = createStoryboardPreparation({ verifySource: async () => true,
    speech: async segments => { [segment] = segments; return { bytes }; }, music: async () => ({ bytes }),
    saveAudio: async (_, value) => { metadata = value; return { id: source.id, sha256: source.sha256 }; },
    readAudio: async () => { throw new Error('Unexpected read.'); } });
  const plan = await prepare({ width: 640, height: 360, scenes: [
    { source, duration: 5, narration: { text: 'Synthetic narration', speaker: 1, backend: 'windows' } }
  ] });
  assert.equal(segment.backend, 'windows');
  assert.equal(metadata.modelId, 'Windows SAPI');
  assert.equal(plan.audio.length, 1);
  assert.throws(() => validateStoryboard({ ...script, scenes: [
    { source, duration: 5, narration: { text: 'Synthetic', speaker: 1, backend: 'unknown' } }
  ] }));
});

test('絵コンテは音声生成中の素材権限取消後に保存や楽曲生成を行わない', async () => {
  let allowed = true, saves = 0, musicCalls = 0;
  const prepare = createStoryboardPreparation({ verifySource: async () => allowed,
    speech: async () => { allowed = false; return { bytes: renderMusicStems(music).mix }; },
    music: async () => { musicCalls++; return { bytes: renderMusicStems(music).mix }; },
    saveAudio: async () => { saves++; return source; }, readAudio: async () => { throw new Error('Unexpected read.'); } });
  await assert.rejects(prepare(script), /not authorized/u);
  assert.equal(saves, 0);
  assert.equal(musicCalls, 0);
});

test('絵コンテは素材を照合し、生成済み音声を再利用して字幕と合成条件を作る', async () => {
  const records = new Map(); let calls = 0, allowed = true, serial = 0;
  const bytes = renderMusicStems(music).mix;
  const prepare = createStoryboardPreparation({
    verifySource: async () => allowed, speech: async () => { calls++; return { bytes }; },
    music: async () => { calls++; return { bytes }; },
    saveAudio: async data => {
      const id = '00000000-0000-4000-8000-' + String(++serial).padStart(12, '0'), sha256 = 'b'.repeat(64);
      records.set(id, { bytes: data, sha256 }); return { id, sha256 };
    },
    readAudio: async ref => records.get(ref.id)
  });
  const plan = await prepare(script);
  assert.equal(plan.audio.length, 2); assert.deepEqual(plan.subtitles, [{ start: 0, end: 4, text: '合成字幕' }]);
  const extended = await prepare({ ...script, scenes: [
    { source, duration: 3 }, { source, duration: 9, narration: { text: '合成字幕', speaker: 1 } }
  ] });
  assert.deepEqual(extended.subtitles, [{ start: 3, end: 7, text: '合成字幕' }]);
  await prepare(script); assert.equal(calls, 2);
  allowed = false; await assert.rejects(prepare(script)); assert.equal(calls, 2);
  assert.throws(() => validateStoryboard({ ...script, scenes: [{ source, duration: 0 }] }));
  const cancelled = new AbortController(); cancelled.abort();
  await assert.rejects(prepare(script, { signal: cancelled.signal })); assert.equal(calls, 2);
});

test('複数行の字幕は各行の実音声長で配置し再利用時も時刻を保つ', async () => {
  const wave = renderMusicStems(music).mix;
  const records = new Map(), calls = [];
  let serial = 0;
  const prepare = createStoryboardPreparation({ verifySource: async () => true,
    speech: async ([segment]) => { calls.push(segment.text); return { bytes: segment.text === '一行目' ? wave : shortWave }; },
    music: async () => { throw new Error('Unexpected music.'); },
    saveAudio: async bytes => { const id = '00000000-0000-4000-8000-' + String(++serial).padStart(12, '0');
      records.set(id, { bytes, sha256: source.sha256 }); return { id, sha256: source.sha256 }; },
    readAudio: async ref => records.get(ref.id) });
  const shortWave = wave.slice(0, 44 + (wave.length - 44) / 2);
  const header = new DataView(shortWave.buffer, shortWave.byteOffset, shortWave.byteLength);
  header.setUint32(4, shortWave.length - 8, true); header.setUint32(40, shortWave.length - 44, true);
  const input = { width: 640, height: 360, scenes: [{ source, duration: 1 },
    { source, duration: 7, narration: { text: '一行目\n二行目', speaker: 1 } }] };
  const first = await prepare(input), again = await prepare(input);
  assert.deepEqual(first.subtitles, [{ start: 1, end: 5, text: '一行目' }, { start: 5, end: 7, text: '二行目' }]);
  assert.deepEqual(again.subtitles, first.subtitles);
  assert.deepEqual(calls, ['一行目', '二行目']);
});

test('字幕制約と行間の権限取消は後続の音声生成と保存を止める', async () => {
  let allowed = true, calls = 0, saves = 0;
  const prepare = createStoryboardPreparation({ verifySource: async () => allowed,
    speech: async () => { calls++; allowed = false; return { bytes: renderMusicStems(music).mix }; },
    music: async () => { throw new Error('Unexpected music.'); },
    saveAudio: async () => { saves++; return source; }, readAudio: async () => { throw new Error('Unexpected read.'); } });
  const scene = text => ({ source, duration: 10, narration: { text, speaker: 1 } });
  await assert.rejects(prepare({ width: 640, height: 360, scenes: [scene('不正<字幕')] }));
  assert.equal(calls, 0);
  await assert.rejects(prepare({ width: 640, height: 360, scenes: [scene('一行目\n二行目')] }), /not authorized/u);
  assert.equal(calls, 1); assert.equal(saves, 0);
});

test('長いナレーションは文字境界を保ち字幕の上限内で分割する', async () => {
  const calls = [];
  const wave = renderMusicStems(music).mix;
  const prepare = createStoryboardPreparation({ verifySource: async () => true,
    speech: async ([segment]) => { calls.push(segment.text); return { bytes: wave }; },
    music: async () => { throw new Error('Unexpected music.'); },
    saveAudio: async () => source, readAudio: async () => { throw new Error('Unexpected read.'); } });
  const text = 'a'.repeat(199) + '🌸' + 'b';
  const plan = await prepare({ width: 640, height: 360, scenes: [{ source, duration: 10,
    narration: { text, speaker: 1 } }] });
  assert.equal(calls.join(''), text);
  assert.ok(calls.every(part => part.length <= 200 && !/[\uD800-\uDBFF]$/u.test(part)));
  assert.deepEqual(plan.subtitles.map(({ start, end }) => [start, end]), [[0, 4], [4, 8]]);
});
