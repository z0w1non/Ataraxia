import test from 'node:test';
import assert from 'node:assert/strict';
import { getCurrentWorkspaceChanges } from '../../src/domain/workspace-change-evidence.js';

test('同一Core実行の確定操作を集約し、失敗・以前の実行・相殺された作成を除外する', () => {
  const executor = (operations, status = 'complete') => ({ role: 'executor', status,
    files_changed: operations.map(({ path }) => path), file_operations: operations });
  const result = getCurrentWorkspaceChanges([
    executor([{ path: 'old.md', action: 'create' }]), { role: 'core', status: 'complete' },
    executor([{ path: 'Docs/A.md', action: 'create' }, { path: 'b.md', action: 'delete' }, { path: 'temp.md', action: 'create' }]),
    { role: 'reviewer', status: 'complete' },
    executor([{ path: 'docs/a.md', action: 'modify' }, { path: 'b.md', action: 'create' }, { path: 'temp.md', action: 'delete' }]),
    executor([{ path: 'failed.md', action: 'create' }], 'failed'),
  ]);
  assert.deepEqual(result.operations, [{ path: 'docs/a.md', action: 'create' }, { path: 'b.md', action: 'modify' }]);
  assert.equal(result.changed.has('docs/a.md'), true);
  assert.equal(result.changed.has('old.md'), false);
  assert.equal(result.changed.has('failed.md'), false);
});
