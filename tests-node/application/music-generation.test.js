import test from 'node:test';
import assert from 'node:assert/strict';
import { createMusicGeneration } from '../../src/application/music-generation.js';
import { createVoicevoxSingingPort, createVoicevoxSingingStylesPort } from '../../src/platform/voicevox-http-port.js';

const music = { prompt: 'synthetic', duration: 4, bpm: 100, key: 60, mode: 'major', style: 'acoustic', seed: 1, volume: 0.4, loop: false };
test('歌唱の失敗や取消では楽曲を保存しない', async () => {
  let saved = 0;
  const generate = createMusicGeneration({ sing: async () => { throw new Error('unavailable'); }, save: async x => { saved++; return x; } });
  await assert.rejects(generate({ music, vocal: { notes: [{ frame_length: 10 }] } }));
  assert.equal(saved, 0);
  const output = await generate({ music }); assert.equal(output.stems.bass.length, output.bytes.length);
  const controller = new AbortController(); controller.abort();
  await assert.rejects(generate({ music }, { signal: controller.signal })); assert.equal(saved, 1);
});
test('VOICEVOX歌唱はループバックの歌唱と復号スタイルを使い応答を検査する', async () => {
  const paths = [];
  const sing = createVoicevoxSingingPort({ fetchImpl: async (url, options) => {
    paths.push([url.pathname, url.searchParams.get('speaker')]); assert.equal(options.redirect, 'error');
    if (url.pathname === '/sing_frame_audio_query') return Response.json({ f0: [1], volume: [1], phonemes: [] });
    const body = JSON.parse(options.body); assert.equal(body.outputSamplingRate, 24000);
    return new Response(new Uint8Array([1, 2]), { headers: { 'content-type': 'audio/wav' } });
  } });
  assert.deepEqual(await sing({ singer: 1, decoder: 2, notes: [{ key: 60, frame_length: 45, lyric: 'ド' }] }), new Uint8Array([1, 2]));
  assert.deepEqual(paths, [['/sing_frame_audio_query', '1'], ['/frame_synthesis', '2']]);
  await assert.rejects(sing({ singer: 1, decoder: 2, notes: [{ key: 200, frame_length: 1, lyric: 'ド' }] }));
  assert.throws(() => createVoicevoxSingingPort({ origin: 'https://example.com' }));
  const list = createVoicevoxSingingStylesPort({ fetchImpl: async () => Response.json([{ name: 'test', styles: [
    { id: 1, name: 'sing', type: 'sing' }, { id: 2, name: 'decode', type: 'frame_decode' }] }]) });
  assert.deepEqual((await list()).map(s => s.type), ['sing', 'frame_decode']);
});
