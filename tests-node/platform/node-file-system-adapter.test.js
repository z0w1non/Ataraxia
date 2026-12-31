import test from 'node:test';
import assert from 'node:assert/strict';
import { shouldRunNodeLinkOperationCase } from '../node-test-execution-partitions.js';
import path from 'node:path';
import { lstat, mkdir, mkdtemp, readFile, realpath, readdir, rm, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { tmpdir } from 'node:os';
import { createNodeFileSystemAdapter } from '../../src/platform/node-file-system-adapter.js';
import { createTestUserDataEnvironment } from '../test-infrastructure/test-user-data-environment.js';
import { fileURLToPath } from 'node:url';

test('Windowsの長いプロジェクト改名は両方のパスを名前空間形式にする', async () => {
  const root = 'C:\\synthetic\\' + 'a'.repeat(250);
  const source = path.win32.join(root, 'old');
  const target = path.win32.join(root, 'new');
  const calls = [];
  const adapter = createNodeFileSystemAdapter({ platform: 'win32', pathApi: path.win32,
    inspectDirectory: async (file) => {
      if (file === target) throw Object.assign(new Error('missing'), { code: 'ENOENT' });
      return { isDirectory: () => true, isSymbolicLink: () => false };
    },
    readDirectory: async () => [],
    renameDirectory: async (...paths) => calls.push(paths),
  });
  await adapter.renameProjectDirectory(root, source, target);
  assert.deepEqual(calls, [[path.win32.toNamespacedPath(source), path.win32.toNamespacedPath(target)]]);
});

test('合成GUI領域の長いプロジェクトパスを改名できる', async () => {
  const repository = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
  const isolated = createTestUserDataEnvironment(repository);
  try {
    const projectRoot = path.join(isolated.root, 'temp', `ataraxia-electron-smoke-${randomUUID().replaceAll('-', '')}`, 'user-data', 'projects');
    const source = path.join(projectRoot, 'Smoke-12345678');
    const target = path.join(projectRoot, 'Smoke-12345678-Renamed'.padEnd(64, 'W'));
    const session = path.join(source, 'sessions', 'session-12345678901234567890123456789012', 'workspace');
    await mkdir(session, { recursive: true });
    await writeFile(path.join(session, 'synthetic.txt'), 'synthetic', { flag: 'wx' });
    await createNodeFileSystemAdapter().renameProjectDirectory(projectRoot, source, target);
    assert.equal(await readFile(path.join(target, 'sessions', 'session-12345678901234567890123456789012', 'workspace', 'synthetic.txt'), 'utf8'), 'synthetic');
  } finally { isolated.cleanup(); }
});

test('Windowsの一時的な置換拒否後もバイト書込みを安全に完了する', async () => {
  let attempts = 0;
  const adapter = createNodeFileSystemAdapter({
    platform: 'win32', pathApi: path.win32,
    mkdirDirectory: async () => {},
    inspectDirectory: async (file) => {
      if (file.endsWith('target.png')) throw Object.assign(new Error('missing'), { code: 'ENOENT' });
      return { isDirectory: () => true, isSymbolicLink: () => false };
    },
    openFile: async () => ({ writeFile: async () => {}, sync: async () => {}, close: async () => {} }),
    renameFile: async () => {
      if (++attempts < 3) throw Object.assign(new Error('busy'), { code: 'EPERM' });
    },
    removeFile: async () => { throw new Error('successful replacement must not remove files'); },
  });
  await adapter.writeBytesAtomically('C:\\synthetic\\target.png', Buffer.from('synthetic'));
  assert.equal(attempts, 3);
});
import { createNodePathAdapter } from '../../src/platform/node-path-adapter.js';
import { createConversationImportFileReader } from '../../src/platform/conversation-import-file-reader.js';
import { createWorkspaceMediaFilePort } from '../../src/platform/workspace-media-file-port.js';

test('原子的置換の同期中に取り消された場合は所有一時ファイルだけを清掃する', async () => {
  const controller = new AbortController();
  const removed = [];
  let renamed = false;
  const adapter = createNodeFileSystemAdapter({
    pathApi: createNodePathAdapter({ platform: 'linux' }).pathApi,
    mkdirDirectory: async () => {},
    inspectDirectory: async (target) => ({ isDirectory: () => target === '/synthetic',
      isFile: () => target !== '/synthetic', isSymbolicLink: () => false }),
    openFile: async () => ({ writeFile: async () => {}, sync: async () => controller.abort(), close: async () => {} }),
    createTemporaryId: () => 'owned',
    renameFile: async () => { renamed = true; },
    removeFile: async (target) => { removed.push(target); },
  });
  await assert.rejects(adapter.writeBytesAtomically('/synthetic/index.json', Buffer.from('{}'), { signal: controller.signal }),
    { name: 'AbortError' });
  assert.equal(renamed, false);
  assert.deepEqual(removed, ['/synthetic/.index.json.owned.tmp']);
});

test('新規プロジェクトの補償は直接の実ディレクトリに対する非再帰削除だけを使う', async () => {
  const calls = [];
  let linked = false;
  const notEmpty = Object.assign(new Error('directory not empty'), { code: 'ENOTEMPTY' });
  const adapter = createNodeFileSystemAdapter({
    pathApi: createNodePathAdapter({ platform: 'linux' }).pathApi,
    inspectDirectory: async (target) => ({ isDirectory: () => true, isSymbolicLink: () => linked && target.endsWith('/Research') }),
    removeEmptyDirectory: async (target) => { calls.push(target); throw notEmpty; },
    removePath: async () => { assert.fail('recursive deletion must not be used'); },
  });
  await assert.rejects(adapter.removeEmptyProjectDirectory('/projects', '/projects/Research'), notEmpty);
  await assert.rejects(adapter.removeEmptyProjectDirectory('/projects', '/projects/nested/Research'), { code: 'UNSAFE_PROJECT_PATH' });
  linked = true;
  await assert.rejects(adapter.removeEmptyProjectDirectory('/projects', '/projects/Research'), { code: 'UNSAFE_DIRECTORY' });
  assert.deepEqual(calls, ['/projects/Research']);
});

for (const { platform, root, project, sibling } of [
  { platform: 'win32', root: 'C:\\synthetic\\projects', project: 'C:\\synthetic\\projects\\Research', sibling: 'C:\\synthetic\\projects-old\\Research' },
  { platform: 'darwin', root: '/synthetic/projects', project: '/synthetic/projects/Research', sibling: '/synthetic/projects-old/Research' },
  { platform: 'linux', root: '/synthetic/projects', project: '/synthetic/projects/Research', sibling: '/synthetic/projects-old/Research' },
]) {
  test(`uses the injected ${platform} Node Path Adapter grammar for safe project deletion checks`, async () => {
    const inspected = [];
    const removed = [];
    const adapter = createNodeFileSystemAdapter({
      pathApi: createNodePathAdapter({ platform }).pathApi,
      inspectDirectory: async (target) => {
        inspected.push(target);
        return { isDirectory: () => true, isSymbolicLink: () => false };
      },
      readDirectory: async () => [],
      removePath: async (target, options) => removed.push([target, options]),
    });

    await adapter.removeProjectDirectory(root, project);

    assert.deepEqual(inspected, [root, project]);
    assert.deepEqual(removed, [[project, { recursive: true, force: false }]]);
    await assert.rejects(adapter.removeProjectDirectory(root, sibling), { code: 'UNSAFE_PROJECT_PATH' });
    assert.deepEqual(inspected, [root, project], 'sibling-prefix rejection must happen before filesystem access');
    assert.deepEqual(removed, [[project, { recursive: true, force: false }]]);
  });
}

test('session directory deletion is restricted to valid direct children and refuses active markers', async () => {
  const inspected = [];
  const removed = [];
  let entries = [];
  const adapter = createNodeFileSystemAdapter({
    pathApi: createNodePathAdapter({ platform: 'linux' }).pathApi,
    inspectDirectory: async (target) => {
      inspected.push(target);
      return { isDirectory: () => true, isSymbolicLink: () => false, isFile: () => false };
    },
    readDirectory: async () => entries,
    removePath: async (target, options) => removed.push([target, options]),
  });
  const root = '/synthetic/projects/Alpha/sessions';
  const session = `${root}/session-20261213-120000-12345678`;
  await adapter.removeSessionDirectory(root, session);
  assert.deepEqual(removed, [[session, { recursive: true, force: false }]]);
  await assert.rejects(adapter.removeSessionDirectory(root, `${root}/nested/session-20261213-120000-12345678`), { code: 'UNSAFE_SESSION_PATH' });
  entries = [{ name: '.ataraxia-run.lock' }];
  await assert.rejects(adapter.removeSessionDirectory(root, session), { code: 'SESSION_BUSY' });
  assert.equal(removed.length, 1);
  assert.deepEqual(inspected.slice(0, 2), [root, session]);
});

test('Windowsのセッション退避は一時的な共有違反だけを再試行する', async () => {
  let attempts = 0;
  let removed = false;
  const directory = { isDirectory: () => true, isSymbolicLink: () => false, isFile: () => false };
  const adapter = createNodeFileSystemAdapter({
    platform: 'win32', pathApi: createNodePathAdapter({ platform: 'linux' }).pathApi,
    inspectDirectory: async (target) => {
      if (target.includes('.deleting-')) throw Object.assign(new Error('missing'), { code: 'ENOENT' });
      return directory;
    },
    readDirectory: async (target) => target.endsWith('.ataraxia-run.lock') ? [] : [{ name: '.ataraxia-run.lock' }],
    renameDirectory: async () => {
      if (++attempts === 1) throw Object.assign(new Error('sharing violation'), { code: 'EPERM' });
    },
    removePath: async () => { removed = true; },
  });
  await adapter.removeSessionDirectory('/synthetic/sessions', '/synthetic/sessions/session-a', { sessionExecutionLockHeld: true });
  assert.equal(attempts, 2);
  assert.equal(removed, true);
});

test('セッション退避の権限エラーと非Windowsの共有違反では削除しない', async () => {
  for (const [platform, code] of [['win32', 'EACCES'], ['linux', 'EPERM']]) {
    let attempts = 0;
    let removed = false;
    const directory = { isDirectory: () => true, isSymbolicLink: () => false, isFile: () => false };
    const adapter = createNodeFileSystemAdapter({
      platform, pathApi: createNodePathAdapter({ platform: 'linux' }).pathApi,
      inspectDirectory: async (target) => {
        if (target.includes('.deleting-')) throw Object.assign(new Error('missing'), { code: 'ENOENT' });
        return directory;
      },
      readDirectory: async (target) => target.endsWith('.ataraxia-run.lock') ? [] : [{ name: '.ataraxia-run.lock' }],
      renameDirectory: async () => { attempts += 1; throw Object.assign(new Error('denied'), { code }); },
      removePath: async () => { removed = true; },
    });
    await assert.rejects(adapter.removeSessionDirectory('/synthetic/sessions', '/synthetic/sessions/session-a',
      { sessionExecutionLockHeld: true }), { code });
    assert.equal(attempts, 1);
    assert.equal(removed, false);
  }
});

test('ロック保持中のセッション削除は検証後に退避し、他の活動記録を拒否する', async () => {
  const operations = [];
  let entries = [{ name: '.ataraxia-run.lock' }, { name: 'session.json' }];
  const directory = { isDirectory: () => true, isSymbolicLink: () => false, isFile: () => false };
  const file = { isDirectory: () => false, isSymbolicLink: () => false, isFile: () => true };
  const adapter = createNodeFileSystemAdapter({
    pathApi: createNodePathAdapter({ platform: 'linux' }).pathApi,
    inspectDirectory: async (target) => {
      if (target.includes('.deleting-')) throw Object.assign(new Error('missing'), { code: 'ENOENT' });
      return target.endsWith('session.json') ? file : directory;
    },
    readDirectory: async (target) => target.endsWith('.ataraxia-run.lock') ? [] : entries,
    createTemporaryId: () => '12345678-90ab-cdef-1234-567890abcdef',
    renameDirectory: async (from, to) => operations.push(['rename', from, to]),
    removePath: async (target) => operations.push(['remove', target]),
  });
  const root = '/synthetic/sessions';
  const session = root + '/session-a';
  await adapter.removeSessionDirectory(root, session, { sessionExecutionLockHeld: true });
  assert.equal(operations[0][0], 'rename');
  assert.equal(operations[0][1], session);
  assert.deepEqual(operations[1], ['remove', operations[0][2]]);
  assert.ok(operations[0][2].startsWith(root + '/.session-a.deleting-'));
  operations.length = 0;
  entries = [{ name: '.ataraxia-run.lock' }, { name: 'request-transaction.json' }];
  await assert.rejects(adapter.removeSessionDirectory(root, session, { sessionExecutionLockHeld: true }), { code: 'SESSION_BUSY' });
  assert.deepEqual(operations, []);
});

for (const { platform, filePath, temporaryPath } of [
  { platform: 'win32', filePath: 'C:\\synthetic\\project.json', temporaryPath: 'C:\\synthetic\\.project.json.path-id.tmp' },
  { platform: 'darwin', filePath: '/synthetic/project.json', temporaryPath: '/synthetic/.project.json.path-id.tmp' },
  { platform: 'linux', filePath: '/synthetic/project.json', temporaryPath: '/synthetic/.project.json.path-id.tmp' },
]) {
  test(`builds atomic JSON staging paths through the injected ${platform} path grammar`, async () => {
    const calls = [];
    const adapter = createNodeFileSystemAdapter({
      pathApi: createNodePathAdapter({ platform }).pathApi,
      createTemporaryId: () => 'path-id',
      openFile: async (target, flags) => {
        calls.push(['open', target, flags]);
        return {
          async writeFile(contents, options) { calls.push(['write', contents, options.encoding]); },
          async sync() { calls.push(['sync']); },
          async close() { calls.push(['close']); },
        };
      },
      renameFile: async (source, destination) => calls.push(['rename', source, destination]),
      removeFile: async (target) => calls.push(['remove', target]),
    });

    await adapter.writeJsonAtomically(filePath, { ready: true });

    assert.deepEqual(calls, [
      ['open', temporaryPath, 'wx'],
      ['write', '{\n  "ready": true\n}\n', 'utf8'],
      ['sync'], ['close'], ['rename', temporaryPath, filePath],
    ]);
  });
}

test('adapts directory entries while distinguishing links from directories', async () => {
  const adapter = createNodeFileSystemAdapter({
    inspectDirectory: async () => ({ isDirectory: () => true, isSymbolicLink: () => false }),
    readDirectory: async () => [
      { name: 'project', isDirectory: () => true, isSymbolicLink: () => false },
      { name: 'linked-project', isDirectory: () => false, isSymbolicLink: () => true },
    ],
  });

  assert.deepEqual(await adapter.listDirectories('/synthetic'), [
    { name: 'project', isDirectory: true, isSymbolicLink: false },
    { name: 'linked-project', isDirectory: false, isSymbolicLink: true },
  ]);
});

test('skips a directory entry that disappears between enumeration and inspection', async () => {
  let inspected = 0;
  const adapter = createNodeFileSystemAdapter({
    inspectDirectory: async (target) => {
      if (target === '/synthetic') return { isDirectory: () => true, isSymbolicLink: () => false };
      inspected += 1;
      if (target.endsWith('snapshot-ch.tmp')) throw Object.assign(new Error('renamed during inspection'), { code: 'ENOENT' });
      return { isDirectory: () => false, isFile: () => true, isSymbolicLink: () => false, size: 17 };
    },
    readDirectory: async () => [{ name: 'snapshot-ch.tmp' }, { name: 'snapshot-ready.json' }],
  });

  assert.deepEqual(await adapter.listEntries('/synthetic'), [
    { name: 'snapshot-ready.json', isDirectory: false, isFile: true, isSymbolicLink: false, size: 17 },
  ]);
  assert.equal(inspected, 2);
});

test('returns filesystem free bytes through bigint statfs values', async () => {
  let call;
  const adapter = createNodeFileSystemAdapter({
    inspectFileSystem: async (...args) => {
      call = args;
      return { bavail: 7n, bsize: 4096n };
    },
  });

  assert.equal(await adapter.getAvailableDiskBytes('/snapshot/blobs'), 28_672n);
  assert.deepEqual(call, ['/snapshot/blobs', { bigint: true }]);
});

test('creates a single directory and does not recursively create missing parents', async () => {
  const calls = [];
  const adapter = createNodeFileSystemAdapter({
    inspectDirectory: async () => ({ isDirectory: () => true, isSymbolicLink: () => false }),
    mkdirDirectory: async (...args) => calls.push(args),
  });

  await adapter.createDirectory('/synthetic/projects/new');

  assert.deepEqual(calls, [['/synthetic/projects/new', { recursive: false }]]);
});

test('treats only a missing projects root as an empty listing', async () => {
  const missing = Object.assign(new Error('missing'), { code: 'ENOENT' });
  const adapter = createNodeFileSystemAdapter({
    inspectDirectory: async () => { throw missing; },
  });

  assert.deepEqual(await adapter.listDirectories('/missing'), []);
});

test('refuses a symbolic link used as the project root without reading it', async () => {
  let readAttempted = false;
  const adapter = createNodeFileSystemAdapter({
    inspectDirectory: async () => ({ isDirectory: () => false, isSymbolicLink: () => true }),
    readDirectory: async () => { readAttempted = true; return []; },
  });

  await assert.rejects(adapter.listDirectories('/synthetic-link'), { code: 'UNSAFE_DIRECTORY' });
  assert.equal(readAttempted, false);
});

test('removes only a safe direct-child project tree after checking links and workflow journals', async () => {
  const root = path.resolve('synthetic', 'projects');
  const project = path.join(root, 'Alpha');
  const note = path.join(project, 'note.txt');
  const directory = (type) => ({
    isDirectory: () => type === 'directory',
    isSymbolicLink: () => type === 'link',
    isFile: () => type === 'file',
  });
  const entries = new Map([
    [project, [{ name: 'note.txt' }]],
  ]);
  const calls = [];
  const adapter = createNodeFileSystemAdapter({
    inspectDirectory: async (target) => ({
      [root]: directory('directory'),
      [project]: directory('directory'),
      [note]: directory('file'),
    })[target] ?? directory('directory'),
    readDirectory: async (target) => entries.get(target) ?? [],
    removePath: async (...args) => calls.push(args),
  });

  await adapter.removeProjectDirectory(root, project);
  assert.deepEqual(calls, [[project, { recursive: true, force: false }]]);
});

test('project deletion rejects linked descendants, workflow journals, and paths outside the direct child boundary', async () => {
  const root = path.resolve('synthetic', 'projects');
  const project = path.join(root, 'Alpha');
  const linkPath = path.join(project, 'linked-data');
  const directory = (type) => ({
    isDirectory: () => type === 'directory',
    isSymbolicLink: () => type === 'link',
    isFile: () => type === 'file',
  });
  let childType = 'link';
  let children = [{ name: 'linked-data' }];
  let removeCalls = 0;
  const adapter = createNodeFileSystemAdapter({
    inspectDirectory: async (target) => {
      if (target === root) return directory('directory');
      if (target === project) return directory('directory');
      if (target === linkPath) return directory(childType);
      return directory('file');
    },
    readDirectory: async (target) => target === project ? children : [],
    removePath: async () => { removeCalls += 1; },
  });

  await assert.rejects(adapter.removeProjectDirectory(root, path.join(project, 'child')), { code: 'UNSAFE_PROJECT_PATH' });
  await assert.rejects(adapter.removeProjectDirectory(root, project), { code: 'UNSAFE_DIRECTORY' });
  await assert.rejects(adapter.renameProjectDirectory(root, project, path.join(root, 'Beta')), { code: 'UNSAFE_DIRECTORY' });
  childType = 'file';
  children = [{ name: '.ataraxia-run.lock' }];
  await assert.rejects(adapter.removeProjectDirectory(root, project), { code: 'PROJECT_BUSY' });
  await assert.rejects(adapter.renameProjectDirectory(root, project, path.join(root, 'Beta')), { code: 'PROJECT_BUSY' });
  await assert.rejects(adapter.renameProjectDirectory(root, project, path.join(project, 'Beta')), { code: 'UNSAFE_PROJECT_PATH' });
  assert.equal(removeCalls, 0);
});

test('project rename requires a quiescent source and an unused direct-child destination', async () => {
  const root = path.resolve('synthetic', 'projects');
  const source = path.join(root, 'Alpha');
  const target = path.join(root, 'Beta');
  const calls = [];
  let targetExists = false;
  const adapter = createNodeFileSystemAdapter({
    inspectDirectory: async (location) => {
      if (location === target && !targetExists) throw Object.assign(new Error('missing'), { code: 'ENOENT' });
      return { isDirectory: () => true, isSymbolicLink: () => false };
    },
    readDirectory: async () => [],
    renameDirectory: async (...args) => calls.push(args),
  });
  targetExists = true;
  await assert.rejects(adapter.renameProjectDirectory(root, source, target), { code: 'PROJECT_EXISTS' });
  assert.deepEqual(calls, []);
  targetExists = false;
  await adapter.renameProjectDirectory(root, source, target);
  assert.deepEqual(calls, [[source, target]]);
});

test('Windowsのプロジェクト名変更は一時的な共有違反だけを再試行する', async () => {
  const root = path.resolve('synthetic', 'projects');
  const source = path.join(root, 'Alpha');
  const target = path.join(root, 'Beta');
  for (const [platform, code, expectedAttempts] of [['win32', 'EPERM', 2], ['win32', 'EBUSY', 2],
    ['win32', 'EACCES', 1], ['linux', 'EPERM', 1]]) {
    let attempts = 0;
    const adapter = createNodeFileSystemAdapter({ platform, pathApi: path.win32,
      inspectDirectory: async (location) => {
        if (location === target) throw Object.assign(new Error('missing'), { code: 'ENOENT' });
        return { isDirectory: () => true, isSymbolicLink: () => false };
      },
      readDirectory: async () => [],
      renameDirectory: async (from, to) => {
        assert.deepEqual([from, to], [source, target]);
        if (++attempts === 1) throw Object.assign(new Error('sharing violation'), { code });
      },
    });
    if (expectedAttempts === 2) await adapter.renameProjectDirectory(root, source, target);
    else await assert.rejects(adapter.renameProjectDirectory(root, source, target), { code });
    assert.equal(attempts, expectedAttempts);
  }
});

test('Windowsの短い親パスは子がない場合に通常形式で改名する', async () => {
  const root = path.resolve('synthetic', 'projects');
  const source = path.join(root, 'Alpha');
  const target = path.join(root, 'Beta');
  const calls = [];
  const adapter = createNodeFileSystemAdapter({ platform: 'win32', pathApi: path.win32,
    inspectDirectory: async (location) => {
      if (location === target) throw Object.assign(new Error('missing'), { code: 'ENOENT' });
      return { isDirectory: () => true, isSymbolicLink: () => false };
    }, readDirectory: async () => [], renameDirectory: async (...args) => calls.push(args) });
  await adapter.renameProjectDirectory(root, source, target);
  assert.deepEqual(calls, [[source, target]]);
});

test('Windowsの改名先に長い子パスがある場合は名前空間形式を使う', async () => {
  const root = path.win32.resolve('synthetic', 'projects');
  const source = path.win32.join(root, 'Alpha');
  const target = path.win32.join(root, 'Beta');
  const name = 'x'.repeat(230);
  const calls = [];
  const adapter = createNodeFileSystemAdapter({ platform: 'win32', pathApi: path.win32,
    inspectDirectory: async (location) => {
      if (location === target) throw Object.assign(new Error('missing'), { code: 'ENOENT' });
      return { isDirectory: () => location !== path.win32.join(source, name), isSymbolicLink: () => false, isFile: () => true };
    }, readDirectory: async () => [{ name }], renameDirectory: async (...args) => calls.push(args) });
  await adapter.renameProjectDirectory(root, source, target);
  assert.deepEqual(calls, [[path.win32.toNamespacedPath(source), path.win32.toNamespacedPath(target)]]);
});

test('Windowsの短い名前への改名でも移動元の子パスが長ければ名前空間形式を使う', async () => {
  const root = path.win32.resolve('synthetic', 'projects');
  const source = path.win32.join(root, 'W'.repeat(64));
  const target = path.win32.join(root, 'Short');
  const name = 'x'.repeat(248 - target.length - 10);
  const calls = [];
  const adapter = createNodeFileSystemAdapter({ platform: 'win32', pathApi: path.win32,
    inspectDirectory: async (location) => {
      if (location === target) throw Object.assign(new Error('missing'), { code: 'ENOENT' });
      return { isDirectory: () => location !== path.win32.join(source, name), isSymbolicLink: () => false, isFile: () => true };
    }, readDirectory: async () => [{ name }], renameDirectory: async (...args) => calls.push(args) });
  assert.ok(target.length + 1 + name.length < 248);
  assert.ok(source.length + 1 + name.length >= 248);
  await adapter.renameProjectDirectory(root, source, target);
  assert.deepEqual(calls, [[path.win32.toNamespacedPath(source), path.win32.toNamespacedPath(target)]]);
});

test('Windowsの名前空間形式で共有違反なら短い親パスの通常形式を再検証する', async () => {
  const root = path.win32.resolve('synthetic', 'projects');
  const source = path.win32.join(root, 'Alpha'), target = path.win32.join(root, 'Beta');
  const name = 'x'.repeat(230);
  const calls = [];
  const adapter = createNodeFileSystemAdapter({ platform: 'win32', pathApi: path.win32,
    inspectDirectory: async (location) => {
      if (location === target) throw Object.assign(new Error('missing'), { code: 'ENOENT' });
      return { isDirectory: () => location !== path.win32.join(source, name), isSymbolicLink: () => false, isFile: () => true };
    }, readDirectory: async () => [{ name }], renameDirectory: async (...args) => {
      calls.push(args);
      if (args[0].startsWith('\\\\?\\')) throw Object.assign(new Error('sharing'), { code: 'EPERM' });
    } });
  await adapter.renameProjectDirectory(root, source, target);
  assert.deepEqual(calls, [[path.win32.toNamespacedPath(source), path.win32.toNamespacedPath(target)], [source, target]]);
});

test('Windowsの名前空間と通常形式が一時失敗した後は両形式を再検証する', async () => {
  const root = path.win32.resolve('synthetic', 'projects');
  const source = path.win32.join(root, 'Alpha'), target = path.win32.join(root, 'Beta');
  const name = 'x'.repeat(230), calls = [];
  const adapter = createNodeFileSystemAdapter({ platform: 'win32', pathApi: path.win32,
    inspectDirectory: async (location) => {
      if (location === target) throw Object.assign(new Error('missing'), { code: 'ENOENT' });
      return { isDirectory: () => location !== path.win32.join(source, name), isSymbolicLink: () => false, isFile: () => true };
    },
    readDirectory: async () => [{ name }],
    renameDirectory: async (...args) => {
      calls.push(args);
      if (calls.length < 3) throw Object.assign(new Error('sharing'), { code: 'EPERM' });
    },
  });
  await adapter.renameProjectDirectory(root, source, target);
  assert.deepEqual(calls, [[path.win32.toNamespacedPath(source), path.win32.toNamespacedPath(target)],
    [source, target], [path.win32.toNamespacedPath(source), path.win32.toNamespacedPath(target)]]);
});

test('改名失敗は対象パスの最大長だけを診断へ添える', async () => {
  const root = path.win32.resolve('synthetic', 'projects');
  const source = path.win32.join(root, 'Alpha');
  const target = path.win32.join(root, 'Beta');
  const adapter = createNodeFileSystemAdapter({ platform: 'win32', pathApi: path.win32,
    inspectDirectory: async (location) => {
      if (location === target) throw Object.assign(new Error('missing'), { code: 'ENOENT' });
      return { isDirectory: () => location !== path.win32.join(source, 'file.txt'), isSymbolicLink: () => false, isFile: () => true };
    }, readDirectory: async () => [{ name: 'file.txt' }],
    renameDirectory: async () => { throw Object.assign(new Error('denied'), { code: 'EACCES' }); } });
  await assert.rejects(adapter.renameProjectDirectory(root, source, target), (error) =>
    error.code === 'EACCES' && error.message.includes(`max=${path.win32.join(target, 'file.txt').length}`));
});

test('Windowsのプロジェクト名変更は事前走査の一時的な共有違反も再検証する', async () => {
  const root = path.resolve('synthetic', 'projects');
  const source = path.join(root, 'Alpha');
  const target = path.join(root, 'Beta');
  let scans = 0;
  let renames = 0;
  const adapter = createNodeFileSystemAdapter({ platform: 'win32', pathApi: path.win32,
    inspectDirectory: async (location) => {
      if (location === target) throw Object.assign(new Error('missing'), { code: 'ENOENT' });
      return { isDirectory: () => true, isSymbolicLink: () => false };
    },
    readDirectory: async () => {
      if (++scans === 1) throw Object.assign(new Error('sharing violation'), { code: 'EPERM' });
      return [];
    },
    renameDirectory: async (from, to) => {
      assert.deepEqual([from, to], [source, target]); renames++;
    },
  });
  await adapter.renameProjectDirectory(root, source, target);
  assert.equal(scans, 2);
  assert.equal(renames, 1);
});


test('reads UTF-8 BOM JSON and reports malformed JSON with a stable code', async () => {
  let contents = Buffer.from('\uFEFF{"core_workflow_enabled":true}', 'utf8');
  const adapter = createNodeFileSystemAdapter({ readFileContents: async () => contents });

  assert.deepEqual(await adapter.readJson('/synthetic/project.json'), { core_workflow_enabled: true });
  contents = Buffer.from('{broken', 'utf8');
  await assert.rejects(adapter.readJson('/synthetic/project.json'), { code: 'JSON_INVALID' });
});

test('retries a malformed JSON read only after the injected repair port confirms an applied replacement', async () => {
  let contents = Buffer.from('{broken', 'utf8');
  let repairs = 0;
  const adapter = createNodeFileSystemAdapter({
    readFileContents: async () => contents,
    onJsonInvalid: async (filePath, error) => {
      repairs += 1;
      assert.equal(filePath, '/synthetic/config.json');
      assert.equal(error.code, 'JSON_INVALID');
      contents = Buffer.from('{"enabled":true}', 'utf8');
      return { applied: true };
    },
  });
  assert.deepEqual(await adapter.readJson('/synthetic/config.json'), { enabled: true });
  assert.equal(repairs, 1);
});

test('does not retry malformed JSON after repair cancellation', async () => {
  let repairs = 0;
  const adapter = createNodeFileSystemAdapter({
    readFileContents: async () => Buffer.from('{broken', 'utf8'),
    onJsonInvalid: async () => { repairs += 1; return { applied: false, reason: 'declined' }; },
  });
  await assert.rejects(adapter.readJson('/synthetic/config.json'), { code: 'JSON_INVALID' });
  assert.equal(repairs, 1);
});

test('reads bounded strict UTF-8 text and refuses links or oversized files', async () => {
  let contents = Buffer.from('\uFEFFprompt text', 'utf8');
  let readCount = 0;
  let info = { isFile: () => true, isSymbolicLink: () => false, size: contents.byteLength };
  const adapter = createNodeFileSystemAdapter({
    inspectDirectory: async () => info,
    readFileContents: async () => { readCount += 1; return contents; },
  });
  assert.equal(await adapter.readUtf8Text('/prompt.txt', 32), 'prompt text');
  assert.deepEqual(await adapter.readFileBytes('/prompt.txt', 32), contents);
  info = { isFile: () => false, isSymbolicLink: () => true, size: contents.byteLength };
  await assert.rejects(adapter.readUtf8Text('/linked.txt', 32), { code: 'UNSAFE_FILE' });
  await assert.rejects(adapter.readFileBytes('/linked.zip', 32), { code: 'UNSAFE_FILE' });
  info = { isFile: () => true, isSymbolicLink: () => false, size: 33 };
  await assert.rejects(adapter.readUtf8Text('/large.txt', 32), /size limit/i);
  info = { isFile: () => true, isSymbolicLink: () => false, size: 2 };
  contents = Buffer.from([0xc3, 0x28]);
  await assert.rejects(adapter.readUtf8Text('/invalid.txt', 32), { code: 'UTF8_INVALID' });
  assert.equal(readCount, 3);
});

test('conversation import rejects a directory selection before reading its contents', async () => {
  const reads = [];
  const adapter = createNodeFileSystemAdapter({
    inspectDirectory: async () => ({ isFile: () => false, isSymbolicLink: () => false,
      isDirectory: () => true, size: 0 }),
    readFileContents: async (target) => { reads.push(target); return Buffer.from('{}'); },
  });
  const reader = createConversationImportFileReader({ fileSystem: adapter });

  await assert.rejects(reader.readFile('/synthetic/conversations.json'), { code: 'UNSAFE_FILE' });
  assert.deepEqual(reads, [], 'directory contents must never reach the import parser');
});

test('atomically replaces project JSON through a unique same-directory temporary file', async () => {
  const files = new Map([['/synthetic/project.json', 'old']]);
  const calls = [];
  const adapter = createNodeFileSystemAdapter({
    createTemporaryId: () => 'owned-id',
    openFile: async (filePath, flags) => {
      calls.push(['open', filePath, flags]);
      return {
        async writeFile(contents, options) { calls.push(['write', filePath, options.encoding]); files.set(filePath, contents); },
        async sync() { calls.push(['sync', filePath]); },
        async close() { calls.push(['close', filePath]); },
      };
    },
    renameFile: async (from, to) => {
      calls.push(['rename', from, to]);
      files.set(to, files.get(from));
      files.delete(from);
    },
    removeFile: async (filePath) => files.delete(filePath),
  });

  await adapter.writeJsonAtomically('/synthetic/project.json', { core_workflow_enabled: false });

  assert.equal(files.get('/synthetic/project.json'), '{\n  "core_workflow_enabled": false\n}\n');
  assert.equal(files.has(path.join('/synthetic', '.project.json.owned-id.tmp')), false);
  assert.deepEqual(calls, [
    ['open', path.join('/synthetic', '.project.json.owned-id.tmp'), 'wx'],
    ['write', path.join('/synthetic', '.project.json.owned-id.tmp'), 'utf8'],
    ['sync', path.join('/synthetic', '.project.json.owned-id.tmp')],
    ['close', path.join('/synthetic', '.project.json.owned-id.tmp')],
    ['rename', path.join('/synthetic', '.project.json.owned-id.tmp'), '/synthetic/project.json'],
  ]);
});

test('syncs atomic JSON temporary contents before closing and replacing the destination', async () => {
  const files = new Map([['/synthetic/project.json', 'old']]);
  const calls = [];
  const adapter = createNodeFileSystemAdapter({
    createTemporaryId: () => 'durable-id',
    openFile: async (filePath, flags) => {
      calls.push(['open', filePath, flags]);
      return {
        async writeFile(contents, options) {
          calls.push(['write', filePath, options.encoding]);
          files.set(filePath, contents);
        },
        async sync() { calls.push(['sync', filePath]); },
        async close() { calls.push(['close', filePath]); },
      };
    },
    renameFile: async (from, to) => {
      calls.push(['rename', from, to]);
      files.set(to, files.get(from));
      files.delete(from);
    },
    removeFile: async (filePath) => files.delete(filePath),
  });

  await adapter.writeJsonAtomically('/synthetic/project.json', { core_workflow_enabled: false });

  const temporary = path.join('/synthetic', '.project.json.durable-id.tmp');
  assert.equal(files.get('/synthetic/project.json'), '{\n  "core_workflow_enabled": false\n}\n');
  assert.deepEqual(calls, [
    ['open', temporary, 'wx'], ['write', temporary, 'utf8'], ['sync', temporary], ['close', temporary],
    ['rename', temporary, '/synthetic/project.json'],
  ]);
});

test('preserves the original JSON and removes the staged file when syncing fails', async () => {
  const files = new Map([['/synthetic/project.json', 'original']]);
  const calls = [];
  const syncError = Object.assign(new Error('synthetic disk flush failure'), { code: 'EIO' });
  const adapter = createNodeFileSystemAdapter({
    createTemporaryId: () => 'sync-failure-id',
    openFile: async (filePath) => ({
      async writeFile(contents) { files.set(filePath, contents); },
      async sync() { calls.push('sync'); throw syncError; },
      async close() { calls.push('close'); },
    }),
    renameFile: async () => { calls.push('rename'); throw new Error('must not replace before sync succeeds'); },
    removeFile: async (filePath) => { calls.push('remove'); files.delete(filePath); },
  });

  await assert.rejects(adapter.writeJsonAtomically('/synthetic/project.json', { value: 'new' }), syncError);
  assert.equal(files.get('/synthetic/project.json'), 'original');
  assert.equal(files.has('/synthetic/.project.json.sync-failure-id.tmp'), false);
  assert.deepEqual(calls, ['sync', 'close', 'remove']);
});

test('keeps the original JSON intact and removes the temporary file after a failed replace', async () => {
  const files = new Map([['/synthetic/project.json', 'original']]);
  const adapter = createNodeFileSystemAdapter({
    createTemporaryId: () => 'owned-id',
    openFile: async (filePath) => ({
      async writeFile(contents) { files.set(filePath, contents); },
      async sync() {}, async close() {},
    }),
    renameFile: async () => { throw new Error('replace failed'); },
    removeFile: async (filePath) => files.delete(filePath),
  });

  await assert.rejects(adapter.writeJsonAtomically('/synthetic/project.json', { value: 2 }), /replace failed/);
  assert.equal(files.get('/synthetic/project.json'), 'original');
  assert.equal(files.has(path.join('/synthetic', '.project.json.owned-id.tmp')), false);
});

test('retries bounded transient Windows EPERM while replacing JSON and preserves the original until success', async () => {
  const files = new Map([['/synthetic/session.json', 'original']]);
  let attempts = 0;
  const adapter = createNodeFileSystemAdapter({
    platform: 'win32', createTemporaryId: () => 'retry-id',
    openFile: async (filePath) => ({
      async writeFile(contents) { files.set(filePath, contents); },
      async sync() {}, async close() {},
    }),
    renameFile: async (from, to) => {
      attempts += 1;
      if (attempts < 3) throw Object.assign(new Error('temporary Windows sharing violation'), { code: 'EPERM' });
      files.set(to, files.get(from));
      files.delete(from);
    },
    removeFile: async (filePath) => files.delete(filePath),
  });

  await adapter.writeJsonAtomically('/synthetic/session.json', { archived: true });

  assert.equal(attempts, 3);
  assert.equal(files.get('/synthetic/session.json'), '{\n  "archived": true\n}\n');
  assert.equal(files.has('/synthetic/.session.json.retry-id.tmp'), false);
});

test('writes repair backups and staging files exclusively, then atomically replaces only regular sibling files', async () => {
  const files = new Map([['/user/config.json', Buffer.from('original')]]);
  const writes = [];
  const renames = [];
  const info = (filePath) => files.has(filePath)
    ? { isFile: () => true, isDirectory: () => false, isSymbolicLink: () => false, size: files.get(filePath).length }
    : { isFile: () => false, isDirectory: () => false, isSymbolicLink: () => false, size: 0 };
  const adapter = createNodeFileSystemAdapter({
    inspectDirectory: async (filePath) => {
      if (filePath === '/user') return { isFile: () => false, isDirectory: () => true, isSymbolicLink: () => false };
      if (!files.has(filePath)) throw Object.assign(new Error('missing'), { code: 'ENOENT' });
      return info(filePath);
    },
    writeFileContents: async (filePath, bytes, options) => {
      writes.push([filePath, options.flag]);
      if (files.has(filePath)) throw Object.assign(new Error('exists'), { code: 'EEXIST' });
      files.set(filePath, Buffer.from(bytes));
    },
    renameFile: async (source, destination) => {
      renames.push([source, destination]);
      files.set(destination, files.get(source)); files.delete(source);
    },
  });
  await adapter.writeBytesExclusive('/user/backup.bak', Buffer.from('backup'));
  await adapter.writeBytesExclusive('/user/stage.tmp', Buffer.from('repaired'));
  await adapter.replaceFileAtomically('/user/stage.tmp', '/user/config.json');
  assert.equal(files.get('/user/config.json').toString(), 'repaired');
  assert.deepEqual(writes, [['/user/backup.bak', 'wx'], ['/user/stage.tmp', 'wx']]);
  assert.deepEqual(renames, [['/user/stage.tmp', '/user/config.json']]);
  await assert.rejects(adapter.writeBytesExclusive('/user/backup.bak', Buffer.from('again')), { code: 'FILE_EXISTS' });
  await assert.rejects(adapter.replaceFileAtomically('/other/stage.tmp', '/user/config.json'), { code: 'UNSAFE_REPLACE_PATH' });
});

test('replaces a real existing JSON file atomically on the current operating system', async () => {
  const ownerId = randomUUID().replaceAll('-', '');
  const tempRoot = await realpath(tmpdir());
  const directory = await mkdtemp(path.join(tempRoot, `ataraxia-json-atomic-${ownerId}-`));
  const ownerMarker = path.join(directory, '.ataraxia-test-owner');
  const dataPath = path.join(directory, 'project.json');
  let cleanupVerified = false;
  try {
    await writeFile(ownerMarker, ownerId, { encoding: 'utf8', flag: 'wx' });
    await writeFile(dataPath, '\uFEFF{"project_prompt":"旧設定","core_workflow_enabled":true}', 'utf8');
    const adapter = createNodeFileSystemAdapter();

    assert.deepEqual(await adapter.readJson(dataPath), {
      project_prompt: '旧設定', core_workflow_enabled: true,
    });
    await adapter.writeJsonAtomically(dataPath, {
      project_prompt: '旧設定', core_workflow_enabled: false,
    });
    assert.deepEqual(await adapter.readJson(dataPath), {
      project_prompt: '旧設定', core_workflow_enabled: false,
    });
    assert.equal((await readdir(directory)).some((entry) => entry.endsWith('.tmp')), false);
  } finally {
    const actualTempRoot = await realpath(tmpdir());
    const actualDirectory = await realpath(directory);
    const relative = path.relative(actualTempRoot, actualDirectory);
    const markerId = await readFile(ownerMarker, 'utf8');
    const entries = await readdir(actualDirectory, { withFileTypes: true });
    const noReparseEntries = entries.every((entry) => !entry.isSymbolicLink());
    if (actualTempRoot !== tempRoot || relative !== path.basename(directory) || path.isAbsolute(relative)
        || !path.basename(directory).startsWith(`ataraxia-json-atomic-${ownerId}-`)
        || markerId !== ownerId || !noReparseEntries || !entries.some((entry) => entry.name === 'project.json')) {
      throw new Error(`Refused to clean test data without verified ownership: ${directory}`);
    }
    await rm(actualDirectory, { recursive: true, force: false });
    cleanupVerified = true;
  }
  assert.equal(cleanupVerified, true);
  assert.equal(await lstat(directory).then(() => true, () => false), false);
});

test('lists, hashes, reads, and atomically writes only regular workspace files', async () => {
  const ownerId = randomUUID().replaceAll('-', '');
  const tempRoot = await realpath(tmpdir());
  const directory = await mkdtemp(path.join(tempRoot, `ataraxia-workspace-adapter-${ownerId}-`));
  const ownerMarker = path.join(directory, '.ataraxia-test-owner');
  const workspace = path.join(directory, 'workspace');
  const file = path.join(workspace, 'notes.txt');
  try {
    await writeFile(ownerMarker, ownerId, { encoding: 'utf8', flag: 'wx' });
    await mkdir(workspace);
    await writeFile(file, 'before', 'utf8');
    const adapter = createNodeFileSystemAdapter();
    assert.deepEqual(await adapter.inspectPath(workspace), {
      isDirectory: true, isFile: false, isSymbolicLink: false, size: (await lstat(workspace)).size,
    });
    assert.equal((await adapter.listEntries(workspace))[0].name, 'notes.txt');
    assert.equal((await adapter.hashFile(file)).length, 64);
    assert.equal((await adapter.readBytes(file)).toString('utf8'), 'before');
    await adapter.writeBytesAtomically(file, Buffer.from('after', 'utf8'));
    assert.equal((await adapter.readBytes(file)).toString('utf8'), 'after');
    assert.equal((await readdir(workspace)).some((name) => name.endsWith('.tmp')), false);
    await mkdir(path.join(workspace, '.git'));
    await writeFile(path.join(workspace, '.git', 'ignored.png'), Buffer.from('89504e470d0a1a0a00000000', 'hex'));
    await writeFile(path.join(workspace, 'sample.png'), Buffer.from('89504e470d0a1a0a00000000', 'hex'));
    await writeFile(path.join(workspace, 'sample.wav'), Buffer.from('RIFF0000WAVE'));
    const mediaPort = createWorkspaceMediaFilePort({ paths: createNodePathAdapter(), showOpenDialog: async () => null,
      fileSystem: { realpath, lstat, readFile, listEntries: (directoryPath) => adapter.listEntries(directoryPath) } });
    const media = await mediaPort.readSelected({ workspaceRoot: workspace, paths: ['sample.png', 'sample.wav'], maxFileBytes: 12, maxTotalBytes: 24 });
    assert.deepEqual(media.map(({ path: relativePath, mime_type }) => [relativePath, mime_type]),
      [['sample.png', 'image/png'], ['sample.wav', 'audio/wav']]);
  } finally {
    const actualTempRoot = await realpath(tmpdir());
    const actualDirectory = await realpath(directory);
    const relative = path.relative(actualTempRoot, actualDirectory);
    const markerId = await readFile(ownerMarker, 'utf8');
    const entries = await readdir(actualDirectory, { withFileTypes: true });
    if (actualTempRoot !== tempRoot || relative !== path.basename(directory)
        || !path.basename(directory).startsWith(`ataraxia-workspace-adapter-${ownerId}-`)
        || markerId !== ownerId || entries.some((entry) => entry.isSymbolicLink())
        || !entries.some((entry) => entry.name === 'workspace')) {
      throw new Error(`Refused to clean unverified workspace test data: ${directory}`);
    }
    await rm(actualDirectory, { recursive: true, force: false });
  }
  assert.equal(await lstat(directory).then(() => true, () => false), false);
});

test('copies snapshot blobs atomically with a byte ceiling and removes partial files on failure',
  { skip: !shouldRunNodeLinkOperationCase() }, async () => {
  const ownerId = randomUUID().replaceAll('-', '');
  const tempRoot = await realpath(tmpdir());
  const directory = await mkdtemp(path.join(tempRoot, `ataraxia-snapshot-copy-${ownerId}-`));
  const ownerMarker = path.join(directory, '.ataraxia-test-owner');
  const source = path.join(directory, 'source.bin');
  const target = path.join(directory, 'blobs', 'content.blob');
  try {
    await writeFile(ownerMarker, ownerId, { encoding: 'utf8', flag: 'wx' });
    await writeFile(source, Buffer.from([0, 1, 2, 255]), { flag: 'wx' });
    const adapter = createNodeFileSystemAdapter();
    const copied = await adapter.copyFileAtomically(source, target, { maxBytes: 4 });
    assert.equal(copied.byteLength, 4);
    assert.equal(copied.sha256, await adapter.hashFile(target));
    assert.deepEqual(await readFile(target), Buffer.from([0, 1, 2, 255]));

    const rejectedTarget = path.join(directory, 'blobs', 'too-small-limit.blob');
    await assert.rejects(adapter.copyFileAtomically(source, rejectedTarget, { maxBytes: 3 }), /size limit/i);
    assert.equal(await adapter.inspectPath(rejectedTarget), null);
    await writeFile(rejectedTarget, 'existing', { flag: 'wx' });
    await assert.rejects(adapter.copyFileAtomically(source, rejectedTarget, { maxBytes: 4 }));
    assert.equal(await readFile(rejectedTarget, 'utf8'), 'existing');
    assert.equal((await readdir(path.dirname(target))).some((name) => name.endsWith('.tmp')), false);
  } finally {
    const actualTempRoot = await realpath(tmpdir());
    const actualDirectory = await realpath(directory);
    const relative = path.relative(actualTempRoot, actualDirectory);
    const markerId = await readFile(ownerMarker, 'utf8');
    const entries = await readdir(actualDirectory, { withFileTypes: true });
    if (actualTempRoot !== tempRoot || relative !== path.basename(directory)
        || !path.basename(directory).startsWith(`ataraxia-snapshot-copy-${ownerId}-`)
        || markerId !== ownerId || entries.some((entry) => entry.isSymbolicLink())
        || !entries.some((entry) => entry.name === 'source.bin')) {
      throw new Error(`Refused to clean test data without verified ownership: ${directory}`);
    }
    await rm(actualDirectory, { recursive: true, force: false });
  }
  assert.equal(await lstat(directory).then(() => true, () => false), false);
});

test('renames a real project directory with settings and nested sessions intact', async () => {
  const ownerId = randomUUID().replaceAll('-', '');
  const tempRoot = await realpath(tmpdir());
  const directory = await mkdtemp(path.join(tempRoot, `ataraxia-project-rename-${ownerId}-`));
  const ownerMarker = path.join(directory, '.ataraxia-test-owner');
  const projectRoot = path.join(directory, 'synthetic-user-data', 'projects');
  const source = path.join(projectRoot, 'OldProject');
  const target = path.join(projectRoot, 'NewProject'.padEnd(64, 'W'));
  const sessionId = 'session-example-0123456789abcdef0123456789abcdef';
  const sessionFile = path.join(source, 'sessions', sessionId, 'workspace', 'session.json');
  const longRelativePath = path.join('sessions', sessionId, 'workspace', 'x'.repeat(90) + '.txt');
  try {
    await writeFile(ownerMarker, ownerId, { encoding: 'utf8', flag: 'wx' });
    await mkdir(path.dirname(sessionFile), { recursive: true });
    await writeFile(path.join(source, 'project.json'), '{"project_prompt":"keep"}', 'utf8');
    await writeFile(sessionFile, '{"artifact_type":"session","id":"session-example"}', 'utf8');
    await writeFile(path.join(source, longRelativePath), 'synthetic long path', 'utf8');
    const adapter = createNodeFileSystemAdapter();

    await adapter.renameProjectDirectory(projectRoot, source, target);
    assert.equal(await readFile(path.join(target, longRelativePath), 'utf8'), 'synthetic long path');

    assert.equal(await lstat(source).then(() => true, () => false), false);
    assert.deepEqual(await adapter.readJson(path.join(target, 'project.json')), { project_prompt: 'keep' });
    assert.deepEqual(await adapter.readJson(path.join(target, 'sessions', sessionId, 'workspace', 'session.json')),
      { artifact_type: 'session', id: 'session-example' });
    for (const candidate of [directory, target, path.join(target, 'sessions'), path.join(target, 'sessions', sessionId),
      path.join(target, 'project.json'), path.join(target, 'sessions', sessionId, 'workspace', 'session.json')]) {
      assert.equal((await lstat(candidate)).isSymbolicLink(), false);
    }
  } finally {
    const actualTempRoot = await realpath(tmpdir());
    const actualDirectory = await realpath(directory);
    const relative = path.relative(actualTempRoot, actualDirectory);
    const markerId = await readFile(ownerMarker, 'utf8');
    const directoryInfo = await lstat(actualDirectory);
    if (actualTempRoot !== tempRoot || relative !== path.basename(directory)
        || !path.basename(directory).startsWith(`ataraxia-project-rename-${ownerId}-`)
        || markerId !== ownerId || !directoryInfo.isDirectory() || directoryInfo.isSymbolicLink()) {
      throw new Error(`Refused to clean test data without verified ownership: ${directory}`);
    }
    await rm(actualDirectory, { recursive: true, force: false });
  }
});
