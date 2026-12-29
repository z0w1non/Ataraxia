import test from 'node:test';
import assert from 'node:assert/strict';
import { createAudioMixing } from '../../src/application/audio-mixing.js';
import { createAudioStemSeparation, createAudioReferenceSeparation } from '../../src/application/audio-stem-separation.js';

test('競合参照も再認可し、取消後は分離結果を保存しない', async () => {
  function tone(frequency) {
    const bytes = new Uint8Array(44 + 4096 * 4), view = new DataView(bytes.buffer);
    const tag = (offset, text) => bytes.set([...text].map(char => char.charCodeAt(0)), offset);
    tag(0, 'RIFF'); view.setUint32(4, bytes.length - 8, true); tag(8, 'WAVEfmt '); view.setUint32(16, 16, true);
    view.setUint16(20, 1, true); view.setUint16(22, 2, true); view.setUint32(24, 24000, true);
    view.setUint32(28, 96000, true); view.setUint16(32, 4, true); view.setUint16(34, 16, true);
    tag(36, 'data'); view.setUint32(40, bytes.length - 44, true);
    for (let i = 0; i < 4096; i++) for (let ch = 0; ch < 2; ch++) {
      view.setInt16(44 + i * 4 + ch * 2, Math.round(5000 * Math.sin(2 * Math.PI * frequency * i / 24000)), true);
    }
    return bytes;
  }
  const reads = []; let saves = 0;
  const separate = createAudioReferenceSeparation({ readAuthorized: async id => {
    reads.push(id);
    if (id === 'other' && reads.filter(value => value === id).length > 1) throw new Error('revoked');
    return tone(id === 'other' ? 1171.875 : 468.75);
  }, save: async () => { saves++; } });
  await assert.rejects(separate({ id: 'mix', referenceId: 'target', interferenceId: 'target', stem: 'reference' }));
  assert.deepEqual(reads, []);
  await assert.rejects(separate({ id: 'mix', referenceId: 'target', interferenceId: 'other', stem: 'reference' }), /revoked/u);
  assert.deepEqual(reads, ['mix', 'target', 'other', 'mix', 'target', 'other']);
  assert.equal(saves, 0);
});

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
  assert.deepEqual(reads, ['one', 'two', 'one', 'two']);
});

test('混合途中に許可が失効した素材は保存しない', async () => {
  const wave = new Uint8Array(46), view = new DataView(wave.buffer);
  const tag = (offset, text) => wave.set([...text].map(char => char.charCodeAt(0)), offset);
  tag(0, 'RIFF'); view.setUint32(4, 38, true); tag(8, 'WAVEfmt '); view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); view.setUint16(22, 1, true); view.setUint32(24, 8000, true);
  view.setUint32(28, 16000, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true);
  tag(36, 'data'); view.setUint32(40, 2, true);
  let reads = 0, saves = 0;
  const mix = createAudioMixing({ readAuthorized: async () => {
    if (++reads > 1) throw new Error('revoked');
    return wave;
  }, save: async () => { saves++; } });
  await assert.rejects(mix([{ id: 'one' }]), /revoked/u);
  assert.equal(saves, 0);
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

test('成分分離は保存前に素材の許可と内容を再照合する', async () => {
  const wave = new Uint8Array(52), view = new DataView(wave.buffer);
  const tag = (offset, text) => wave.set([...text].map(char => char.charCodeAt(0)), offset);
  tag(0, 'RIFF'); view.setUint32(4, 44, true); tag(8, 'WAVEfmt '); view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); view.setUint16(22, 2, true); view.setUint32(24, 8000, true);
  view.setUint32(28, 32000, true); view.setUint16(32, 4, true); view.setUint16(34, 16, true);
  tag(36, 'data'); view.setUint32(40, 8, true);
  let reads = 0, saves = 0;
  const revoked = createAudioStemSeparation({ readAuthorized: async () => {
    if (++reads === 2) throw new Error('revoked');
    return wave;
  }, save: async () => { saves++; } });
  await assert.rejects(revoked({ id: 'one', stem: 'center' }), /revoked/u);
  assert.equal(reads, 2); assert.equal(saves, 0);
  reads = 0;
  const changed = createAudioStemSeparation({ readAuthorized: async () => {
    if (++reads === 2) wave[44] = 1;
    return wave;
  }, save: async () => { saves++; } });
  await assert.rejects(changed({ id: 'one', stem: 'side' }), /Audio reference changed/u);
  assert.equal(saves, 0);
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
