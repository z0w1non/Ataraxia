import test from 'node:test';
import assert from 'node:assert/strict';
import { registerSpeechGenerationIpc } from '../../src/electron/speech-generation-ipc.js';
import { registerMusicIpc } from '../../src/electron/music-ipc.js';
import { registerAudioMixingIpc } from '../../src/electron/audio-mixing-ipc.js';

test('音声の生成と混合は保存元の拒否後にダイアログや生成を実行しない', async () => {
  const handlers = new Map();
  const ipcMain = { handle: (key, fn) => handlers.set(key, fn), removeHandler: key => handlers.delete(key) };
  const window = { webContents: { id: 1, getURL: () => 'file:///app' } };
  const event = { sender: { id: 1 }, senderFrame: { parent: null, url: 'file:///app' } };
  const originSession = { project: 'project1', session: 'session-one' };
  let effects = 0, checks = 0;
  const forbidden = async () => { effects++; throw new Error('unexpected side effect'); };
  const common = { ipcMain, getMainWindow: () => window, chooseDestination: forbidden,
    authorizeOrigin: async origin => { checks++; assert.deepEqual(origin, originSession); return false; } };
  const disposers = [
    registerSpeechGenerationIpc({ ...common, generate: forbidden, writeOutput: forbidden, listSpeakers: forbidden,
      registerGenerated: forbidden, qualityGenerate: forbidden }),
    registerMusicIpc({ ...common, generate: forbidden, writeOutput: forbidden, listStyles: forbidden, registerGenerated: forbidden }),
    registerAudioMixingIpc({ ...common, chooseFiles: forbidden, readFile: forbidden, writeFile: forbidden,
      createId: () => 'track1', readGallery: async () => ({ id: 'track', sha256: 'a'.repeat(64), metadata: { label: 'synthetic' } }), registerGenerated: forbidden })
  ];
  const call = (name, request) => handlers.get('ataraxia:' + name)(event, request);
  const speech = { segments: [{ text: 'test', speaker: 1 }], processing: {}, saveToGallery: true, originSession };
  await assert.rejects(call('speech:generate', speech), /not authorized/u);
  await assert.rejects(call('speech:quality', { ...speech, policy: { maxAttempts: 1, maxElapsedMs: 1000 } }), /not authorized/u);
  await assert.rejects(call('music:generate', { music: {}, saveStems: true, originSession }), /not authorized/u);
  await assert.rejects(call('audio-mix:effect', { saveToGallery: true, originSession }), /not authorized/u);
  const track = await call('audio-mix:gallery', {});
  await assert.rejects(call('audio-mix:run', { tracks: [{ id: track.id }], normalize: true, saveToGallery: true, originSession }), /not authorized/u);
  await assert.rejects(call('audio-mix:effect', { saveToGallery: true, originSession: { project: '../bad' } }), /Invalid media origin/u);
  assert.equal(checks, 5); assert.equal(effects, 0);
  for (const dispose of disposers) dispose();
});
