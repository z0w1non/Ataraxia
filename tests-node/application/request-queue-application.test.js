import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequestQueueApplication } from '../../src/application/request-queue-application.js';

test('exposes session-scoped queue operations and dispatches only after successful same-session completion', () => {
  const app = createRequestQueueApplication({ newId: () => 'queue-1', now: () => new Date('2026-12-10T00:00:00Z') });
  const added = app.enqueue({ projectName: 'Research', sessionId: 'session-1', request: 'next step' });
  assert.equal(app.list({ projectName: 'research', sessionId: 'SESSION-1' }).length, 1);
  assert.equal(app.resolveDispatch({ succeeded: false, projectName: 'Research', sessionId: 'session-1' }).shouldDispatch, false);
  const decision = app.resolveDispatch({ succeeded: true, projectName: 'Research', sessionId: 'session-1', selectedProjectName: 'Research', selectedSessionId: 'session-1' });
  assert.equal(decision.item.id, added.id);
  assert.equal(app.dequeueAfterSuccessfulRun({ succeeded: true, projectName: 'Research', sessionId: 'session-1', id: added.id }).id, added.id);
  assert.equal(app.list({ projectName: 'Research', sessionId: 'session-1' }).length, 0);
});

test('does not dispatch or mutate a queue when the active draft, project dialog, or selected session blocks it', () => {
  const app = createRequestQueueApplication({ newId: () => 'queue-1', now: () => new Date() });
  app.enqueue({ projectName: 'Research', sessionId: 'session-1', request: 'next step' });
  for (const condition of [{ draft: 'keep me' }, { pendingProjectDialog: true }, { selectedSessionId: 'session-2' }, { selectedProjectName: 'Other' }]) {
    assert.equal(app.resolveDispatch({ succeeded: true, projectName: 'Research', sessionId: 'session-1', selectedProjectName: 'Research', selectedSessionId: 'session-1', ...condition }).shouldDispatch, false);
  }
  assert.equal(app.list({ projectName: 'Research', sessionId: 'session-1' }).length, 1);
});

test('editing and removing queued requests require the owning session identity', () => {
  const app = createRequestQueueApplication({ newId: () => 'queue-1', now: () => new Date() });
  const item = app.enqueue({ projectName: 'Research', sessionId: 'session-1', request: 'original' });
  assert.throws(() => app.update({ projectName: 'Research', sessionId: 'session-2', id: item.id, request: 'other' }), { code: 'QUEUED_REQUEST_NOT_FOUND' });
  assert.equal(app.update({ projectName: 'Research', sessionId: 'session-1', id: item.id, request: 'edited' }).request, 'edited');
  assert.equal(app.remove({ projectName: 'Research', sessionId: 'session-1', id: item.id }).request, 'edited');
});
test('終了確認用の件数は全セッションの未実行依頼を数え、削除後に減る', () => {
  let id = 0;
  const queue = createRequestQueueApplication({ newId: () => String(++id), now: () => new Date('2026-01-01T00:00:00Z') });
  const first = queue.enqueue({ projectName: 'A', sessionId: 'one', request: 'first' });
  queue.enqueue({ projectName: 'B', sessionId: 'two', request: 'second' });
  assert.equal(queue.pendingCount(), 2);
  queue.remove({ projectName: 'A', sessionId: 'one', id: first.id });
  assert.equal(queue.pendingCount(), 1);
});
