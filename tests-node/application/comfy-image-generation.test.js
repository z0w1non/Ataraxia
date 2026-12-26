import test from 'node:test';
import assert from 'node:assert/strict';
import { crc32, deflateSync } from 'node:zlib';
import { createComfyImageRuntime } from '../../src/composition/comfy-image-runtime.js';
import { createComfyImageWorkflow } from '../../src/domain/comfy-image-workflow.js';
import { validateGeneratedPng } from '../../src/platform/validate-generated-png.js';

function png(width, height) {
  const chunk = (type, data) => {
    const name = Buffer.from(type), length = Buffer.alloc(4), crc = Buffer.alloc(4);
    length.writeUInt32BE(data.length); crc.writeUInt32BE(crc32(Buffer.concat([name, data])));
    return Buffer.concat([length, name, data, crc]);
  };
  const header = Buffer.alloc(13); header.writeUInt32BE(width); header.writeUInt32BE(height, 4);
  header[8] = 8; header[9] = 2;
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', header),
    chunk('IDAT', deflateSync(Buffer.alloc((width * 3 + 1) * height))), chunk('IEND', Buffer.alloc(0))]);
}
const request = { modelId: 'sample', prompt: 'synthetic landscape', negative: '', width: 64, height: 64, seed: 3, steps: 2, cfg: 5 };
const id = '12345678-1234-1234-1234-123456789abc';
const prefix = 'ataraxia-' + id;

test('画像生成は固定工程、所有接続、容量判定と実 PNG 検証を通して保存する', async () => {
  const image = png(64, 64), calls = [], connection = { port: 12345 };
  const generate = createComfyImageRuntime({
    createId: () => id,
    resolveModel: async () => ({ id: 'sample', sha256: 'a'.repeat(64), checkpoint: 'sample.safetensors' }),
    planCapacity: async () => ({ paths: {}, requirements: { generation: {} } }),
    checkCapacity: async ({ phase }) => { calls.push(phase); return { status: 'available' }; },
    backendConnection: { ensure: async () => connection, verifyConnection: async value => value === connection },
    fetchImpl: async (url, options) => {
      assert.ok(url.startsWith('http://127.0.0.1:12345/'));
      calls.push(new URL(url).pathname);
      if (url.endsWith('/prompt')) {
        const graph = JSON.parse(options.body).prompt;
        assert.equal(graph['7'].inputs.filename_prefix, prefix);
        return Response.json({ prompt_id: id, node_errors: {} });
      }
      if (url.endsWith('/history/' + id)) return Response.json({ [id]: { status: { completed: true },
        outputs: { '7': { images: [{ filename: prefix + '_00001_.png', type: 'output', subfolder: '' }] } } } });
      if (url.includes('/view?')) return new Response(image);
      throw new Error('unexpected request');
    },
    artifacts: { save: async result => { calls.push('save'); assert.deepEqual(result.bytes, image); return { id: 'artifact' }; } }
  });
  assert.deepEqual(await generate(request), { id: 'artifact' });
  assert.deepEqual(calls, ['generation', '/prompt', '/history/' + id, '/view', 'save']);
  assert.deepEqual(validateGeneratedPng(image), { format: 'png', width: 64, height: 64 });
  const damaged = Buffer.from(image); damaged[30] ^= 1;
  assert.throws(() => validateGeneratedPng(damaged));
});

test('画像生成は不適合条件と未所有接続を副作用前に拒否する', async () => {
  assert.throws(() => createComfyImageWorkflow({ ...request, width: 65 }, { checkpoint: 'sample.safetensors', outputPrefix: prefix }));
  assert.throws(() => createComfyImageWorkflow(request, { checkpoint: '../model.safetensors', outputPrefix: prefix }));
  let fetched = false, saved = false;
  const generate = createComfyImageRuntime({
    resolveModel: async () => ({ id: 'sample', sha256: 'a'.repeat(64), checkpoint: 'sample.safetensors' }),
    planCapacity: async () => ({ paths: {}, requirements: { generation: {} } }),
    checkCapacity: async () => ({ status: 'available' }),
    backendConnection: { ensure: async () => ({ port: 12345 }), verifyConnection: async () => false },
    fetchImpl: async () => { fetched = true; }, artifacts: { save: async () => { saved = true; } }
  });
  await assert.rejects(generate(request));
  assert.equal(fetched, false); assert.equal(saved, false);
});
