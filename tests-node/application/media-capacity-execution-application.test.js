import test from 'node:test';
import assert from 'node:assert/strict';
import { createMediaCapacityApplication } from '../../src/application/media-capacity-application.js';
import { createMediaCapacityExecutionApplication } from '../../src/application/media-capacity-execution-application.js';

const requirements = { ram_bytes: 10, vram_bytes: 5, storage_bytes: 10, temporary_bytes: 5 };
const snapshot = (free = 100) => ({
  gpu_inventory: 'complete', gpus: [{ id: 'gpu', name: 'GPU', free_bytes: free, total_bytes: 100 }],
  ram: { free_bytes: free }, storage: [
    { kind: 'destination', volume_id: 'a', free_bytes: free },
    { kind: 'temporary', volume_id: 'a', free_bytes: free }
  ]
});
const request = (phase) => ({ phase, paths: { destination: 'a', temporary: 'b' }, requirements: { ...requirements } });

test('each operation observes capacity immediately before execution', async () => {
  const events = [];
  let free = 100;
  const checkCapacity = createMediaCapacityApplication({ observe: async () => {
    events.push('observe'); return snapshot(free);
  } });
  const operations = Object.fromEntries(['acquisition', 'extraction', 'generation'].map((phase) =>
    [phase, { prepare: (input) => ({ ...input, input: phase }),
      execute: async (value) => { events.push(value); } }]));
  const execute = createMediaCapacityExecutionApplication({ checkCapacity, operations });
  await execute(request('acquisition'));
  await execute(request('extraction'));
  free = 1;
  await assert.rejects(execute(request('generation')), (error) => {
    assert.equal(error.code, 'MEDIA_CAPACITY_UNAVAILABLE');
    assert.equal(error.assessment.status, 'insufficient');
    return true;
  });
  assert.deepEqual(events, ['observe', 'acquisition', 'observe', 'extraction', 'observe']);
});

test('cancellation after observation and unsupported operations have no side effects', async () => {
  const controller = new AbortController();
  let called = false;
  const execute = createMediaCapacityExecutionApplication({
    checkCapacity: async () => { controller.abort(); return { status: 'available' }; },
    operations: { generation: { prepare: (input) => input, execute: () => { called = true; } } }
  });
  await assert.rejects(execute(request('generation'), { signal: controller.signal }), { name: 'AbortError' });
  await assert.rejects(execute(request('acquisition')), TypeError);
  assert.equal(called, false);
});

test('request mutations during observation cannot change the executed input', async () => {
  const input = request('generation');
  const execute = createMediaCapacityExecutionApplication({
    checkCapacity: async () => {
      input.paths.destination = 'changed'; input.requirements.ram_bytes = 1000;
      return { status: 'available', gpu_ids: ['gpu'] };
    },
    operations: { generation: { prepare: (value) => ({ ...value, input: value }), execute: (checked) => checked } }
  });
  const result = await execute(input);
  assert.equal(result.paths.destination, 'a');
  assert.equal(result.requirements.ram_bytes, 10);
});

test('capacity requirements come from the trusted operation, not the request', async () => {
  let called = false;
  const execute = createMediaCapacityExecutionApplication({
    checkCapacity: createMediaCapacityApplication({ observe: async () => snapshot(20) }),
    operations: { generation: {
      prepare: () => ({ paths: { destination: 'a', temporary: 'b' },
        requirements: { ...requirements, ram_bytes: 50 }, input: 'trusted artifact' }),
      execute: () => { called = true; }
    } }
  });
  await assert.rejects(execute({ phase: 'generation', requirements: { ...requirements, ram_bytes: 0 } }),
    { code: 'MEDIA_CAPACITY_UNAVAILABLE' });
  assert.equal(called, false);
});

test('execution receives the GPU approved by the fresh capacity assessment', async () => {
  const execute = createMediaCapacityExecutionApplication({
    checkCapacity: createMediaCapacityApplication({ observe: async () => snapshot() }),
    operations: { generation: {
      prepare: () => ({ ...request('generation'), requirements: { ...requirements, gpu_id: 'gpu' }, input: 'plan' }),
      execute: (input, { gpuId }) => ({ input, gpuId })
    } }
  });
  assert.deepEqual(await execute(request('generation')), { input: 'plan', gpuId: 'gpu' });
});

test('execution refuses a missing or mismatched GPU approval', async () => {
  let called = false;
  for (const gpu_ids of [undefined, ['other']]) {
    const execute = createMediaCapacityExecutionApplication({
      checkCapacity: async () => ({ status: 'available', gpu_ids }),
      operations: { generation: {
        prepare: () => ({ ...request('generation'), requirements: { ...requirements, gpu_id: 'gpu' }, input: 'plan' }),
        execute: () => { called = true; }
      } }
    });
    await assert.rejects(execute(request('generation')), TypeError);
  }
  assert.equal(called, false);
});
