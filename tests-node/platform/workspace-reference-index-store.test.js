import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import * as fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createNodePathAdapter } from '../../src/platform/node-path-adapter.js';
import { createNodeFileSystemAdapter } from '../../src/platform/node-file-system-adapter.js';
import { createWorkspaceReferenceIndexApplication } from '../../src/application/workspace-reference-index-application.js';
import { createWorkspaceReferenceIndexStore, createConversationReferenceIndexStore } from '../../src/platform/workspace-reference-index-store.js';

test('stores indexes only in the validated session directory and refuses linked paths', async () => {
  const paths = createNodePathAdapter();
  const root = paths.pathApi.resolve('synthetic-projects');
  const project = paths.resolveProjectPath(root, 'Project');
  const sessions = paths.resolveSessionRoot(project);
  const session = paths.resolveSessionPath(sessions, 'session-a');
  const target = paths.resolveSessionFilePath(session, 'reference-index.json');
  const directories = new Set([root, project, sessions, session]);
  const writes = [];
  const data = new Map();
  const signals = [];
  let linked;
  const fileSystem = {
    inspectPath: async (path) => directories.has(path) ? { isDirectory: true, isSymbolicLink: path === linked }
      : data.has(path) ? { isFile: true, isSymbolicLink: path === linked } : null,
    listDirectories: async () => [{ name: 'Project', isDirectory: true, isSymbolicLink: false }],
    readBytes: async (path) => data.get(path),
    writeBytesAtomically: async (path, bytes, { signal } = {}) => { signals.push(signal); writes.push(path); data.set(path, bytes); },
  };
  const store = createWorkspaceReferenceIndexStore({ root, paths, fileSystem });
  const key = { projectName: 'Project', sessionId: 'session-a' };
  assert.equal(await store.read(key), null);
  await store.write(key, { version: 1 });
  assert.deepEqual(writes, [target]);
  assert.deepEqual(await store.read(key), { version: 1 });
  linked = session;
  await assert.rejects(store.write(key, {}), /unsafe/iu);
  linked = target;
  await assert.rejects(store.read(key), /unsafe/iu);
  await assert.rejects(store.write({ ...key, sessionId: '../escape' }, {}), /identity/iu);
  assert.equal(writes.length, 1);
  linked = undefined;
  const conversations = createConversationReferenceIndexStore({ root, paths, fileSystem });
  await conversations.write(key, { version: 1 });
  assert.equal(writes[1], paths.resolveSessionFilePath(session, 'conversation-reference-index.json'));
  assert.deepEqual(await conversations.read(key), { version: 1 });
  const controller = new AbortController();
  await conversations.write(key, { version: 2 }, { signal: controller.signal });
  assert.equal(signals[2], controller.signal);
  controller.abort();
  await assert.rejects(conversations.write(key, { version: 3 }, { signal: controller.signal }), { name: 'AbortError' });
  assert.equal(writes.length, 3);
  linked = writes[1];
  await assert.rejects(conversations.write(key, {}), /unsafe/iu);
});

test('persists and restores a real session index, then replaces corrupted data', async () => {
  const owner = randomUUID();
  const fixture = await fs.mkdtemp(path.join(os.tmpdir(), `ataraxia-index-${owner}-`));
  const marker = path.join(fixture, '.ataraxia-test-owner');
  await fs.writeFile(marker, owner, { flag: 'wx' });
  try {
    const paths = createNodePathAdapter();
    const root = path.join(fixture, 'projects');
    const session = paths.resolveSessionPath(paths.resolveSessionRoot(paths.resolveProjectPath(root, 'Project')), 'session-a');
    await fs.mkdir(session, { recursive: true });
    const store = createWorkspaceReferenceIndexStore({ root, paths, fileSystem: createNodeFileSystemAdapter() });
    const hashText = (text) => createHash('sha256').update(text).digest('hex');
    let builds = 0;
    const index = () => createWorkspaceReferenceIndexApplication({ store, hashText, onBuild: () => { builds += 1; } });
    const request = { projectName: 'Project', sessionId: 'session-a', workspaceId: 'a'.repeat(64), maximumChunkCharacters: 128,
      files: [{ path: 'guide.md', content: 'original reference', content_available: true, sha256: hashText('original reference') }] };
    const initial = await index().getChunks(request);
    const target = path.join(session, 'reference-index.json');
    assert.equal(JSON.parse(await fs.readFile(target, 'utf8')).files[0].path, 'guide.md');
    assert.deepEqual(await index().getChunks(request), initial);
    assert.equal(builds, 1);
    await fs.writeFile(target, '{broken');
    assert.deepEqual(await index().getChunks(request), initial);
    assert.equal(builds, 2);
    assert.equal(JSON.parse(await fs.readFile(target, 'utf8')).version, 1);
  } finally {
    const actual = await fs.realpath(fixture);
    const temp = await fs.realpath(os.tmpdir());
    async function checkDirectory(directory) {
      for (const name of await fs.readdir(directory)) {
        const item = path.join(directory, name);
        const info = await fs.lstat(item);
        if (info.isSymbolicLink()) throw new Error('Unexpected test link.');
        if (info.isDirectory()) await checkDirectory(item);
      }
    }
    if (!(await fs.lstat(fixture)).isDirectory() || actual !== path.join(temp, path.basename(fixture))
        || await fs.readFile(marker, 'utf8') !== owner) throw new Error('Refusing to clean unowned fixture.');
    await checkDirectory(actual);
    await fs.rm(actual, { recursive: true });
  }
});
