import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { hashBytesSha256 } from '../../src/platform/node-sha256.js';
import { createWorkspaceArtifactPreviewApplication } from '../../src/application/workspace-artifact-preview-application.js';

const hash = (text) => createHash('sha256').update(text).digest('hex');
test('変更一覧にある現行ファイルだけを明示操作で開く', async () => {
  const candidateId = 'b'.repeat(32);
  const calls = [];
  const app = createWorkspaceArtifactPreviewApplication({
    pathApi: path.posix, hashBytes: hashBytesSha256, resolveSessionPath: () => '/session',
    readArtifactBytes: async () => assert.fail(),
    getTurnSnapshot: async ({ stage }) => snapshot(stage, stage === 'base' ? [] :
      [{ path: 'dir/result.md', text: 'ok' }, { path: 'run.cmd', text: 'x' }], candidateId),
    accessFile: async (...args) => calls.push(args),
    getConversation: async () => ({ entries: [{ kind: 'user_query', turn_status: 'completed', active_candidate_id: candidateId }] }),
  });
  const input = { projectName: 'Project', sessionId: 'session-1', queryEntryIndex: 0, candidateId };
  for (const [relativePath, action] of [['../result.md','open'], ['other.txt','reveal'], ['run.cmd','open'], ['dir/result.md','run']]) {
    await assert.rejects(app.access({ ...input, relativePath, action }));
  }
  assert.equal(calls.length, 0);
  for (const action of ['reveal', 'open']) await app.access({ ...input, relativePath: 'dir/result.md', action });
  assert.deepEqual(calls.map(([session, item, action]) => [session, item.sha256, action]),
    [['/session', hash('ok'), 'reveal'], ['/session', hash('ok'), 'open']]);
});
function snapshot(stage, files, candidateId = '') {
  return { manifest: { snapshot_stage: stage, session_id: 'session-1', query_entry_index: 0,
    query_sha256: 'a'.repeat(64), response_candidate_id: candidateId,
    workspace_files: files.map(({ path, text }) => ({ path, sha256: hash(text), byte_length: Buffer.byteLength(text) })) },
  workspace_files: files.map(({ path, text }) => ({ relative_path: path, sha256: hash(text),
    byte_length: Buffer.byteLength(text), source_path: `${hash(text)}.blob` })) };
}

test('lists verified changes from the selected completed response and reads content only on explicit request', async () => {
  const base = snapshot('base', [{ path: 'result.md', text: 'before' }]);
  const completed = snapshot('completed', [{ path: 'result.md', text: 'after' }, { path: 'new.json', text: '{}' }], 'b'.repeat(32));
  const calls = [];
  const app = createWorkspaceArtifactPreviewApplication({
    pathApi: path.posix,
    hashBytes: hashBytesSha256,
    resolveSessionPath: (projectName, sessionId) => { calls.push(['path', projectName, sessionId]); return 'C:\\synthetic\\session'; },
    getTurnSnapshot: async (input) => { calls.push(['snapshot', input.stage, input.candidateId]); return input.stage === 'base' ? base : completed; },
    readArtifactBytes: async (sourcePath, maximumBytes) => { calls.push(['read', sourcePath, maximumBytes]); return Buffer.from('after'); },
  });

  assert.deepEqual(await app.list({ projectName: 'Project', sessionId: 'session-1', queryEntryIndex: 0, candidateId: 'b'.repeat(32) }), [
    { relative_path: 'new.json', sha256: hash('{}'), byte_length: 2, previewable: true, unavailable_reason: '' },
    { relative_path: 'result.md', sha256: hash('after'), byte_length: 5, previewable: true, unavailable_reason: '' },
  ]);
  assert.equal(calls.filter(([kind]) => kind === 'read').length, 0);
  assert.deepEqual(await app.read({ projectName: 'Project', sessionId: 'session-1', queryEntryIndex: 0,
    candidateId: 'b'.repeat(32), relativePath: 'result.md' }), {
    relative_path: 'result.md', sha256: hash('after'), content: 'after',
  });
  assert.deepEqual(calls.filter(([kind]) => kind === 'snapshot').slice(-2).map(([, stage, candidate]) => [stage, candidate]),
    [['base', ''], ['completed', 'b'.repeat(32)]]);
  assert.equal(calls.at(-1)[0], 'read');
});

test('refuses stale, missing, or unavailable artifact before reading a blob', async () => {
  const base = snapshot('base', []);
  const completed = snapshot('completed', [{ path: 'image.png', text: 'not an image' }], 'c'.repeat(32));
  let reads = 0;
  const app = createWorkspaceArtifactPreviewApplication({
    pathApi: path.posix,
    hashBytes: hashBytesSha256,
    resolveSessionPath: () => 'C:\\synthetic\\session',
    getTurnSnapshot: async ({ stage }) => stage === 'base' ? base : completed,
    readArtifactBytes: async () => { reads += 1; return Buffer.from('not an image'); },
  });
  const input = { projectName: 'Project', sessionId: 'session-1', queryEntryIndex: 0, candidateId: 'c'.repeat(32) };
  await assert.rejects(app.read({ ...input, relativePath: 'image.png' }), { code: 'WORKSPACE_ARTIFACT_NOT_PREVIEWABLE' });
  await assert.rejects(app.read({ ...input, candidateId: 'd'.repeat(32), relativePath: 'image.png' }), { code: 'SNAPSHOT_NOT_FOUND' });
  await assert.rejects(app.read({ ...input, relativePath: '../image.png' }), /artifact/i);
  assert.equal(reads, 0);
});

test('validates project, session, entry, candidate, and read port before doing storage work', async () => {
  let resolved = 0;
  const app = createWorkspaceArtifactPreviewApplication({
    pathApi: path.posix,
    hashBytes: hashBytesSha256,
    resolveSessionPath: () => { resolved += 1; return 'session'; },
    getTurnSnapshot: async () => null,
    readArtifactBytes: async () => Buffer.alloc(0),
    hashBytes: hashBytesSha256,
  });
  assert.throws(() => createWorkspaceArtifactPreviewApplication({
    resolveSessionPath: () => '', getTurnSnapshot: async () => null,
    readArtifactBytes: async () => Buffer.alloc(0), pathApi: path.posix,
  }), /SHA-256 byte port/i);
  await assert.rejects(app.list({ projectName: '', sessionId: 'session-1', queryEntryIndex: 0, candidateId: 'a'.repeat(32) }));
  await assert.rejects(app.list({ projectName: 'P', sessionId: '../bad', queryEntryIndex: 0, candidateId: 'a'.repeat(32) }));
  await assert.rejects(app.list({ projectName: 'P', sessionId: 'session-1', queryEntryIndex: -1, candidateId: 'a'.repeat(32) }));
  assert.equal(resolved, 0);
});
