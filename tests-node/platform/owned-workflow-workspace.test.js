import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { lstat, readFile, realpath, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createOwnedWorkspace, isReparsePoint, removeOwnedWorkspace } from '../support/owned-workflow-workspace.js';

test('再解析ポイントと不正な所有識別子を拒否する', async () => {
  assert.equal(isReparsePoint({ isSymbolicLink: () => true }), true);
  assert.equal(isReparsePoint({ isSymbolicLink: () => false, attributes: 0x400 }), true);
  assert.equal(isReparsePoint({ isSymbolicLink: () => false, attributes: 0 }), false);
  await assert.rejects(createOwnedWorkspace(await realpath(os.tmpdir()), '../outside'), { code: 'WORKSPACE_PATH_UNSAFE' });
});

test('成功と失敗の後に所有確認済みの合成作業領域だけを削除する', async () => {
  const temporaryRoot = await realpath(os.tmpdir());
  for (const outcome of ['success', 'failure']) {
    const workspace = await createOwnedWorkspace(temporaryRoot, randomUUID().replaceAll('-', ''));
    try {
      await writeFile(path.join(workspace.path, 'synthetic.txt'), outcome, { flag: 'wx' });
      assert.equal(await removeOwnedWorkspace(workspace, false), false);
      assert.equal(await readFile(path.join(workspace.path, 'synthetic.txt'), 'utf8'), outcome);
    } finally { assert.equal(await removeOwnedWorkspace(workspace, true), true); }
    await assert.rejects(lstat(workspace.path), { code: 'ENOENT' });
  }
});

test('所有マーカーが異なる場合と別のルートを指定した場合は削除しない', async () => {
  const temporaryRoot = await realpath(os.tmpdir());
  const workspace = await createOwnedWorkspace(temporaryRoot, randomUUID().replaceAll('-', ''));
  try {
    await assert.rejects(removeOwnedWorkspace({ ...workspace, temporaryRoot: path.join(temporaryRoot, 'other-root') }, true));
    await writeFile(workspace.ownerPath, 'unowned');
    await assert.rejects(removeOwnedWorkspace(workspace, true), { code: 'WORKSPACE_OWNER_MISMATCH' });
    assert.ok((await lstat(workspace.path)).isDirectory());
  } finally {
    await writeFile(workspace.ownerPath, `${workspace.ownerId}\n`);
    await removeOwnedWorkspace(workspace, true);
  }
});

test('一時的な使用中エラーだけを再試行して所有領域を削除する', async () => {
  const temporaryRoot = await realpath(os.tmpdir());
  const workspace = await createOwnedWorkspace(temporaryRoot, randomUUID().replaceAll('-', ''));
  let attempts = 0;
  try {
    const { rm } = await import('node:fs/promises');
    assert.equal(await removeOwnedWorkspace(workspace, true, {
      remove: async (...args) => {
        if (++attempts === 1) throw Object.assign(new Error('busy'), { code: 'EBUSY' });
        return rm(...args);
      },
      delay: async () => {},
    }), true);
    assert.equal(attempts, 2);
  } finally {
    if (await lstat(workspace.path).catch(() => null)) await removeOwnedWorkspace(workspace, true);
  }
});
