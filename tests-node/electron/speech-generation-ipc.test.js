import test from 'node:test';
import assert from 'node:assert/strict';
import { registerSpeechGenerationIpc } from '../../src/electron/speech-generation-ipc.js';

test('音声合成IPCは送信元と保存先を確認し、取消と失敗で保存しない', async () => {
  const handlers = new Map(), ipcMain = { handle: (key, fn) => handlers.set(key, fn), removeHandler: key => handlers.delete(key) };
  const window = { webContents: { id: 7, getURL: () => 'file:///app' } };
  const event = { sender: { id: 7 }, senderFrame: { parent: null, url: 'file:///app' } };
  let destination = null, generated = 0, writes = 0;
  let qualityConfirmed = false, qualityCalls = 0, qualityFailed = false, qualityPolicy;
  const dispose = registerSpeechGenerationIpc({ ipcMain, getMainWindow: () => window,
    listSpeakers: async () => [{ id: 1, name: 'Synthetic' }],
    confirmQuality: async () => qualityConfirmed,
    qualityGenerate: async (_request, policy) => { qualityPolicy = policy; qualityCalls++; if (qualityFailed) return { status: 'failed', best: null,
      candidates: [{ evaluation: { checks: { technical: { evidence: '無音' }, semantic: { evidence: '未判定' } } } }] };
    return { status: 'pass', best: {
      artifact: { bytes: new Uint8Array(46) }, evaluation: { checks: { technical: { evidence: '信号確認' }, semantic: { evidence: 'synthetic' } } }
    } }; },
    chooseDestination: async () => destination, generate: async () => { generated++; return { bytes: new Uint8Array(46) }; },
    writeOutput: async path => { writes++; return path; } });
  const generate = handlers.get('ataraxia:speech:generate'), segments = { segments: [{ text: 'test', speaker: 1 }], processing: {} };
  await assert.rejects(generate({ ...event, sender: { id: 8 } }, segments), /Untrusted/u);
  await assert.rejects(generate(event, { segments: [{ text: '', speaker: 1 }] }));
  assert.deepEqual(await handlers.get('ataraxia:speech:speakers')(event), [{ id: 1, name: 'Synthetic' }]);
  assert.throws(() => handlers.get('ataraxia:speech:speakers')({ ...event, sender: { id: 8 } }), /Untrusted/u);
  assert.deepEqual(await generate(event, segments), { cancelled: true });
  assert.equal(generated, 0); assert.equal(writes, 0);
  destination = 'speech.wav';
  assert.deepEqual(await generate(event, segments), { cancelled: false, name: destination });
  assert.equal(generated, 1); assert.equal(writes, 1);
  const quality = handlers.get('ataraxia:speech:quality'), input = { ...segments, policy: { maxAttempts: 2, maxElapsedMs: 1000 } };
  await assert.rejects(quality({ ...event, sender: { id: 8 } }, input));
  await assert.rejects(quality(event, { ...input, policy: { maxAttempts: 5, maxElapsedMs: 1000 } }));
  await assert.rejects(quality(event, { ...input, policy: { ...input.policy, maxResourceUnits: -1 } }));
  assert.deepEqual(await quality(event, input), { cancelled: true }); assert.equal(qualityCalls, 0);
  qualityConfirmed = true;
  assert.deepEqual(await quality(event, input), { cancelled: false, name: destination, status: 'pass', evidence: '信号確認 synthetic' });
  assert.equal(qualityCalls, 1); assert.equal(writes, 2);
  await quality(event, { ...input, policy: { ...input.policy, maxResourceUnits: 3 } });
  assert.equal(qualityPolicy.maxResourceUnits, 3);
  qualityFailed = true;
  assert.deepEqual(await quality(event, input), { cancelled: false, name: null, status: 'failed', evidence: '無音 未判定' });
  assert.equal(writes, 3);
  dispose(); assert.equal(handlers.size, 0);
});
