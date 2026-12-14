import test from 'node:test';
import assert from 'node:assert/strict';
import { shouldRunNodeLinkOperationCase } from '../node-test-execution-partitions.js';
import path from 'node:path';
import { lstat, mkdir, mkdtemp, readFile, realpath, readdir, rm, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { tmpdir } from 'node:os';
import { createNodeFileSystemAdapter } from '../../src/platform/node-file-system-adapter.js';
import { createNodePathAdapter } from '../../src/platform/node-path-adapter.js';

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
  childType = 'file';
  children = [{ name: '.ataraxia-run.lock' }];
  await assert.rejects(adapter.removeProjectDirectory(root, project), { code: 'PROJECT_BUSY' });
  assert.equal(removeCalls, 0);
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
  const source = path.join(directory, 'OldProject');
  const target = path.join(directory, 'NewProject');
  const sessionFile = path.join(source, 'sessions', 'session-example', 'session.json');
  try {
    await writeFile(ownerMarker, ownerId, { encoding: 'utf8', flag: 'wx' });
    await mkdir(path.dirname(sessionFile), { recursive: true });
    await writeFile(path.join(source, 'project.json'), '{"project_prompt":"keep"}', 'utf8');
    await writeFile(sessionFile, '{"artifact_type":"session","id":"session-example"}', 'utf8');
    const adapter = createNodeFileSystemAdapter();

    await adapter.renameDirectory(source, target);

    assert.equal(await lstat(source).then(() => true, () => false), false);
    assert.deepEqual(await adapter.readJson(path.join(target, 'project.json')), { project_prompt: 'keep' });
    assert.deepEqual(await adapter.readJson(path.join(target, 'sessions', 'session-example', 'session.json')),
      { artifact_type: 'session', id: 'session-example' });
    for (const candidate of [directory, target, path.join(target, 'sessions'), path.join(target, 'sessions', 'session-example'),
      path.join(target, 'project.json'), path.join(target, 'sessions', 'session-example', 'session.json')]) {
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
