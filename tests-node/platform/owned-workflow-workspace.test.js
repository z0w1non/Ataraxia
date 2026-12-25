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

test('所有マーカーの作成失敗は残存先を報告し未確認の領域を削除しない', async () => {
  const root = await realpath(os.tmpdir());
  const id = 'a'.repeat(32);
  const expected = path.join(root, 'ataraxia-koboldcpp-workflow-' + id);
  const calls = [];
  await assert.rejects(createOwnedWorkspace(root, id, {
    makeDirectory: async (target) => { calls.push(target); },
    writeMarker: async () => { throw Object.assign(new Error('denied'), { code: 'EACCES' }); },
  }), (error) => error.code === 'WORKSPACE_OWNER_CREATION_FAILED'
    && error.message.includes(expected) && error.cause?.code === 'EACCES');
  assert.deepEqual(calls, [expected]);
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

test('複数の合成領域が交互に操作されても別所有者の領域を削除しない', async () => {
  const root = await realpath(os.tmpdir());
  const first = await createOwnedWorkspace(root, randomUUID().replaceAll('-', ''));
  let second;
  try {
    second = await createOwnedWorkspace(root, randomUUID().replaceAll('-', ''));
    await writeFile(path.join(first.path, 'first.txt'), 'first', { flag: 'wx' });
    await writeFile(path.join(second.path, 'second.txt'), 'second', { flag: 'wx' });
    await assert.rejects(createOwnedWorkspace(root, first.ownerId), { code: 'EEXIST' });
    await assert.rejects(removeOwnedWorkspace({ ...first, ownerId: second.ownerId }, true),
      { code: 'WORKSPACE_PATH_UNSAFE' });
    await assert.rejects(removeOwnedWorkspace({ ...first, ownerPath: second.ownerPath }, true),
      { code: 'WORKSPACE_PATH_UNSAFE' });
    assert.equal(await removeOwnedWorkspace(first, false), false);
    assert.equal(await readFile(path.join(first.path, 'first.txt'), 'utf8'), 'first');
    assert.equal(await removeOwnedWorkspace(first, true), true);
    assert.equal(await readFile(path.join(second.path, 'second.txt'), 'utf8'), 'second');
  } finally {
    try {
      if (await lstat(first.path).catch(() => null)) await removeOwnedWorkspace(first, true);
    } finally {
      if (second && await lstat(second.path).catch(() => null)) await removeOwnedWorkspace(second, true);
    }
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

test('清掃再試行の間に所有マーカーが変わった場合は削除を中止する', async () => {
  const root = await realpath(os.tmpdir());
  const workspace = await createOwnedWorkspace(root, randomUUID().replaceAll('-', ''));
  const busy = Object.assign(new Error('busy'), { code: 'EBUSY' });
  let attempts = 0;
  try {
    await assert.rejects(removeOwnedWorkspace(workspace, true, {
      remove: async () => { attempts++; throw busy; },
      delay: async (ms) => {
        assert.equal(ms, 200);
        await writeFile(workspace.ownerPath, 'another owner');
      },
    }), { code: 'WORKSPACE_OWNER_MISMATCH' });
    assert.equal(attempts, 1);
    assert.ok((await lstat(workspace.path)).isDirectory());
  } finally {
    await writeFile(workspace.ownerPath, `${workspace.ownerId}\n`);
    await removeOwnedWorkspace(workspace, true);
  }
});

test('使用中エラーが続く場合は上限で停止し、所有領域を保持する', async () => {
  const root = await realpath(os.tmpdir());
  const workspace = await createOwnedWorkspace(root, randomUUID().replaceAll('-', ''));
  const busy = Object.assign(new Error('busy'), { code: 'EBUSY' });
  const delays = [];
  let attempts = 0;
  try {
    await assert.rejects(removeOwnedWorkspace(workspace, true, {
      remove: async () => { attempts++; throw busy; },
      delay: async (ms) => { delays.push(ms); },
    }), (error) => error === busy);
    assert.equal(attempts, 6);
    assert.deepEqual(delays, [200, 400, 600, 800, 1000]);
    assert.ok((await lstat(workspace.path)).isDirectory());
  } finally { await removeOwnedWorkspace(workspace, true); }
});
