import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createWorkspaceReferenceIndexApplication } from '../../src/application/workspace-reference-index-application.js';
import { createWorkspaceIndexManagement } from '../../src/application/workspace-index-management.js';
import { observeReferenceIndexLifetime } from '../../src/application/conversation-reference-background.js';

const hashText = (text) => createHash('sha256').update(text).digest('hex');
test('索引管理は許可済み作業対象を照合し、再構築と検索根拠を返す', async () => {
  let stored = null;
  let content = 'database recovery';
  let enabled = true;
  const builds = [];
  const index = createWorkspaceReferenceIndexApplication({ hashText,
    store: { read: async () => stored, write: async (_key, value) => { stored = structuredClone(value); } },
    onBuild: (path) => builds.push(path) });
  const management = createWorkspaceIndexManagement({ hashText, index,
    getTask: async () => ({ working_directory: 'workspace' }),
    resolveWorkspace: async () => '/synthetic/workspace',
    getSettings: async () => ({ reference_enabled: enabled, reference_max_results: 3 }),
    readFiles: async () => ({ files: [{ path: 'guide.md', content, content_available: true, sha256: hashText(content) }] }) });
  const id = { projectName: 'P', sessionId: 'session-a' };
  assert.equal((await management.getStatus(id)).state, 'missing');
  assert.equal((await management.rebuild(id)).state, 'ready');
  assert.deepEqual(builds, ['guide.md']);
  await management.rebuild(id);
  assert.deepEqual(builds, ['guide.md', 'guide.md']);
  const results = await management.search({ ...id, query: 'database' });
  assert.equal(results[0].path, 'guide.md');
  assert.equal(results[0].source_sha256, hashText(content));
  content = 'changed content';
  assert.equal((await management.getStatus(id)).state, 'stale');
  enabled = false;
  assert.equal((await management.getStatus(id)).state, 'disabled');
  await assert.rejects(management.rebuild(id), /disabled/u);
  assert.deepEqual(await management.search({ ...id, query: 'changed' }), []);
});

test('索引管理は不正な検索と読取拒否を伝え、書き込まない', async () => {
  let writes = 0;
  const index = createWorkspaceReferenceIndexApplication({ hashText,
    store: { read: async () => null, write: async () => { writes += 1; } } });
  const management = createWorkspaceIndexManagement({ hashText, index,
    getTask: async () => ({}), resolveWorkspace: async () => '/safe',
    getSettings: async () => ({}), readFiles: async () => { throw new Error('denied'); } });
  const id = { projectName: 'P', sessionId: 'session-a' };
  await assert.rejects(management.search({ ...id, query: '' }), /query/u);
  await assert.rejects(management.rebuild(id), /denied/u);
  assert.equal(writes, 0);
});

test('再構築の中止と設定変更時の停止は読取完了後も保存しない', async () => {
  let release;
  let started;
  const reading = new Promise((resolve) => { started = resolve; });
  const read = new Promise((resolve) => { release = resolve; });
  let writes = 0;
  const index = createWorkspaceReferenceIndexApplication({ hashText,
    store: { read: async () => null, write: async () => { writes += 1; } } });
  const management = createWorkspaceIndexManagement({ hashText, index,
    getTask: async () => ({}), resolveWorkspace: async () => '/safe', getSettings: async () => ({}),
    readFiles: async () => { started(); await read; return { files: [] }; } });
  const identity = { projectName: 'P', sessionId: 'session-a' };
  const building = management.rebuild(identity);
  await reading;
  assert.equal((await management.getStatus(identity)).state, 'building');
  management.cancelProject('p');
  release();
  await assert.rejects(building, { name: 'AbortError' });
  assert.equal(writes, 0);
});

test('セッション削除は進行中の再構築が終了するまで待つ', async () => {
  let release;
  let started;
  const reading = new Promise((resolve) => { started = resolve; });
  const read = new Promise((resolve) => { release = resolve; });
  let deleted = false;
  const index = createWorkspaceReferenceIndexApplication({ hashText,
    store: { read: async () => null, write: async () => assert.fail('cancelled build wrote an index') } });
  const management = createWorkspaceIndexManagement({ hashText, index,
    getTask: async () => ({}), resolveWorkspace: async () => '/safe', getSettings: async () => ({}),
    readFiles: async () => { started(); await read; return { files: [] }; } });
  const identity = { projectName: 'P', sessionId: 'session-a' };
  const building = management.rebuild(identity);
  const rejected = assert.rejects(building, { name: 'AbortError' });
  await reading;
  const store = observeReferenceIndexLifetime({ deleteSession: async () => { deleted = true; } }, () => null, () => management);
  const deletion = store.deleteSession('P', 'session-a');
  await Promise.resolve();
  assert.equal(deleted, false);
  release();
  await Promise.all([deletion, rejected]);
  assert.equal(deleted, true);
});

test('セッション削除は進行中の検索を中止してから索引を削除する', async () => {
  let release;
  let started;
  const reading = new Promise((resolve) => { started = resolve; });
  const read = new Promise((resolve) => { release = resolve; });
  let deleted = false;
  const index = createWorkspaceReferenceIndexApplication({ hashText,
    store: { read: async () => null, write: async () => assert.fail('中止した検索が索引を保存した') } });
  const management = createWorkspaceIndexManagement({ hashText, index,
    getTask: async () => ({}), resolveWorkspace: async () => '/safe', getSettings: async () => ({}),
    readFiles: async () => { started(); await read; return { files: [] }; } });
  const searching = management.search({ projectName: 'P', sessionId: 'session-a', query: 'database' });
  const rejected = assert.rejects(searching, { name: 'AbortError' });
  await reading;
  const store = observeReferenceIndexLifetime({ deleteSession: async () => { deleted = true; } }, () => null, () => management);
  const deletion = store.deleteSession('P', 'session-a');
  await Promise.resolve();
  assert.equal(deleted, false);
  release();
  await Promise.all([deletion, rejected]);
  assert.equal(deleted, true);
});

test('索引への保存中に中止しても停止は保存完了を待ち検索結果を返さない', async () => {
  let release;
  let started;
  const writing = new Promise((resolve) => { started = resolve; });
  const write = new Promise((resolve) => { release = resolve; });
  const index = createWorkspaceReferenceIndexApplication({ hashText,
    store: { read: async () => null, write: async () => { started(); await write; } } });
  const management = createWorkspaceIndexManagement({ hashText, index,
    getTask: async () => ({}), resolveWorkspace: async () => '/safe', getSettings: async () => ({}),
    readFiles: async () => ({ files: [] }) });
  const identity = { projectName: 'P', sessionId: 'session-a' };
  const searching = management.search({ ...identity, query: 'database' });
  const rejected = assert.rejects(searching, { name: 'AbortError' });
  await writing;
  let stopped = false;
  const stopping = management.stop(identity).then(() => { stopped = true; });
  await Promise.resolve();
  assert.equal(stopped, false);
  release();
  await Promise.all([stopping, rejected]);
});
