import { assessMediaResourcePolicy, compareMediaResourcePolicies, isMediaComputeShortage } from '../../src/domain/media-resource-policy.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { assessMediaCapacity, mediaCapacityFailureReason } from '../../src/domain/media-capacity.js';

test('生成失敗の案内は観測した保存容量、GPU 使用、メモリ不足、確認不能を区別する', () => {
  assert.equal(mediaCapacityFailureReason({ checks: [{ kind: 'shared_storage', status: 'insufficient' }] }), 'storage');
  assert.equal(mediaCapacityFailureReason({ gpu_state: 'contended' }), 'gpu_busy');
  assert.equal(mediaCapacityFailureReason({ checks: [{ kind: 'vram', status: 'insufficient' }] }), 'gpu_limit');
  assert.equal(mediaCapacityFailureReason({ checks: [{ kind: 'ram', status: 'insufficient' }] }), 'memory');
  assert.equal(mediaCapacityFailureReason({ checks: [{ kind: 'vram', status: 'unknown' }] }), 'capacity_unknown');
  assert.equal(mediaCapacityFailureReason(undefined), 'capacity');
});

const requirements = { ram_bytes: 10, vram_bytes: 8, storage_bytes: 30, temporary_bytes: 20 };
const snapshot = () => ({
  gpu_inventory: 'complete',
  gpus: [{ id: 'gpu1', name: 'GPU 1', total_bytes: 16, free_bytes: 12 }],
  ram: { total_bytes: 50, free_bytes: 20 },
  storage: [{ kind: 'destination', volume_id: 'a', free_bytes: 60 },
    { kind: 'temporary', volume_id: 'a', free_bytes: 60 }]
});

test('会話退避で改善し得るRAM・VRAM不足だけを区別する', () => {
  const checks = [{ kind: 'ram', status: 'insufficient' }, { kind: 'vram', status: 'available' },
    { kind: 'shared_storage', status: 'available' }];
  assert.equal(isMediaComputeShortage({ status: 'insufficient', gpu_state: 'available', checks }), true);
  assert.equal(isMediaComputeShortage({ status: 'insufficient', checks }), false);
  assert.equal(isMediaComputeShortage({ status: 'insufficient', checks: [...checks, { kind: 'destination', status: 'insufficient' }] }), false);
  assert.equal(isMediaComputeShortage({ status: 'insufficient', checks: [...checks, { kind: 'temporary', status: 'unknown' }] }), false);
  assert.equal(isMediaComputeShortage({ status: 'available', checks }), false);
  assert.equal(isMediaComputeShortage({ status: 'insufficient', checks: [checks[0]] }), false);
  assert.equal(isMediaComputeShortage({ status: 'insufficient', gpu_state: 'cpu_only', checks }), false);
  assert.equal(isMediaComputeShortage({ status: 'insufficient', gpu_state: 'insufficient', checks }), false);
  assert.equal(isMediaComputeShortage({ status: 'insufficient', gpu_state: 'contended', checks }), true);
  assert.equal(isMediaComputeShortage(null), false);
});

test('shared storage combines requirements and selects a single GPU without pooling', () => {
  const data = snapshot();
  assert.equal(assessMediaCapacity(data, requirements).status, 'available');
  data.storage[1].free_bytes = 40;
  data.gpus = [{ id: 'a', name: 'A', total_bytes: 7, free_bytes: 5 },
    { id: 'b', name: 'B', total_bytes: 7, free_bytes: 5 }];
  const result = assessMediaCapacity(data, requirements);
  assert.equal(result.status, 'insufficient');
  assert.equal(result.gpu_state, 'insufficient');
  assert.equal(result.checks.find((item) => item.kind === 'shared_storage').status, 'insufficient');
});

test('distinguishes unknown, CPU-only, contended and separate volumes', () => {
  const data = snapshot();
  data.gpus[0].free_bytes = 4;
  assert.equal(assessMediaCapacity(data, requirements).gpu_state, 'contended');
  data.gpus[0].free_bytes = null;
  assert.equal(assessMediaCapacity(data, requirements).status, 'unknown');
  data.gpus = [];
  assert.equal(assessMediaCapacity(data, requirements).gpu_state, 'cpu_only');
  data.gpu_inventory = 'unknown';
  assert.equal(assessMediaCapacity(data, requirements).gpu_state, 'unknown');
  data.storage = [{ kind: 'destination', volume_id: 'a', free_bytes: 35 },
    { kind: 'temporary', volume_id: 'b', free_bytes: 25 }];
  assert.equal(assessMediaCapacity(data, { ...requirements, vram_bytes: 0 }).status, 'available');
  data.storage[1].volume_id = null;
  assert.equal(assessMediaCapacity(data, { ...requirements, vram_bytes: 0 }).status, 'insufficient');
});

test('rejects invalid and duplicate observations and unsafe byte counts', () => {
  const data = snapshot();
  data.gpus.push(data.gpus[0]);
  assert.throws(() => assessMediaCapacity(data, requirements), TypeError);
  assert.throws(() => assessMediaCapacity(snapshot(), { ...requirements, ram_bytes: -1 }), TypeError);
  assert.throws(() => assessMediaCapacity(snapshot(), { ...requirements, storage_bytes: Number.MAX_SAFE_INTEGER }), TypeError);
});

test('distinguishes known contention, unknown capacity and provable hardware limits', () => {
  const data = snapshot();
  data.gpus = [{ id: 'a', name: 'A', total_bytes: null, free_bytes: 4 }];
  assert.equal(assessMediaCapacity(data, requirements).gpu_state, 'unknown');
  assert.equal(assessMediaCapacity(data, requirements).status, 'unknown');
  data.gpus[0].total_bytes = 6;
  data.gpus[0].free_bytes = null;
  assert.equal(assessMediaCapacity(data, requirements).gpu_state, 'insufficient');
  assert.equal(assessMediaCapacity(data, requirements).status, 'insufficient');
  data.gpus.push({ id: 'b', name: 'B', total_bytes: 16, free_bytes: 4 });
  data.gpus.push({ id: 'c', name: 'C', total_bytes: null, free_bytes: null });
  const result = assessMediaCapacity(data, requirements);
  assert.equal(result.gpu_state, 'contended');
  assert.equal(result.status, 'unknown');
  data.gpus[2].free_bytes = 9;
  assert.equal(assessMediaCapacity(data, requirements).gpu_state, 'available');
});

test('a requested GPU cannot be replaced by capacity on a different device', () => {
  const data = snapshot();
  data.gpus = [{ id: 'a', name: 'A', total_bytes: 20, free_bytes: 2 },
    { id: 'b', name: 'B', total_bytes: 100, free_bytes: 100 }];
  const result = assessMediaCapacity(data, { ...requirements, gpu_id: 'a' });
  assert.equal(result.status, 'insufficient');
  assert.equal(result.gpu_state, 'contended');
  assert.deepEqual(result.gpu_ids, []);
  assert.equal(assessMediaCapacity(data, { ...requirements, gpu_id: 'missing' }).status, 'insufficient');
  data.gpu_inventory = 'unknown';
  assert.equal(assessMediaCapacity(data, { ...requirements, gpu_id: 'missing' }).status, 'unknown');
  assert.throws(() => assessMediaCapacity(data, { ...requirements, gpu_id: '' }), TypeError);
});

test('メディア資源方針は所有外や実行中の会話を退避対象にしない', () => {
  const observation = { capacity: 'insufficient', conversation: { state: 'idle', owned: true }, afterOffload: 'available' };
  const comparison = compareMediaResourcePolicies(observation);
  assert.equal(comparison.find(item => item.policy === 'generation_first').action, 'offload');
  assert.equal(comparison.find(item => item.policy === 'automatic').action, 'offload');
  assert.equal(comparison.find(item => item.policy === 'manual').action, 'confirm');
  for (const conversation of [{ state: 'idle', owned: false }, { state: 'busy', owned: true }, { state: 'unknown', owned: true }]) {
    assert.ok(compareMediaResourcePolicies({ ...observation, conversation }).every(item => item.action !== 'offload'));
  }
  assert.equal(assessMediaResourcePolicy('conversation_first', { ...observation, capacity: 'available',
    conversation: { state: 'busy', owned: true } }).action, 'wait');
  assert.equal(assessMediaResourcePolicy('low_memory', { ...observation, capacity: 'available' }).action, 'offload');
  assert.equal(assessMediaResourcePolicy('concurrent', { ...observation, capacity: 'available' }).action, 'run');
  assert.throws(() => assessMediaResourcePolicy('unknown', observation));
});
