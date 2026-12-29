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
    authorizeOrigin: async origin => origin.project === 'Sample' && origin.session === 'session-test',
    qualityGenerate: async (request, policy) => ({ request, policy, status: 'pass' }),
    compareImages: async (reference, candidate) => ({ reference, candidate }),
    attachImage: async value => value,
    chooseReference: async () => Buffer.from('synthetic'), makeThumbnail: bytes => 'thumbnail:' + bytes.toString(),
    images: { generate: async request => { calls.push(request); return { id: 'generated' }; },
      enqueue: async request => ({ id: 'queued', priority: request.priority }),
      enqueueUpscale: async request => ({ id: 'upscale-job', request }),
      enqueueBackgroundRemoval: async request => ({ id: 'background-job', request }),
      list: async () => [], read: async () => ({ bytes: Buffer.from('synthetic'), metadata: { parentId: '12345678-1234-4234-8234-123456789abc' } }), exportTo: async () => {},
      jobs: async () => [], retry: async () => ({}), cancelJob: async () => {},
      setFavorite: async (id, value) => ({ id, value }),
      importReference: async bytes => ({ id: 'imported', bytes: bytes.length }) }
  });
  const generate = handlers.get('ataraxia:generated-images:generate');
  const input = { modelId: 'sdxl-base-1', prompt: 'synthetic', negative: '', width: 768, height: 768, steps: 20, cfg: 6, seed: 1 };
  await assert.rejects(generate({ ...event, sender: { id: 2 } }, input));
  await assert.rejects(generate(event, { ...input, width: 77 }));
  await assert.rejects(generate(event, { ...input, priority: 101 }));
  await assert.rejects(generate(event, { ...input, workflowVersion: 1 }));
  await assert.rejects(generate(event, { ...input, workflowId: 'standard', workflowVersion: 1 }));
  await assert.rejects(generate(event, { ...input, workflowId: '12345678-1234-4234-8234-123456789abc', workflowVersion: 0 }));
  await assert.rejects(generate(event, { ...input, count: 1, seriesDenoise: 0.5 }));
  await assert.rejects(generate(event, { ...input, count: 2, seriesDenoise: 2 }));
  await assert.rejects(generate(event, { ...input, count: 2, postprocess: { background: { color: '#ffffff', tolerance: 20 } } }));
  await assert.rejects(generate(event, { ...input, width: 2048, postprocess: { upscale: { modelId: 'upscaler', scale: 2 } } }));
  assert.equal((await generate(event, input)).cancelled, true);
  const quality = handlers.get('ataraxia:generated-images:quality');
  const qualityInput = { request: input, policy: { maxAttempts: 2, maxElapsedMs: 1000 } };
  await assert.rejects(quality({ ...event, sender: { id: 2 } }, qualityInput));
  await assert.rejects(quality(event, { ...qualityInput, policy: { maxAttempts: 5, maxElapsedMs: 1000 } }));
  await assert.rejects(quality(event, { ...qualityInput, policy: { ...qualityInput.policy, maxResourceUnits: 0 } }));
  await assert.rejects(quality(event, { ...qualityInput, request: { ...input, count: 2 } }));
  assert.equal((await quality(event, qualityInput)).cancelled, true);
  assert.equal(calls.length, 0);
  await assert.rejects(generate(event, { ...input, edit: { mode: 'reference', denoise: 0.5 } }));
  await assert.rejects(generate(event, { ...input, control: { id: 'control', imageId: 'invalid', strength: 1, start: 0, end: 1 } }));
  await assert.rejects(generate(event, { ...input, parentId: '12345678-1234-4234-8234-123456789abc', edit: { mode: 'region', denoise: 1, region: { x: 0, y: 0, width: 800, height: 8 } } }));
  confirmed = true;
  const compare = handlers.get('ataraxia:generated-images:compare');
  const candidateId = '12345678-1234-4234-8234-123456789abd';
  await assert.rejects(compare({ ...event, sender: { id: 2 } }, candidateId));
  await assert.rejects(compare(event, 'invalid'));
  assert.deepEqual((await compare(event, candidateId)).result, { reference: '12345678-1234-4234-8234-123456789abc', candidate: candidateId });
  const evaluated = await quality(event, qualityInput);
  assert.equal(evaluated.result.status, 'pass');
  assert.equal(evaluated.result.policy.maxResourceUnits, 768 * 768 * 20 * 2);
  assert.equal((await quality(event, { ...qualityInput, policy: { ...qualityInput.policy, maxResourceUnits: 123 } }))
    .result.policy.maxResourceUnits, 123);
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
  await assert.rejects(generate(event, { ...input, originSession: { project: 'Other', session: 'session-test' } }), /authorized/u);
  await assert.rejects(generate(event, { ...input, originSession: { project: '../bad', session: 'session-test' } }));
  await generate(event, { ...input, originSession: { project: 'Sample', session: 'session-test' } });
  assert.deepEqual(calls.at(-1).originSession, { project: 'Sample', session: 'session-test' });
  await generate(event, { ...input, workflowId: '12345678-1234-4234-8234-123456789abc', workflowVersion: 2 });
  assert.equal(calls.at(-1).workflowVersion, 2);
  const importReference = handlers.get('ataraxia:generated-images:import-reference');
  await assert.rejects(importReference({ ...event, sender: { id: 2 } }));
  assert.deepEqual(await importReference(event), { cancelled: false, result: { id: 'imported', bytes: 9 } });
  const favorite = handlers.get('ataraxia:generated-images:favorite'), imageId = '12345678-1234-4234-8234-123456789abc';
  const attach = handlers.get('ataraxia:generated-images:attach');
  assert.throws(() => attach({ ...event, sender: { id: 2 } }, 'Sample', 'session-test', imageId));
  assert.throws(() => attach(event, 'Sample', 'session-test', '../bad'));
  assert.deepEqual(await attach(event, 'Sample', 'session-test', imageId), { projectName: 'Sample', sessionId: 'session-test', imageId });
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

test('場面生成の取消は一致する操作だけに作用し確認前の取消で生成しない', async () => {
  const handlers = new Map(), window = { webContents: { id: 1, getURL: () => 'file:///app' } };
  const event = { sender: { id: 1 }, senderFrame: { parent: null, url: 'file:///app' } };
  let confirm, calls = 0;
  const dispose = registerGeneratedImagesIpc({ ipcMain: { handle: (name, fn) => handlers.set(name, fn), removeHandler: name => handlers.delete(name) },
    getMainWindow: () => window, confirmGeneration: () => new Promise(resolve => { confirm = resolve; }), chooseExport: async () => null,
    images: { generate: async () => { calls++; }, list() {}, read() {}, exportTo() {}, jobs() {}, retry() {}, cancelJob() {} } });
  const generate = handlers.get('ataraxia:generated-images:generate-scene'), cancel = handlers.get('ataraxia:generated-images:cancel-scene');
  const id = '12345678-1234-4234-8234-123456789abc', other = '12345678-1234-4234-8234-123456789abd';
  const request = { modelId: 'sdxl-base-1', prompt: 'synthetic', width: 768, height: 768, steps: 20, cfg: 6, seed: 1 };
  await assert.rejects(generate(event, { id, request: { ...request, count: 2 } }));
  await assert.rejects(generate({ ...event, sender: { id: 2 } }, { id, request }));
  const pending = generate(event, { id, request });
  assert.equal(cancel(event, other), false);
  assert.equal(cancel(event, id), true);
  confirm(true);
  assert.deepEqual(await pending, { cancelled: true });
  assert.equal(calls, 0); assert.equal(cancel(event, id), false);
  assert.throws(() => cancel({ ...event, sender: { id: 2 } }, id));
  dispose();
});
