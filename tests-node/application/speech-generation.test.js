import test from 'node:test';
import assert from 'node:assert/strict';
import { createSpeechGeneration } from '../../src/application/speech-generation.js';

function wave() {
  const bytes = new Uint8Array(48), view = new DataView(bytes.buffer);
  const put = (offset, text) => bytes.set([...text].map(c => c.charCodeAt(0)), offset);
  put(0, 'RIFF'); view.setUint32(4, 40, true); put(8, 'WAVEfmt '); view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); view.setUint16(22, 1, true); view.setUint32(24, 24000, true);
  view.setUint32(28, 48000, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true);
  put(36, 'data'); view.setUint32(40, 4, true); return bytes;
}
test('複数話者を順番に合成し、失敗や取消では保存しない', async () => {
  const speakers = []; let saved = 0, fail = false;
  const generate = createSpeechGeneration({ synthesize: async segment => {
    speakers.push(segment.speaker); if (fail) throw new Error('failed'); return wave();
  }, save: async ({ bytes }) => { saved++; return bytes.length; } });
  const segments = [{ text: '一人目', speaker: 1 }, { text: '二人目', speaker: 2 }];
  assert.equal(await generate(segments), 52); assert.deepEqual(speakers, [1, 2]);
  fail = true; await assert.rejects(generate(segments), /failed/u); assert.equal(saved, 1);
  const controller = new AbortController(); controller.abort();
  await assert.rejects(generate(segments, { signal: controller.signal })); assert.equal(saved, 1);
  const before = speakers.length;
  await assert.rejects(generate(segments, { processing: { invalid: true } }));
  assert.equal(speakers.length, before);
});

test('長文の各区間は同じ話者で順番に合成する', async () => {
  const calls = [];
  const generate = createSpeechGeneration({ synthesize: async segment => { calls.push(segment); return wave(); },
    save: async ({ segments }) => segments.length });
  assert.equal(await generate([{ text: 'あ'.repeat(2100), speaker: 4, pauseMs: 10 }]), 2);
  assert.deepEqual(calls.map(({ speaker, pauseMs }) => [speaker, pauseMs]), [[4, 0], [4, 10]]);
});
