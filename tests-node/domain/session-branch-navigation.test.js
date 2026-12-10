import test from 'node:test';
import assert from 'node:assert/strict';
import { getSessionBranchNavigation } from '../../src/domain/session-branch-navigation.js';

test('builds the current session branch family in parent-first order with safe navigation labels', () => {
  const result = getSessionBranchNavigation([
    { id: 'root', title: 'Root' },
    { id: 'child-a', title: 'Child A', parent_session_id: 'root' },
    { id: 'child-b', title: '', parent_session_id: 'root' },
    { id: 'grandchild', title: 'Grandchild', parent_session_id: 'child-a', workspace_path: 'C:/private/workspace' },
    { id: 'unrelated', title: 'Other' },
  ], 'child-a');

  assert.deepEqual(result, {
    root_id: 'root', current_id: 'child-a', can_navigate: true, reason: 'available',
    sessions: [
      { id: 'root', title: 'Root', navigation_depth: 0, navigation_label: 'Root', is_current: false },
      { id: 'child-a', title: 'Child A', parent_session_id: 'root', navigation_depth: 1,
        navigation_label: '  Child A', is_current: true },
      { id: 'child-b', title: '', parent_session_id: 'root', navigation_depth: 1,
        navigation_label: '  child-b', is_current: false },
      { id: 'grandchild', title: 'Grandchild', parent_session_id: 'child-a', navigation_depth: 2,
        navigation_label: '    Grandchild', is_current: false },
    ],
  });
  assert.equal(JSON.stringify(result).includes('private'), false);
});

test('returns a singleton for missing sessions and does not create navigation for an unrelated session', () => {
  const sessions = [{ id: 'session-a', title: 'A' }, { id: 'session-b', title: 'B' }];
  assert.deepEqual(getSessionBranchNavigation(sessions, 'session-a'), {
    root_id: 'session-a', current_id: 'session-a', can_navigate: false, reason: 'single_session',
    sessions: [{ id: 'session-a', title: 'A', navigation_depth: 0, navigation_label: 'A', is_current: true }],
  });
  assert.deepEqual(getSessionBranchNavigation(sessions, 'missing'), {
    root_id: '', current_id: 'missing', can_navigate: false, reason: 'session_not_found', sessions: [],
  });
});

test('detects cyclic ancestry without exposing or traversing the corrupt branch family', () => {
  const result = getSessionBranchNavigation([
    { id: 'cycle-a', title: 'A', parent_session_id: 'cycle-b' },
    { id: 'cycle-b', title: 'B', parent_session_id: 'cycle-a' },
  ], 'cycle-a');
  assert.equal(result.can_navigate, false);
  assert.equal(result.reason, 'cyclic_relationship');
  assert.deepEqual(result.sessions.map(({ id, is_current }) => ({ id, is_current })), [{ id: 'cycle-a', is_current: true }]);
});

test('rejects invalid identifiers, duplicate sessions, and non-array session input', () => {
  assert.throws(() => getSessionBranchNavigation(null, 'session-a'), { code: 'SESSION_BRANCH_INPUT_INVALID' });
  assert.throws(() => getSessionBranchNavigation([], ''), { code: 'SESSION_BRANCH_INPUT_INVALID' });
  assert.throws(() => getSessionBranchNavigation([{ id: 'same' }, { id: 'SAME' }], 'same'),
    { code: 'SESSION_BRANCH_DUPLICATE_ID' });
});
