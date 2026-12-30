import test from 'node:test';
import assert from 'node:assert/strict';
import { createAgentMediaGeneration } from '../../src/application/agent-media-generation.js';
import { validateGeneratedImageRequest } from '../../src/electron/generated-images-ipc.js';

const image = { type: 'image', settings: { modelId: 'sdxl-base-1', prompt: 'Landscape', negative: '',
  width: 512, height: 512, steps: 20, cfg: 7, seed: 12, count: 2, seriesDenoise: 0.4,
  loras: [{ id: 'pixel-art-xl', strength: 0.8 }], detailer: { id: 'anime-face-detector', confidence: 0.5, denoise: 0.3 } } };

test('提案は承認した接続先だけに送信し検証済み条件だけを実行する', async () => {
  let calls = 0, executions = 0;
  const config = { api_server: 'http://localhost:5001', model_id: 'local' };
  const agent = createAgentMediaGeneration({ validateImage: validateGeneratedImageRequest, getConfig: () => config,
    getAssets: async () => ({ models: [{ id: 'pixel-art-xl', label: 'Pixel Art XL', capabilities: ['image-lora'] }] }),
    complete: async (_config, request) => { calls++; assert.match(request.messages[0].content, /detailer/u);
      assert.match(request.messages[0].content, /Pixel Art XL/u);
      return { choices: [{ message: { content: JSON.stringify(image) } }] }; },
    execute: async request => { executions++; return request; } });
  const connection = await agent.describeConnection();
  await assert.rejects(agent.propose('Draw', { connection: { ...connection, endpoint: 'http://other' } }));
  assert.equal(calls, 0);
  const proposal = await agent.propose('Draw', { connection });
  assert.equal(proposal.settings.count, 2);
  assert.deepEqual(proposal.settings.lora, image.settings.lora);
  await assert.rejects(agent.run({ type: 'unknown', settings: {} }));
  assert.equal(executions, 0);
  await agent.run(proposal); assert.equal(executions, 1);
});

