import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createWorkspaceReferenceIndexApplication } from '../../src/application/workspace-reference-index-application.js';
import { buildWorkspaceReferenceChunks } from '../../src/domain/workspace-reference-retrieval.js';

const hashText = (text) => createHash('sha256').update(text).digest('hex');
const file = (path, content) => ({ path, content, sha256: hashText(content), content_available: true });

test('reuses unchanged chunks, rebuilds changes and removes deleted sources per session', async () => {
  const stored = new Map();
  let builds = [];
  const index = createWorkspaceReferenceIndexApplication({ hashText,
    store: { read: async (key) => structuredClone(stored.get(JSON.stringify(key))), write: async (key, value) => stored.set(JSON.stringify(key), structuredClone(value)) },
    onBuild: (path) => builds.push(path) });
  const request = { projectName: 'Project', sessionId: 'session-a', workspaceId: 'a'.repeat(64), maximumChunkCharacters: 128 };
  const first = await index.getChunks({ ...request, files: [file('a.md', 'alpha text'), file('b.md', 'beta text')] });
  assert.equal(first.length, 2);
  assert.deepEqual(builds, ['a.md', 'b.md']);
  builds = [];
  const next = await index.getChunks({ ...request, files: [file('a.md', 'alpha text'), file('c.md', 'gamma text')] });
  assert.deepEqual(builds, ['c.md']);
  assert.deepEqual(next.map((chunk) => chunk.path), ['a.md', 'c.md']);
  assert.deepEqual([...stored.values()][0].files.map((entry) => entry.path), ['a.md', 'c.md']);
  await index.getChunks({ ...request, sessionId: 'session-b', files: [file('a.md', 'alpha text')] });
  assert.deepEqual(builds, ['c.md', 'a.md']);
  assert.equal(stored.size, 2);
});

test('rebuilds corrupted, stale and tampered entries and does not publish a failed write', async () => {
  let snapshot;
  let builds = 0;
  let failWrite = false;
  const index = createWorkspaceReferenceIndexApplication({ hashText, onBuild: () => { builds += 1; },
    store: { read: async () => structuredClone(snapshot), write: async (_key, value) => {
      if (failWrite) throw new Error('disk full');
      snapshot = structuredClone(value);
    } } });
  const request = { projectName: 'Project', sessionId: 'session-a', workspaceId: 'a'.repeat(64), maximumChunkCharacters: 128, files: [file('a.md', 'alpha text')] };
  await index.getChunks(request);
  snapshot.files[0].chunks[0].content = 'injected text';
  await index.getChunks(request);
  assert.equal(builds, 2);
  snapshot.version = -1;
  await index.getChunks(request);
  assert.equal(builds, 3);
  const before = structuredClone(snapshot);
  failWrite = true;
  await assert.rejects(index.getChunks({ ...request, files: [file('a.md', 'changed text')] }), /disk full/u);
  assert.deepEqual(snapshot, before);
});

test('restored chunks match fresh extraction across long lines and source locations', async () => {
  let snapshot;
  let builds = 0;
  const store = { read: async () => structuredClone(snapshot), write: async (_key, value) => { snapshot = structuredClone(value); } };
  const makeIndex = () => createWorkspaceReferenceIndexApplication({ store, hashText, onBuild: () => { builds += 1; } });
  const pdf = { ...file('manual.pdf', `## PDFページ 1\n${'長い文章'.repeat(80)}\n\n## PDFページ 2\n次の説明`),
    source_pages: [1, 2], already_in_workspace_snapshot: false };
  const request = { projectName: 'Project', sessionId: 'session-a', workspaceId: 'a'.repeat(64),
    maximumChunkCharacters: 128, files: [pdf] };
  const expected = buildWorkspaceReferenceChunks([pdf], 128, hashText);
  assert.deepEqual(await makeIndex().getChunks(request), expected);
  assert.deepEqual(await makeIndex().getChunks(request), expected);
  assert.equal(builds, 1, 'a new application instance must reuse persisted chunks');
  snapshot.files[0].chunks[0].content = 'unrelated content';
  snapshot.files[0].checksum = hashText(JSON.stringify(snapshot.files[0].chunks));
  assert.deepEqual(await makeIndex().getChunks(request), expected);
  assert.equal(builds, 2, 'even a recalculated checksum cannot authorize text absent from the source');
});

test('serializes updates to the same session and invalidates workspace and chunk settings', async () => {
  let snapshot;
  let builds = 0;
  const index = createWorkspaceReferenceIndexApplication({ hashText, onBuild: () => { builds += 1; },
    store: { read: async () => structuredClone(snapshot), write: async (_key, value) => {
      await new Promise((resolve) => setImmediate(resolve));
      snapshot = structuredClone(value);
    } } });
  const request = { projectName: 'Project', sessionId: 'session-a', workspaceId: 'a'.repeat(64),
    maximumChunkCharacters: 128, files: [file('a.md', 'alpha')] };
  await Promise.all([index.getChunks(request), index.getChunks({ ...request, files: [file('b.md', 'beta')] })]);
  assert.deepEqual(snapshot.files.map((entry) => entry.path), ['b.md']);
  await index.getChunks({ ...request, workspaceId: 'b'.repeat(64) });
  await index.getChunks({ ...request, workspaceId: 'b'.repeat(64), maximumChunkCharacters: 256 });
  assert.equal(builds, 4);
  await index.getChunks({ ...request, files: [] });
  assert.deepEqual(snapshot.files, []);
});
