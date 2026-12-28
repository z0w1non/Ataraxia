import test from 'node:test';
import assert from 'node:assert/strict';
import { allocateMediaDevice } from '../../src/domain/media-device-allocation.js';
import { createMediaDevicePool } from '../../src/application/media-device-pool.js';

const snapshot = { freeRam: 100, cpuSlots: 1, gpus: [{ id: 'GPU-a', freeVram: 20 }, { id: 'GPU-b', freeVram: 30 }] };
test('GPU は予約を差し引き、CPU と複数 GPU を個別に割り当てる', () => {
  const request = { device: 'gpu', ram: 10, vram: 15 };
  const first = allocateMediaDevice(request, snapshot).reservation;
  assert.equal(first.gpuId, 'GPU-b');
  const second = allocateMediaDevice(request, snapshot, [first]).reservation;
  assert.equal(second.gpuId, 'GPU-a');
  assert.equal(allocateMediaDevice({ ...request, gpuId: 'GPU-b', vram: 16 }, snapshot, [first]).status, 'waiting');
  assert.equal(allocateMediaDevice({ device: 'cpu', ram: 1, vram: 0 }, snapshot, [{ device: 'cpu', ram: 1, vram: 0 }]).reason, 'cpu');
  assert.equal(allocateMediaDevice(request, { ...snapshot, freeRam: null }).reason, 'ram');
});
test('実行失敗と取消でも予約を返し、同時要求で同じ GPU を過剰予約しない', async () => {
  let finish;
  const hold = new Promise(resolve => { finish = resolve; });
  const execute = createMediaDevicePool({ observe: async () => snapshot,
    async run(_reservation, input) { if (input === 'hold') await hold; if (input === 'fail') throw new Error('failed'); return input; } });
  const request = { device: 'gpu', gpuId: 'GPU-a', ram: 10, vram: 20 };
  const first = execute(request, 'hold');
  await assert.rejects(execute(request, 'other'), /unavailable/u);
  finish(); await first;
  await assert.rejects(execute(request, 'fail'), /failed/u);
  assert.equal(await execute(request, 'next'), 'next');
});
