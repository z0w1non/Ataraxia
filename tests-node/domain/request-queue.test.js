import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequestQueue, addQueuedRequest, listQueuedRequests, getRequestQueueActionState,
  resolveQueuedRequestDispatch, updateQueuedRequest, removeQueuedRequest } from '../../src/domain/request-queue.js';

test('keeps queued requests isolated by session and returns immutable FIFO snapshots', () => {
  const queue = createRequestQueue({ newId: (() => { let id = 0; return () => `q-${++id}`; })(),
    now: () => new Date('2026-12-10T00:00:00Z') });
  const first = addQueuedRequest(queue, { sessionKey: 'Alpha\0session-1', request: ' first ' });
  const second = addQueuedRequest(queue, { sessionKey: 'Alpha\0session-1', request: 'second' });
  addQueuedRequest(queue, { sessionKey: 'Alpha\0session-2', request: 'other session' });
  first.request = 'mutated external copy';
  assert.deepEqual(listQueuedRequests(queue, 'alpha\0SESSION-1').map((item) => item.request), ['first', 'second']);
  assert.equal(listQueuedRequests(queue, 'Alpha\0session-1')[0].order, 1);
  assert.equal(second.enqueuedAt, '2026-12-10T00:00:00.000Z');
});

test('validates queued text and workspace-relative attachment hash snapshots before mutation', () => {
  const queue = createRequestQueue({ newId: () => 'q-1', now: () => new Date() });
  assert.throws(() => addQueuedRequest(queue, { sessionKey: 'p\0s', request: null }), { code: 'QUEUED_REQUEST_INVALID' });
  assert.throws(() => addQueuedRequest(queue, { sessionKey: 'p\0s', request: 'x', referencePaths: ['../secret.txt'] }), { code: 'QUEUED_REQUEST_ATTACHMENT_INVALID' });
  assert.throws(() => addQueuedRequest(queue, { sessionKey: 'p\0s', request: 'x', referencePaths: ['notes/a.txt'], referenceHashes: {} }), { code: 'QUEUED_REQUEST_ATTACHMENT_INVALID' });
  assert.throws(() => addQueuedRequest(queue, { sessionKey: 'p\0s', request: 'x', referencePaths: ['notes/a.txt'],
    referenceHashes: { 'notes/a.txt': 'a'.repeat(64), 'NOTES/A.TXT': 'b'.repeat(64) } }), { code: 'QUEUED_REQUEST_ATTACHMENT_INVALID' });
  assert.throws(() => addQueuedRequest(queue, { sessionKey: 'p\0s', request: 'x', mediaPaths: ['images\\cover.png'] }), { code: 'QUEUED_REQUEST_ATTACHMENT_INVALID' });
  assert.throws(() => addQueuedRequest(queue, { sessionKey: 'p\0s', request: 'x', referencePaths: ['notes\\plan.txt'], referenceHashes: { 'notes\\plan.txt': 'a'.repeat(64) } }), { code: 'QUEUED_REQUEST_ATTACHMENT_INVALID' });
  assert.equal(queue.items.length, 0);
});

test('空の依頼を順番待ちに追加し、完了後に取り出せる', () => {
  const queue = createRequestQueue({ newId: () => 'q-1', now: () => new Date() });
  assert.equal(getRequestQueueActionState(queue, 'p\0s', { workflowRunning: true, draft: '' }).enabled, true);
  const item = addQueuedRequest(queue, { sessionKey: 'p\0s', request: '' });
  assert.equal(resolveQueuedRequestDispatch(queue, { succeeded: true, completedSessionKey: 'p\0s', selectedSessionKey: 'p\0s' }).item.id, item.id);
});

test('requires an explicit eligible completed workflow before dispatching the FIFO request', () => {
  const queue = createRequestQueue({ newId: (() => { let id = 0; return () => `q-${++id}`; })(), now: () => new Date() });
  const queued = addQueuedRequest(queue, { sessionKey: 'p\0s', request: 'next' });
  assert.deepEqual(getRequestQueueActionState(queue, 'p\0s', { workflowRunning: true, draft: 'later' }),
    { mode: 'enqueue', visible: true, enabled: true, pendingCount: 1, nextItem: null });
  for (const conditions of [{ succeeded: false }, { pendingProjectDialog: true }, { draft: 'keep draft' }, { selectedSessionKey: 'p\0other' }]) {
    assert.equal(resolveQueuedRequestDispatch(queue, { succeeded: true, completedSessionKey: 'p\0s', selectedSessionKey: 'p\0s', ...conditions }).shouldDispatch, false);
  }
  const decision = resolveQueuedRequestDispatch(queue, { succeeded: true, completedSessionKey: 'p\0s', selectedSessionKey: 'P\0S' });
  assert.equal(decision.shouldDispatch, true);
  assert.equal(decision.item.id, queued.id);
});

test('edits and removes only the requested item without reordering remaining requests', () => {
  const queue = createRequestQueue({ newId: (() => { let id = 0; return () => `q-${++id}`; })(), now: () => new Date() });
  const first = addQueuedRequest(queue, { sessionKey: 'p\0s', request: 'first' });
  const second = addQueuedRequest(queue, { sessionKey: 'p\0s', request: 'second' });
  assert.equal(updateQueuedRequest(queue, first.id, ' edited ').request, 'edited');
  assert.equal(removeQueuedRequest(queue, first.id).request, 'edited');
  assert.deepEqual(listQueuedRequests(queue, 'p\0s').map((item) => item.id), [second.id]);
});

test('enforces queue capacity and unique IDs without incrementing order on rejection', () => {
  const queue = createRequestQueue({ newId: () => 'same-id', now: () => new Date(), maximumItems: 2 });
  const first = addQueuedRequest(queue, { sessionKey: 'p\0s', request: 'first' });
  assert.equal(first.order, 1);
  assert.throws(() => addQueuedRequest(queue, { sessionKey: 'p\0s', request: 'duplicate ID' }), { code: 'QUEUED_REQUEST_ID_INVALID' });
  assert.equal(queue.nextOrder, 1);
  const bounded = createRequestQueue({ newId: (() => { let id = 0; return () => `q-${++id}`; })(), now: () => new Date(), maximumItems: 1 });
  addQueuedRequest(bounded, { sessionKey: 'p\0s', request: 'first' });
  assert.throws(() => addQueuedRequest(bounded, { sessionKey: 'p\0s', request: 'full' }), { code: 'QUEUED_REQUEST_FULL' });
  assert.equal(bounded.nextOrder, 1);
});
