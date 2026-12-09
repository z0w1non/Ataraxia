import test from 'node:test';
import assert from 'node:assert/strict';
import { orderRecentSessions } from '../../src/domain/recent-sessions.js';

const record = (id, { projectName = 'Alpha', pinned = false, unread = false, archived = false, at = '2026-12-01T00:00:00.000Z' } = {}) => ({
  projectName, session: { id, pinned, unread, archived }, lastRequestAt: at,
});

test('recent sessions order pinned unread, pinned read, unpinned unread, then capped unpinned read', () => {
  const ordered = orderRecentSessions([
    record('old-read', { at: '2026-11-01T00:00:00.000Z' }),
    record('pinned-read', { pinned: true, at: '2026-11-02T00:00:00.000Z' }),
    record('unread', { unread: true, at: '2026-11-03T00:00:00.000Z' }),
    record('pinned-unread-old', { pinned: true, unread: true, at: '2026-11-04T00:00:00.000Z' }),
    record('pinned-unread-new', { pinned: true, unread: true, at: '2026-11-05T00:00:00.000Z' }),
    record('new-read', { at: '2026-11-06T00:00:00.000Z' }),
  ], 1);
  assert.deepEqual(ordered.map(({ session }) => session.id), [
    'pinned-unread-new', 'pinned-unread-old', 'pinned-read', 'unread', 'new-read',
  ]);
});

test('archived sessions are excluded and a zero limit retains pinned and unread sessions', () => {
  const ordered = orderRecentSessions([
    record('pinned', { pinned: true }), record('unread', { unread: true }),
    record('archived', { pinned: true, unread: true, archived: true }), record('read'),
  ], 0);
  assert.deepEqual(ordered.map(({ session }) => session.id), ['pinned', 'unread']);
});

test('invalid list input and nonnegative limit are rejected deterministically', () => {
  assert.throws(() => orderRecentSessions(null, 5), /array/i);
  assert.throws(() => orderRecentSessions([], -1), RangeError);
  assert.throws(() => orderRecentSessions([], 1.5), RangeError);
});
