import { registerImageWorkflowIpc } from '../../src/electron/image-workflow-ipc.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { registerGeneratedImagesIpc } from '../../src/electron/generated-images-ipc.js';

test('画像 IPC は送信元と条件を検証し、確認拒否時に生成しない', async () => {
  const handlers = new Map(), calls = [];
  const window = { webContents: { id: 1, getURL: () => 'file:///app' } };
  const event = { sender: { id: 1 }, senderFrame: { parent: null, url: 'file:///app' } };
  let confirmed = false;
  const dispose = registerGeneratedImagesIpc({
    ipcMain: { handle: (name, fn) => handlers.set(name, fn), removeHandler: name => handlers.delete(name) },
    getMainWindow: () => window, confirmGeneration: async () => confirmed, chooseExport: async () => null,
    chooseReference: async () => Buffer.from('synthetic'), makeThumbnail: bytes => 'thumbnail:' + bytes.toString(),
    images: { generate: async request => { calls.push(request); return { id: 'generated' }; },
      enqueue: async request => ({ id: 'queued', priority: request.priority }),
      enqueueUpscale: async request => ({ id: 'upscale-job', request }),
      enqueueBackgroundRemoval: async request => ({ id: 'background-job', request }),
      list: async () => [], read: async () => ({ bytes: Buffer.from('synthetic') }), exportTo: async () => {},
      jobs: async () => [], retry: async () => ({}), cancelJob: async () => {},
      setFavorite: async (id, value) => ({ id, value }),
      importReference: async bytes => ({ id: 'imported', bytes: bytes.length }) }
  });
  const generate = handlers.get('ataraxia:generated-images:generate');
  const input = { modelId: 'sdxl-base-1', prompt: 'synthetic', negative: '', width: 768, height: 768, steps: 20, cfg: 6, seed: 1 };
  await assert.rejects(generate({ ...event, sender: { id: 2 } }, input));
  await assert.rejects(generate(event, { ...input, width: 77 }));
  await assert.rejects(generate(event, { ...input, priority: 101 }));
  await assert.rejects(generate(event, { ...input, count: 1, seriesDenoise: 0.5 }));
  await assert.rejects(generate(event, { ...input, count: 2, seriesDenoise: 2 }));
  await assert.rejects(generate(event, { ...input, count: 2, postprocess: { background: { color: '#ffffff', tolerance: 20 } } }));
  await assert.rejects(generate(event, { ...input, width: 2048, postprocess: { upscale: { modelId: 'upscaler', scale: 2 } } }));
  assert.equal((await generate(event, input)).cancelled, true);
  assert.equal(calls.length, 0);
  await assert.rejects(generate(event, { ...input, edit: { mode: 'reference', denoise: 0.5 } }));
  await assert.rejects(generate(event, { ...input, control: { id: 'control', imageId: 'invalid', strength: 1, start: 0, end: 1 } }));
  await assert.rejects(generate(event, { ...input, parentId: '12345678-1234-4234-8234-123456789abc', edit: { mode: 'region', denoise: 1, region: { x: 0, y: 0, width: 800, height: 8 } } }));
  confirmed = true;
  const upscale = handlers.get('ataraxia:generated-images:upscale');
  const upscaleInput = { imageId: '12345678-1234-4234-8234-123456789abc', modelId: 'upscaler', scale: 2 };
  await assert.rejects(upscale({ ...event, sender: { id: 2 } }, upscaleInput));
  await assert.rejects(upscale(event, { ...upscaleInput, scale: 3 }));
  assert.deepEqual((await upscale(event, upscaleInput)).result.request, { operation: 'upscale', ...upscaleInput });
  const background = handlers.get('ataraxia:generated-images:remove-background');
  const backgroundInput = { imageId: upscaleInput.imageId, color: '#ffffff', tolerance: 20 };
  await assert.rejects(background({ ...event, sender: { id: 2 } }, backgroundInput));
  await assert.rejects(background(event, { ...backgroundInput, tolerance: 101 }));
  assert.deepEqual((await background(event, backgroundInput)).result.request, { operation: 'remove-background', ...backgroundInput });
  assert.equal((await generate(event, input)).result.id, 'generated');
  const enqueue = handlers.get('ataraxia:generated-images:enqueue');
  assert.deepEqual(await enqueue(event, { ...input, priority: 12 }), { cancelled: false, result: { id: 'queued', priority: 12 } });
  await assert.rejects(enqueue({ ...event, sender: { id: 2 } }, input));
  assert.equal(calls.length, 1);
  const importReference = handlers.get('ataraxia:generated-images:import-reference');
  await assert.rejects(importReference({ ...event, sender: { id: 2 } }));
  assert.deepEqual(await importReference(event), { cancelled: false, result: { id: 'imported', bytes: 9 } });
  const favorite = handlers.get('ataraxia:generated-images:favorite'), imageId = '12345678-1234-4234-8234-123456789abc';
  assert.deepEqual(await favorite(event, imageId, true), { id: imageId, value: true });
  assert.throws(() => favorite(event, imageId, 'true'));
  assert.throws(() => favorite({ ...event, sender: { id: 2 } }, imageId, true));
  const thumbnail = handlers.get('ataraxia:generated-images:thumbnail');
  assert.equal(await thumbnail(event, imageId), 'thumbnail:synthetic');
  await assert.rejects(thumbnail({ ...event, sender: { id: 2 } }, imageId));
  await assert.rejects(thumbnail(event, '../outside'));
  assert.throws(() => handlers.get('ataraxia:generated-images:cancel')({ ...event, sender: { id: 2 } }));
  dispose(); assert.equal(handlers.size, 0);
});

test('画像工程 IPC は信頼済み画面だけに登録を許可する', async () => {
  const handlers = new Map(), window = { webContents: { id: 1, getURL: () => 'file:///app' } };
  const event = { sender: { id: 1 }, senderFrame: { parent: null, url: 'file:///app' } };
  const dispose = registerImageWorkflowIpc({ ipcMain: { handle: (name, fn) => handlers.set(name, fn),
    removeHandler: name => handlers.delete(name) }, getMainWindow: () => window,
    chooseWorkflow: async selectedWindow => { assert.equal(selectedWindow, window); return { selected: true }; },
    catalog: { list: async () => [], save: async input => input, inspect: async () => ({ supported: true }) } });
  assert.deepEqual(await handlers.get('ataraxia:image-workflows:list')(event), []);
  const importWorkflow = handlers.get('ataraxia:image-workflows:import');
  assert.throws(() => importWorkflow({ ...event, sender: { id: 2 } }));
  assert.deepEqual(await importWorkflow(event), { selected: true });
  const save = handlers.get('ataraxia:image-workflows:save');
  assert.throws(() => save({ ...event, sender: { id: 2 } }, {}));
  assert.throws(() => save(event, {}, []));
  assert.deepEqual(await save(event, { name: 'sample' }), { name: 'sample' });
  dispose(); assert.equal(handlers.size, 0);
});
