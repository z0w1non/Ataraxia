import test from 'node:test';
import assert from 'node:assert/strict';
import { registerAgentMediaIpc } from '../../src/electron/agent-media-ipc.js';

const image = { type: 'image', settings: { modelId: 'sdxl-base-1', prompt: 'Landscape', negative: '',
  width: 512, height: 512, steps: 20, cfg: 7, seed: 12, count: 2, seriesDenoise: 0.4,
  lora: { id: 'pixel-art-xl', strength: 0.8 }, detailer: { id: 'anime-face-detector', confidence: 0.5, denoise: 0.3 } } };

test('生成 IPC は送信と実行を確認し未信頼画面を拒否する', async () => {
  const handlers = new Map(), window = { webContents: { id: 1, getURL: () => 'app://main' } };
  const event = { sender: { id: 1 }, senderFrame: { parent: null, url: 'app://main' } };
  let proposals = 0, runs = 0;
  const agent = { describeConnection: async () => ({ endpoint: 'local' }), validate: value => value,
    propose: async () => ++proposals, run: async () => ++runs };
  const dispose = registerAgentMediaIpc({ ipcMain: { handle: (key, fn) => handlers.set(key, fn),
    removeHandler: key => handlers.delete(key) }, getMainWindow: () => window, agent,
    confirmConnection: async () => false, confirmGeneration: async () => false });
  assert.throws(() => handlers.get('ataraxia:agent-media:propose')({}, 'Draw'));
  assert.equal(await handlers.get('ataraxia:agent-media:propose')(event, 'Draw'), null);
  assert.equal(await handlers.get('ataraxia:agent-media:run')(event, image), null);
  assert.equal(proposals + runs, 0);
  dispose(); assert.equal(handlers.size, 0);
});

