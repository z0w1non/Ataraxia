import test from 'node:test';
import assert from 'node:assert/strict';
import { assessMediaCapacity } from '../../src/domain/media-capacity.js';
import type { MediaCapacitySnapshot, MediaCapacityRequirements } from '../../src/domain/media-capacity-types.js';

const snapshot: MediaCapacitySnapshot = {
  gpu_inventory: 'complete', gpus: [{ id: 'gpu', name: 'Synthetic', free_bytes: 10, total_bytes: 20 }],
  ram: { free_bytes: 20 }, storage: [
    { kind: 'destination', volume_id: 'one', free_bytes: 20 },
    { kind: 'temporary', volume_id: 'one', free_bytes: 20 },
  ],
};
const requirements: MediaCapacityRequirements = { ram_bytes: 5, vram_bytes: 10, storage_bytes: 8, temporary_bytes: 8 };

test('typed capacity contract preserves shared-volume and GPU decisions', () => {
  assert.equal(assessMediaCapacity(snapshot, requirements).status, 'available');
  assert.equal(assessMediaCapacity(snapshot, { ...requirements, temporary_bytes: 13 }).status, 'insufficient');
  assert.equal(assessMediaCapacity({ ...snapshot, gpus: [{ ...snapshot.gpus[0], free_bytes: null }] }, requirements).status, 'unknown');
});
