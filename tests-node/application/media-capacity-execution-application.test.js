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
    [phase, async () => { events.push(phase); }]));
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
    operations: { generation: () => { called = true; } }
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
      return { status: 'available' };
    },
    operations: { generation: (checked) => checked }
  });
  const result = await execute(input);
  assert.equal(result.paths.destination, 'a');
  assert.equal(result.requirements.ram_bytes, 10);
});
