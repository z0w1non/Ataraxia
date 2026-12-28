import test from 'node:test';
import assert from 'node:assert/strict';
import { createAudioMixing } from '../../src/application/audio-mixing.js';
import { createAudioStemSeparation } from '../../src/application/audio-stem-separation.js';

test('音声混合は不正な依頼や取消で読み取り・保存を行わない', async () => {
  let reads = 0, saves = 0;
  const mix = createAudioMixing({ readAuthorized: async () => { reads++; throw new Error('denied'); },
    save: async () => { saves++; } });
  await assert.rejects(mix([{ id: '../file' }]));
  const controller = new AbortController(); controller.abort();
  await assert.rejects(mix([{ id: 'one' }], { signal: controller.signal }));
  assert.equal(reads, 0); assert.equal(saves, 0);
  await assert.rejects(mix([{ id: 'one' }]), /denied/u);
  assert.equal(reads, 1); assert.equal(saves, 0);
});

test('許可済み素材だけを読み取り、混合結果を保存先に渡す', async () => {
  const wave = new Uint8Array(46), view = new DataView(wave.buffer);
  const put = (offset, text) => wave.set([...text].map(char => char.charCodeAt(0)), offset);
  put(0, 'RIFF'); view.setUint32(4, 38, true); put(8, 'WAVEfmt '); view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); view.setUint16(22, 1, true); view.setUint32(24, 8000, true);
  view.setUint32(28, 16000, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true);
  put(36, 'data'); view.setUint32(40, 2, true); view.setInt16(44, 1000, true);
  const reads = [];
  const mix = createAudioMixing({ readAuthorized: async id => { reads.push(id); return wave; },
    save: async ({ bytes, format, sourceIds }) => ({ sample: new DataView(bytes.buffer).getInt16(44, true), format, sourceIds }) });
  assert.deepEqual(await mix([{ id: 'one' }, { id: 'two', gain: 0.5 }]),
    { sample: 1500, format: 'wav', sourceIds: ['one', 'two'] });
  assert.deepEqual(reads, ['one', 'two']);
});

test('成分分離は不正な依頼と取消時に素材を読み取らず保存しない', async () => {
  let reads = 0, saves = 0;
  const separate = createAudioStemSeparation({ readAuthorized: async () => { reads++; throw new Error('denied'); },
    save: async () => { saves++; } });
  await assert.rejects(separate({ id: '../file', stem: 'center' }));
  const controller = new AbortController(); controller.abort();
  await assert.rejects(separate({ id: 'one', stem: 'side' }, { signal: controller.signal }));
  assert.equal(reads, 0); assert.equal(saves, 0);
  await assert.rejects(separate({ id: 'one', stem: 'side' }), /denied/u);
  assert.equal(reads, 1); assert.equal(saves, 0);
});

test('長いスペクトル分離は途中の取消後に保存しない', async () => {
  const size = 1024 * 1024, wave = new Uint8Array(44 + size), view = new DataView(wave.buffer);
  const put = (offset, text) => wave.set([...text].map(char => char.charCodeAt(0)), offset);
  put(0, 'RIFF'); view.setUint32(4, wave.length - 8, true); put(8, 'WAVEfmt '); view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); view.setUint16(22, 2, true); view.setUint32(24, 8000, true);
  view.setUint32(28, 32000, true); view.setUint16(32, 4, true); view.setUint16(34, 16, true);
  put(36, 'data'); view.setUint32(40, size, true);
  const controller = new AbortController();
  let saves = 0;
  const separate = createAudioStemSeparation({ readAuthorized: async () => {
    setTimeout(() => controller.abort(), 0);
    return wave;
  }, save: async () => { saves++; } });
  await assert.rejects(separate({ id: 'one', stem: 'harmonic' }, { signal: controller.signal }), { name: 'AbortError' });
  assert.equal(saves, 0);
});
