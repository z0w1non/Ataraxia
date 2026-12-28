import test from 'node:test';
import assert from 'node:assert/strict';
import { createVoicevoxHttpPort, createVoicevoxSpeakerListPort } from '../../src/platform/voicevox-http-port.js';

test('VOICEVOXはループバックだけに問い合わせ、調整値と話者を合成へ渡す', async () => {
  const calls = [];
  const synthesize = createVoicevoxHttpPort({ fetchImpl: async (url, options) => {
    calls.push({ url: new URL(url), options });
    if (url.pathname === '/audio_query') return Response.json({ accentPhrases: [], speedScale: 1 });
    return new Response(new Uint8Array([1, 2, 3]), { headers: { 'content-type': 'audio/wav' } });
  } });
  assert.deepEqual(await synthesize({ text: 'こんにちは', speaker: 4, settings: { speed: 1.5, pitch: 0.1 } }), new Uint8Array([1, 2, 3]));
  assert.equal(calls[0].url.searchParams.get('text'), 'こんにちは');
  assert.equal(calls[1].url.searchParams.get('speaker'), '4');
  assert.deepEqual(JSON.parse(calls[1].options.body), { accentPhrases: [], speedScale: 1.5, pitchScale: 0.1 });
  assert.ok(calls.every(call => call.options.redirect === 'error' && call.url.hostname === '127.0.0.1'));
  for (const origin of ['https://127.0.0.1:50021', 'http://example.com', 'http://127.0.0.1:50021/path', 'http://user@127.0.0.1']) {
    assert.throws(() => createVoicevoxHttpPort({ origin }));
  }
});

test('VOICEVOXの不正応答と取消は合成を続けない', async () => {
  let calls = 0;
  const synthesize = createVoicevoxHttpPort({ fetchImpl: async () => { calls++; return Response.json({ invalid: true }); } });
  await assert.rejects(synthesize({ text: 'test', speaker: 0 }), /invalid/u);
  const controller = new AbortController(); controller.abort();
  await assert.rejects(synthesize({ text: 'test', speaker: 0 }, { signal: controller.signal }));
  assert.equal(calls, 1);
});

test('声質変換は指定された二つのスタイルと割合をループバック合成へ渡す', async () => {
  const calls = [];
  const synthesize = createVoicevoxHttpPort({ fetchImpl: async (url, options) => {
    calls.push({ url: new URL(url), options });
    if (url.pathname === '/morphable_targets') return Response.json([{ '3': { is_morphable: true } }]);
    return url.pathname === '/audio_query' ? Response.json({ accentPhrases: [] })
      : new Response(new Uint8Array([1, 2]), { headers: { 'content-type': 'audio/wav' } });
  } });
  await synthesize({ text: '合成テスト', speaker: 2, morph: { target: 3, rate: 0.4 }, settings: { speed: 1.2 } });
  assert.equal(calls[0].url.pathname, '/morphable_targets');
  assert.deepEqual(JSON.parse(calls[0].options.body), [2]);
  assert.equal(calls[2].url.pathname, '/synthesis_morphing');
  assert.deepEqual(Object.fromEntries(calls[2].url.searchParams), { base_speaker: '2', target_speaker: '3', morph_rate: '0.4' });
  assert.equal(JSON.parse(calls[2].options.body).speedScale, 1.2);
  for (const morph of [{ target: 2, rate: 0.5 }, { target: 3, rate: 2 }, { target: -1, rate: 0.5 }, null]) {
    await assert.rejects(synthesize({ text: '合成テスト', speaker: 2, morph }));
  }
  assert.equal(calls.length, 3);
});

test('許可されない声質変換は音声クエリを送信しない', async () => {
  const calls = [];
  const synthesize = createVoicevoxHttpPort({ fetchImpl: async url => {
    calls.push(url.pathname); return Response.json([{ '3': { is_morphable: false } }]);
  } });
  await assert.rejects(synthesize({ text: '合成テスト', speaker: 2, morph: { target: 3, rate: 0.4 } }), /permit/u);
  assert.deepEqual(calls, ['/morphable_targets']);
});

test('VOICEVOXの話者一覧は読み上げスタイルだけを返す', async () => {
  const calls = [];
  const list = createVoicevoxSpeakerListPort({ fetchImpl: async (url, options) => {
    calls.push([url.pathname, options.method, options.redirect]);
    return Response.json([{ name: 'Synthetic', styles: [{ id: 1, name: 'Normal', type: 'talk' },
      { id: 2, name: 'Singing', type: 'singing_teacher' }, { id: 3, name: 'Streaming', type: 'streaming_talk' }] }]);
  } });
  assert.deepEqual(await list(), [{ id: 1, name: 'Synthetic / Normal' }, { id: 3, name: 'Synthetic / Streaming' }]);
  assert.deepEqual(calls, [['/speakers', 'GET', 'error']]);
  assert.throws(() => createVoicevoxSpeakerListPort({ origin: 'http://example.com' }));
});
