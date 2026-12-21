import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateObservedWorkflowActions } from '../../scripts/workflow-observation-actions.js';

test('読取結果を次の判断へ渡し書込みは既存の承認経路へ戻す', async () => {
  const reads = [];
  const result = await evaluateObservedWorkflowActions({ allowedPaths: ['a.txt', 'b.txt'], maxReads: 2,
    read: async (path) => { reads.push(path); return `synthetic ${path}`; },
    next: (observations) => observations.length === 0 ? { type: 'read', path: 'a.txt' }
      : observations.length === 1 && observations[0].text.includes('a.txt') ? { type: 'read', path: 'b.txt' }
        : { type: 'write', path: 'a.txt' } });
  assert.deepEqual(reads, ['a.txt', 'b.txt']);
  assert.equal(result.status, 'approval_required');
  assert.equal(result.observations.length, 2);
  assert.doesNotMatch(JSON.stringify(result), /synthetic/u);
  assert.ok(result.observations.every((item) => /^[a-f0-9]{64}$/u.test(item.source_id)));
});

test('対象外・予算・取消では読取を開始しない', async () => {
  let reads = 0;
  const options = { allowedPaths: ['a.txt'], maxReads: 1, read: async () => { reads++; return 'x'; } };
  assert.equal((await evaluateObservedWorkflowActions({ ...options, next: () => ({ type: 'read', path: '../secret' }) })).status, 'denied');
  assert.equal((await evaluateObservedWorkflowActions({ ...options, maxReads: 0, next: () => ({ type: 'read', path: 'a.txt' }) })).status, 'budget_exhausted');
  const controller = new AbortController();
  controller.abort();
  assert.equal((await evaluateObservedWorkflowActions({ ...options, signal: controller.signal, next: () => ({ type: 'read', path: 'a.txt' }) })).status, 'cancelled');
  assert.equal(reads, 0);
});

test('読取拒否・重複・途中取消後は追加読取を行わない', async () => {
  const base = { allowedPaths: ['a.txt'], maxReads: 2, next: () => ({ type: 'read', path: 'a.txt' }) };
  const denied = await evaluateObservedWorkflowActions({ ...base,
    read: async () => { throw Object.assign(new Error('private'), { code: 'EACCES' }); } });
  assert.equal(denied.status, 'denied');
  assert.doesNotMatch(JSON.stringify(denied), /private/u);
  let reads = 0;
  const duplicate = await evaluateObservedWorkflowActions({ ...base, read: async () => { reads++; return 'x'; } });
  assert.equal(duplicate.status, 'duplicate');
  assert.equal(reads, 1);
  const controller = new AbortController();
  const cancelled = await evaluateObservedWorkflowActions({ ...base, signal: controller.signal,
    read: async () => { controller.abort(); return 'x'; } });
  assert.equal(cancelled.status, 'cancelled');
  assert.deepEqual(cancelled.observations, []);
});
