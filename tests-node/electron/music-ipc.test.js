import test from 'node:test';
import assert from 'node:assert/strict';
import { registerMusicIpc } from '../../src/electron/music-ipc.js';
import { synthesizeSoundEffect } from '../../src/domain/sound-effect.js';
import { formatAudioOutputObservation } from '../../src/electron/audio-output-observation.js';

test('楽曲操作は信頼した画面からだけ受け付け、取消では保存しない', async () => {
  const handlers = new Map(); let writes = 0;
  const ipcMain = { handle: (key, fn) => handlers.set(key, fn), removeHandler: key => handlers.delete(key) };
  const window = { webContents: { id: 1, getURL: () => 'app://test' } };
  const dispose = registerMusicIpc({ ipcMain, getMainWindow: () => window, generate: async () => ({ bytes: new Uint8Array() }),
    listStyles: async () => [], chooseDestination: async () => null, writeOutput: async () => { writes++; }, registerGenerated: async () => {} });
  const event = { sender: { id: 1 }, senderFrame: { parent: null, url: 'app://test' } };
  assert.throws(() => handlers.get('ataraxia:music:styles')({}));
  assert.deepEqual(await handlers.get('ataraxia:music:generate')(event, { music: {}, saveStems: false }), { cancelled: true });
  assert.equal(writes, 0); dispose(); assert.equal(handlers.size, 0);
});

test('楽曲パートの保存と管理記録には選択した PCM を使う', async () => {
  const handlers = new Map(), registrations = []; let written;
  const ipcMain = { handle: (key, fn) => handlers.set(key, fn), removeHandler: key => handlers.delete(key) };
  const window = { webContents: { id: 1, getURL: () => 'app://test' } };
  const mix = synthesizeSoundEffect({ kind: 'tone', durationMs: 100, volume: 0.5, seed: 1, loop: false });
  const bass = synthesizeSoundEffect({ kind: 'tone', durationMs: 100, volume: 0.2, seed: 2, loop: false });
  const dispose = registerMusicIpc({ ipcMain, getMainWindow: () => window,
    generate: async () => ({ bytes: mix, stems: { bass } }), listStyles: async () => [],
    chooseDestination: async () => 'owned.wav', writeOutput: async (_, bytes) => { written = bytes; return 'owned.wav'; },
    registerGenerated: async (bytes, metadata) => { registrations.push({ bytes, metadata }); } });
  const event = { sender: { id: 1 }, senderFrame: { parent: null, url: 'app://test' } };
  const generate = handlers.get('ataraxia:music:generate');
  await assert.rejects(generate(event, { music: {}, part: 'unknown', saveStems: true }));
  await assert.rejects(generate(event, { music: {}, part: 'bass', vocal: {}, saveStems: true }));
  const result = await generate(event, { music: { prompt: 'sample', loop: false }, part: 'bass', saveStems: true });
  assert.equal(result.gallerySaved, true); assert.equal(written, bass);
  assert.equal(registrations.length, 1); assert.equal(registrations[0].bytes, bass);
  assert.equal(registrations[0].metadata.settings.stem, 'bass'); dispose();
});

test('楽曲の保存結果は実 PCM の観測値を返し、表示に反映する', async () => {
  const handlers = new Map();
  const ipcMain = { handle: (key, fn) => handlers.set(key, fn), removeHandler: key => handlers.delete(key) };
  const window = { webContents: { id: 1, getURL: () => 'app://test' } };
  const bytes = synthesizeSoundEffect({ kind: 'tone', durationMs: 100, volume: 0.5, seed: 1, loop: true });
  const dispose = registerMusicIpc({ ipcMain, getMainWindow: () => window, generate: async () => ({ bytes }),
    listStyles: async () => [], chooseDestination: async () => 'owned.wav', writeOutput: async () => 'owned.wav', registerGenerated: async () => {} });
  const event = { sender: { id: 1 }, senderFrame: { parent: null, url: 'app://test' } };
  const result = await handlers.get('ataraxia:music:generate')(event, { music: { loop: true }, saveStems: false });
  assert.equal(result.observation.durationMs, 100); assert.equal(result.observation.rate, 24000);
  const text = formatAudioOutputObservation(result.observation, (key, ...args) => key === 'gui_audio_output_seam'
    ? 'seam ' + args[0] + '%' : `${args[0]} ${args[1]} ${args[2]} ${args[3]} ${args[4]}% ${args[5]}`);
  assert.match(text, /PCM16 24000 1 100 50\.00% 0 \/ seam /u);
  dispose();
});
