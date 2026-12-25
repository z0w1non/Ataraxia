import test from 'node:test';
import assert from 'node:assert/strict';
import { createMediaCapacityApplication } from '../../src/application/media-capacity-application.js';

test('rechecks every phase and only suggests alternatives that fit', async () => {
  let calls = 0;
  const check = createMediaCapacityApplication({ observe: async () => ({
    gpu_inventory: 'complete', gpus: [], ram: { free_bytes: ++calls === 1 ? 10 : 4 },
    storage: [{ kind: 'destination', volume_id: 'a', free_bytes: 100 },
      { kind: 'temporary', volume_id: 'b', free_bytes: 100 }]
  }) });
  const requirements = { ram_bytes: 8, vram_bytes: 0, storage_bytes: 20, temporary_bytes: 10 };
  const input = { paths: {}, requirements, alternatives: [{ id: 'small', requirements: { ...requirements, ram_bytes: 3 } }] };
  assert.equal((await check({ ...input, phase: 'acquisition' })).status, 'available');
  const later = await check({ ...input, phase: 'generation' });
  assert.equal(later.status, 'insufficient');
  assert.deepEqual(later.available_alternatives, ['small']);
  assert.equal(calls, 2);
  await assert.rejects(check({ ...input, phase: 'install' }), TypeError);
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(check({ ...input, phase: 'extraction' }, { signal: controller.signal }), { name: 'AbortError' });
  assert.equal(calls, 2);
});
