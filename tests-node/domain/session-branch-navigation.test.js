import test from 'node:test';
import assert from 'node:assert/strict';
import { getSessionBranchNavigation, getSessionBranchTree } from '../../src/domain/session-branch-navigation.js';

test('一覧は親の直後に子孫を並べ、孤立と循環を独立した行として保持する', () => {
  const sessions = [{ id: 'child', parent_session_id: 'root' }, { id: 'root' },
    { id: 'grandchild', parent_session_id: 'child' }, { id: 'sibling', parent_session_id: 'root' },
    { id: 'orphan', parent_session_id: 'missing' }, { id: 'cycle-a', parent_session_id: 'cycle-b' },
    { id: 'cycle-b', parent_session_id: 'cycle-a' }];
  assert.deepEqual(getSessionBranchTree(sessions).map(({ id, branch_depth, branch_child_count }) =>
    [id, branch_depth, branch_child_count]), [
    ['root', 0, 2], ['child', 1, 1], ['grandchild', 2, 0], ['sibling', 1, 0],
    ['orphan', 0, 0], ['cycle-a', 0, 0], ['cycle-b', 0, 0],
  ]);
  assert.equal(Object.hasOwn(sessions[0], 'branch_depth'), false);
  assert.throws(() => getSessionBranchTree([{ id: 'same' }, { id: 'SAME' }]), { code: 'SESSION_BRANCH_DUPLICATE_ID' });
});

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

test('keeps branch navigation in legacy breadth-first order with depths for the tree view', () => {
  const result = getSessionBranchNavigation([
    { id: 'root' }, { id: 'child-a', parent_session_id: 'root' },
    { id: 'child-b', parent_session_id: 'root' }, { id: 'grandchild', parent_session_id: 'child-a' },
  ], 'grandchild');
  assert.deepEqual(result.sessions.map(({ id, navigation_depth }) => [id, navigation_depth]),
    [['root', 0], ['child-a', 1], ['child-b', 1], ['grandchild', 2]]);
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
