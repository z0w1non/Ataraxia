import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { createNodePathAdapter } from '../../src/platform/node-path-adapter.js';
import { createWorkspaceChangeAdapter } from '../../src/platform/workspace-change-adapter.js';
import { createEpubTextExtractor } from '../../src/platform/epub-text-extractor.js';
import { makeSyntheticEpub } from '../fixtures/synthetic-epub.js';

const sha = (value) => createHash('sha256').update(Buffer.from(value, 'utf8')).digest('hex');

function setup(initial = {}, { extractPdfText, extractEpubText } = {}) {
  const root = path.resolve('synthetic-workspace-root');
  const files = new Map(Object.entries(initial).map(([key, value]) => [path.join(root, key), Buffer.from(value)]));
  const links = new Set();
  const writes = [];
  const hashCalls = [];
  const failWrites = new Map();
  const jsonFiles = new Map();
  const fileSystem = {
    async inspectPath(filePath) {
      if (links.has(filePath)) return { isSymbolicLink: true, isDirectory: false, isFile: false, size: 0 };
      if (jsonFiles.has(filePath)) return { isSymbolicLink: false, isDirectory: false, isFile: true, size: Buffer.byteLength(JSON.stringify(jsonFiles.get(filePath))) };
      if (filePath === root || [...files.keys()].some((candidate) => candidate.startsWith(`${filePath}${path.sep}`))) {
        return { isSymbolicLink: false, isDirectory: true, isFile: false, size: 0 };
      }
      if (files.has(filePath)) return { isSymbolicLink: false, isDirectory: false, isFile: true, size: files.get(filePath).byteLength };
      return null;
    },
    async listEntries(directoryPath) {
      const entries = new Map();
      for (const candidate of files.keys()) {
        const relative = path.relative(directoryPath, candidate);
        if (!relative || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) continue;
        const [name, ...rest] = relative.split(path.sep);
        entries.set(name, rest.length > 0 ? { name, isDirectory: true, isFile: false, isSymbolicLink: false, size: 0 }
          : { name, isDirectory: false, isFile: true, isSymbolicLink: false, size: files.get(candidate).byteLength });
      }
      for (const link of links) {
        const relative = path.relative(directoryPath, link);
        if (relative && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative)) {
          const [name] = relative.split(path.sep);
          if (!entries.has(name)) entries.set(name, { name, isDirectory: false, isFile: false, isSymbolicLink: true, size: 0 });
        }
      }
      return [...entries.values()];
    },
    async readBytes(filePath) { return Buffer.from(files.get(filePath)); },
    async hashFile(filePath) { hashCalls.push(filePath); return sha(files.get(filePath)); },
    async writeBytesAtomically(filePath, bytes) {
      writes.push(filePath);
      const failure = failWrites.get(filePath);
      if (failure?.skip > 0) failure.skip -= 1;
      else if (failure?.remaining > 0) {
        failure.remaining -= 1;
        throw new Error('synthetic write failure');
      }
      files.set(filePath, Buffer.from(bytes));
    },
    async deleteFile(filePath) { files.delete(filePath); jsonFiles.delete(filePath); },
    async ensureDirectory() {},
    async writeJsonAtomically(filePath, value) { jsonFiles.set(filePath, structuredClone(value)); },
    async readJson(filePath) { if (!jsonFiles.has(filePath)) throw Object.assign(new Error('missing'), { code: 'ENOENT' }); return structuredClone(jsonFiles.get(filePath)); },
  };
  const paths = {
    pathApi: createNodePathAdapter().pathApi,
    resolveWorkspaceFilePath: (base, relative) => path.resolve(base, relative),
    isWithinDirectory(base, target) { const relative = path.relative(base, target); return relative !== '' && relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative); },
  };
  return {
    root, adapter: createWorkspaceChangeAdapter({ fileSystem, paths, extractPdfText, extractEpubText }),
    files, links, writes, jsonFiles, hashCalls,
    failWrite(filePath, skip = 0, count = 1) { failWrites.set(filePath, { skip, remaining: count }); },
    allowWrite(filePath) { failWrites.delete(filePath); },
  };
}

function replace(path, base, after) {
  return { path, action: base === null ? 'create' : 'modify', base_hash: sha(base ?? ''), operations: [
    { op: 'replace', count: 0, lines: after.split(/\r\n|\n|\r/) },
  ] };
}

test('workspace change operations survive JSON round-trip and reject an inconsistent base before writes', async () => {
  const { root, adapter, files, writes } = setup({ 'a.txt': 'before' });
  const serialized = JSON.stringify([replace('a.txt', 'before', 'after')]);
  const changes = JSON.parse(serialized);
  const plan = await adapter.prepareChanges(root, changes);
  const result = await adapter.commitChanges(root, plan);
  assert.deepEqual(result.files_changed, ['a.txt']);
  assert.equal(files.get(path.join(root, 'a.txt')).toString(), 'after');
  const writeCount = writes.length;
  await assert.rejects(adapter.prepareChanges(root, [replace('a.txt', 'before', 'stale')]), { code: 'WORKSPACE_BASE_HASH_MISMATCH' });
  assert.equal(writes.length, writeCount);
});

test('validates every file change before applying and verifies base hashes', async () => {
  const { root, adapter, files, writes } = setup({ 'a.txt': 'before', 'other.txt': 'current' });
  const plan = await adapter.prepareChanges(root, [replace('a.txt', 'before', 'after'), replace('new/b.txt', null, 'new file')]);
  assert.equal(writes.length, 0);
  assert.deepEqual(plan.map((item) => item.relativePath), ['a.txt', 'new/b.txt']);
  await assert.rejects(adapter.prepareChanges(root, [
    replace('a.txt', 'before', 'change'), replace('other.txt', 'stale', 'bad'),
  ]), /base hash/i);
  assert.equal(writes.length, 0);
  assert.equal(files.get(path.join(root, 'a.txt')).toString(), 'before');
});

test('変更確認後に外部更新された場合は全操作を拒否して既存内容を保持する', async () => {
  const { root, adapter, files, writes, jsonFiles } = setup({ 'a.txt': 'before', 'b.txt': 'original' });
  const plan = await adapter.prepareChanges(root, [replace('a.txt', 'before', 'after'), replace('b.txt', 'original', 'changed')]);
  files.set(path.join(root, 'b.txt'), Buffer.from('external update'));
  await assert.rejects(adapter.commitChanges(root, plan), { code: 'WORKSPACE_CHANGED_AFTER_VALIDATION' });
  assert.deepEqual(writes, []);
  assert.equal(jsonFiles.size, 0);
  assert.equal(files.get(path.join(root, 'a.txt')).toString(), 'before');
  assert.equal(files.get(path.join(root, 'b.txt')).toString(), 'external update');
});

test('rejects traversal, reserved names, symlink parents, and duplicate portable paths before writes', async () => {
  const { root, adapter, links, writes } = setup();
  links.add(path.join(root, 'linked'));
  for (const relative of ['../outside', '/absolute', 'C:\\outside', 'CON.txt', 'folder\0file.txt', 'linked/file.txt']) {
    await assert.rejects(adapter.prepareChanges(root, [replace(relative, null, 'x')]), undefined, relative);
  }
  await assert.rejects(adapter.prepareChanges(root, [replace('A.txt', null, 'a'), replace('a.TXT', null, 'b')]), /duplicate/i);
  assert.equal(writes.length, 0);
});

test('確定操作の実パス検査は存在・欠落を返し、リンクと逸脱を拒否する', async () => {
  const { root, adapter, links, writes } = setup({ 'docs/existing.md': 'content' });
  links.add(path.join(root, 'linked'));
  assert.deepEqual(await adapter.inspectWorkspacePaths(root, ['docs/existing.md', 'docs/missing.md']), [
    { path: 'docs/existing.md', exists: true }, { path: 'docs/missing.md', exists: false },
  ]);
  for (const target of ['linked', 'linked/file.md', '../outside']) {
    await assert.rejects(adapter.inspectWorkspacePaths(root, [target]));
  }
  assert.deepEqual(writes, []);
});

test('uses injected POSIX path grammar for workspace targets and journal paths on a Windows host', async () => {
  const paths = createNodePathAdapter({ platform: 'linux' });
  const root = '/synthetic/workspace';
  const files = new Map();
  const jsonFiles = new Map();
  const writes = [];
  const fileSystem = {
    async inspectPath(filePath) {
      if (jsonFiles.has(filePath)) return { isFile: true, isDirectory: false, isSymbolicLink: false, size: 1 };
      if (filePath === root || [...files.keys()].some((candidate) => candidate.startsWith(`${filePath}/`))) {
        return { isFile: false, isDirectory: true, isSymbolicLink: false, size: 0 };
      }
      if (files.has(filePath)) return { isFile: true, isDirectory: false, isSymbolicLink: false, size: files.get(filePath).length };
      return null;
    },
    async readBytes(filePath) { return Buffer.from(files.get(filePath)); },
    async hashFile(filePath) { return sha(files.get(filePath).toString('utf8')); },
    async writeBytesAtomically(filePath, bytes) { writes.push(filePath); files.set(filePath, Buffer.from(bytes)); },
    async deleteFile(filePath) { files.delete(filePath); jsonFiles.delete(filePath); },
    async ensureDirectory() {},
    async listEntries() { return []; },
    async writeJsonAtomically(filePath, value) { jsonFiles.set(filePath, structuredClone(value)); },
    async readJson(filePath) { return structuredClone(jsonFiles.get(filePath)); },
  };
  const adapter = createWorkspaceChangeAdapter({ fileSystem, paths: {
    ...paths,
    resolveWorkspaceFilePath: (workspaceRoot, relativePath) => paths.pathApi.resolve(workspaceRoot, relativePath),
  } });
  const plan = await adapter.prepareChanges(root, [replace('nested/notes.md', null, 'portable path')]);
  assert.equal(plan[0].targetPath, '/synthetic/workspace/nested/notes.md');
  assert.equal(plan[0].relativePath, 'nested/notes.md');
  assert.deepEqual(writes, []);
});

test('reads explicitly selected workspace documents only after exact selection hash and path validation', async () => {
  const body = 'Selected reference body.';
  const { root, adapter } = setup({ 'docs/brief.md': body, 'docs/unselected.md': 'Must not be attached.' });
  const result = await adapter.readExplicitWorkspaceAttachments(root, {
    paths: ['docs/brief.md'], expectedSourceHashes: { 'docs/brief.md': sha(body) },
  });
  assert.deepEqual(result, [{ path: 'docs/brief.md', line_start: 1, line_end: 1,
    source_sha256: sha(body), content_sha256: sha(body), source_members: [], source_pages: [], content: body,
    already_in_workspace_snapshot: false, matched_terms: [], retrieval_mode: 'explicit_attachment',
    is_explicit_attachment: true }]);
});

test('refuses changed, unselected, duplicate, unsupported, and linked explicit references without partial results', async () => {
  const { root, adapter, files, links } = setup({ 'docs/brief.md': 'selected', 'docs/other.md': 'other' });
  const hashes = { 'docs/brief.md': sha('selected') };
  files.set(path.join(root, 'docs/brief.md'), Buffer.from('changed'));
  await assert.rejects(adapter.readExplicitWorkspaceAttachments(root, { paths: ['docs/brief.md'], expectedSourceHashes: hashes }), /changed since selection/u);
  await assert.rejects(adapter.readExplicitWorkspaceAttachments(root, { paths: ['docs/other.md'], expectedSourceHashes: hashes }), /no matching source hash/u);
  files.set(path.join(root, 'docs/brief.md'), Buffer.from('selected'));
  await assert.rejects(adapter.readExplicitWorkspaceAttachments(root, { paths: ['docs/brief.md', 'docs/brief.md'], expectedSourceHashes: hashes }), /duplicate/u);
  await assert.rejects(adapter.readExplicitWorkspaceAttachments(root, { paths: ['../outside.md'], expectedSourceHashes: { '../outside.md': sha('x') } }));
  await assert.rejects(adapter.readExplicitWorkspaceAttachments(root, { paths: ['docs/image.png'], expectedSourceHashes: { 'docs/image.png': sha('x') } }), /unsupported/u);
  files.set(path.join(root, 'docs/brief.md'), Buffer.from('selected'));
  links.add(path.join(root, 'linked.md'));
  await assert.rejects(adapter.readExplicitWorkspaceAttachments(root, { paths: ['linked.md'], expectedSourceHashes: { 'linked.md': sha('selected') } }), /unsafe|regular/u);
});

test('commits a validated batch and restores already changed files when a later write fails', async () => {
  const { root, adapter, files, writes, failWrite } = setup({ 'a.txt': 'before A', 'b.txt': 'before B' });
  const changes = [replace('a.txt', 'before A', 'after A'), replace('b.txt', 'before B', 'after B')];
  const plan = await adapter.prepareChanges(root, changes);
  failWrite(path.join(root, 'b.txt'));
  await assert.rejects(adapter.commitChanges(root, plan), /synthetic write failure/);
  assert.equal(files.get(path.join(root, 'a.txt')).toString(), 'before A');
  assert.equal(files.get(path.join(root, 'b.txt')).toString(), 'before B');
  assert.deepEqual(writes, [path.join(root, 'a.txt'), path.join(root, 'b.txt'), path.join(root, 'a.txt')]);
});

test('keeps a durable journal until explicit recovery and never restores it during reads', async () => {
  const { root, adapter, files, jsonFiles, writes, failWrite, allowWrite } = setup({ 'a.txt': 'before A', 'b.txt': 'before B' });
  const aPath = path.join(root, 'a.txt');
  const bPath = path.join(root, 'b.txt');
  const plan = await adapter.prepareChanges(root, [replace('a.txt', 'before A', 'after A'), replace('b.txt', 'before B', 'after B')]);
  failWrite(bPath);
  failWrite(aPath, 1);
  await assert.rejects(adapter.commitChanges(root, plan), AggregateError);
  assert.equal(files.get(aPath).toString(), 'after A');
  assert.equal(jsonFiles.has(path.join(root, '.ataraxia-run-journal.json')), true);

  allowWrite(aPath);
  files.set(bPath, Buffer.from('external edit'));
  await assert.rejects(adapter.recoverChanges(root), { code: 'WORKSPACE_ROLLBACK_CONFLICT' });
  assert.equal(jsonFiles.has(path.join(root, '.ataraxia-run-journal.json')), true);
  files.set(bPath, Buffer.from('before B'));
  const previousWrites = writes.length;
  await assert.rejects(adapter.readWorkspaceFiles(root), { code: 'WORKSPACE_RECOVERY_REQUIRED' });
  await assert.rejects(adapter.prepareChanges(root, []), { code: 'WORKSPACE_RECOVERY_REQUIRED' });
  assert.equal(writes.length, previousWrites);
  assert.equal(files.get(aPath).toString(), 'after A');
  assert.equal(jsonFiles.has(path.join(root, '.ataraxia-run-journal.json')), true);
  await adapter.recoverChanges(root);
  assert.equal(files.get(aPath).toString(), 'before A');
  assert.equal(files.get(bPath).toString(), 'before B');
  assert.equal(jsonFiles.has(path.join(root, '.ataraxia-run-journal.json')), false);
});

test('rechecks the complete batch against concurrent edits before the first write', async () => {
  const { root, adapter, files, writes } = setup({ 'a.txt': 'before A', 'b.txt': 'before B' });
  const plan = await adapter.prepareChanges(root, [replace('a.txt', 'before A', 'after A'), replace('b.txt', 'before B', 'after B')]);
  files.set(path.join(root, 'b.txt'), Buffer.from('concurrent edit'));
  await assert.rejects(adapter.commitChanges(root, plan), /changed after validation/i);
  assert.equal(files.get(path.join(root, 'a.txt')).toString(), 'before A');
  assert.equal(writes.length, 0);
});

test('builds a bounded deterministic UTF-8 workspace snapshot and skips linked entries', async () => {
  const { root, adapter, links } = setup({ 'b.txt': 'second', 'a.txt': 'first', 'large.txt': 'too large' });
  links.add(path.join(root, 'linked.txt'));
  const snapshot = await adapter.readWorkspaceFiles(root, { maxFileBytes: 6, maxTotalBytes: 6 });
  assert.deepEqual(snapshot.map((entry) => entry.path), ['a.txt', 'b.txt', 'large.txt']);
  assert.equal(snapshot[0].content, 'first');
  assert.equal(snapshot[0].content_available, true);
  assert.equal(snapshot[1].content_available, false);
  assert.equal(snapshot[1].sha256, sha('second'));
  assert.equal(snapshot[2].content_available, false);
});

test('rejects an oversized workspace inventory before hashing or reading any file', async () => {
  const { root, adapter, hashCalls } = setup({ 'a.txt': 'first', 'b.txt': 'second', 'c.txt': 'third' });
  await assert.rejects(adapter.readWorkspaceFiles(root, { maximumEntries: 2 }), /exceeds 2 entries/u);
  assert.deepEqual(hashCalls, []);
});

test('reads bounded text reference documents, preserves byte hashes, and reports unsupported PDF/EPUB formats', async () => {
  const source = Buffer.from('\uFEFFcheckpoint recovery reference', 'utf8');
  const { root, adapter, links } = setup({
    'docs/guide.md': source,
    'docs/book.pdf': Buffer.from('%PDF synthetic'),
    'docs/book.epub': Buffer.from('PK synthetic'),
    'docs/image.png': Buffer.from([0x89, 0x50, 0x4e, 0x47]),
    'docs/binary.md': Buffer.from([0xff, 0xfe]),
    'docs/nul.md': Buffer.from('unsafe\0text'),
    'docs/too-large.txt': Buffer.alloc(2048, 0x61),
  });
  links.add(path.join(root, 'docs', 'linked.md'));
  const result = await adapter.readWorkspaceReferenceFiles(root, { maxFileBytes: 1024, maxTotalBytes: 2048, maxFiles: 10 });
  assert.deepEqual(result.files.map(({ path: relativePath }) => relativePath), ['docs/guide.md']);
  assert.equal(result.files[0].content, 'checkpoint recovery reference');
  assert.equal(result.files[0].sha256, sha(source));
  assert.equal(result.files[0].content_available, true);
  assert.deepEqual(result.unsupported_extensions, ['.epub', '.pdf']);
});

test('rejects an invalid reference reader root and enforces the bounded scan contract', async () => {
  const { adapter } = setup({ 'a.md': 'reference' });
  await assert.rejects(adapter.readWorkspaceReferenceFiles('relative/root'), /absolute/i);
  await assert.rejects(adapter.readWorkspaceReferenceFiles(path.resolve('missing-root')), { code: 'UNSAFE_WORKSPACE_PATH' });
  await assert.rejects(adapter.readWorkspaceReferenceFiles(path.resolve('synthetic-workspace-root'), { maxFileBytes: 1 }), /limits/i);
});

test('reference inventory skips ignored directories and links, sorts paths, and excludes stale snapshot hashes', async () => {
  const { root, adapter, links } = setup({
    'zeta.md': 'last document',
    'alpha.md': 'snapshot remains current',
    'changed.md': 'new bytes differ',
    '.git/hidden.md': 'must stay ignored',
  });
  links.add(path.join(root, 'linked.md'));
  const result = await adapter.readWorkspaceReferenceFiles(root, {
    maxFileBytes: 1024,
    maxTotalBytes: 4096,
    maxFiles: 10,
    snapshotFiles: [
      { path: 'alpha.md', sha256: sha('snapshot remains current'), content_available: true },
      { path: 'changed.md', sha256: sha('older version'), content_available: true },
    ],
  });

  assert.deepEqual(result.files.map((file) => file.path), ['alpha.md', 'zeta.md']);
  assert.equal(result.files[0].already_in_workspace_snapshot, true);
  assert.equal(result.files[0].content, 'snapshot remains current');
  assert.equal(result.files.some((file) => file.path === 'changed.md'), false);
  assert.deepEqual(result.unsupported_extensions, []);
});

test('extracts PDF reference pages through the injected parser port and reports parser failures without paths', async () => {
  const pdfBytes = Buffer.from('%PDF-1.4 synthetic bytes');
  const calls = [];
  const { root, adapter } = setup({ 'docs/manual.pdf': pdfBytes, 'docs/book.epub': Buffer.from('epub') }, {
    async extractPdfText(bytes, options) {
      calls.push({ byteLength: bytes.byteLength, options });
      return { content: '## PDFページ 2\nrestore the workspace journal', content_sha256: sha('## PDFページ 2\nrestore the workspace journal'), source_pages: [2] };
    },
  });
  const result = await adapter.readWorkspaceReferenceFiles(root, { maxFileBytes: 1024, maxTotalBytes: 2048, maxFiles: 10 });
  assert.deepEqual(calls, [{ byteLength: pdfBytes.byteLength, options: { maximumExpandedBytes: 2048 } }]);
  assert.equal(result.files.length, 1);
  assert.equal(result.files[0].path, 'docs/manual.pdf');
  assert.deepEqual(result.files[0].source_pages, [2]);
  assert.equal(result.files[0].content.includes('restore the workspace journal'), true);
  assert.deepEqual(result.unsupported_extensions, ['.epub']);
  assert.deepEqual(result.extraction_failures, []);

  const failed = setup({ 'private-name.pdf': pdfBytes }, { async extractPdfText() { throw new Error('synthetic parse failure'); } });
  const failedResult = await failed.adapter.readWorkspaceReferenceFiles(failed.root,
    { maxFileBytes: 1024, maxTotalBytes: 2048, maxFiles: 10 });
  assert.deepEqual(failedResult.files, []);
  assert.deepEqual(failedResult.extraction_failures, ['.pdf']);
  assert.equal(JSON.stringify(failedResult).includes('private-name'), false);
});

test('extracts EPUB spine sections through the injected parser port and reports failures without paths', async () => {
  const epubBytes = makeSyntheticEpub({ chapters: {
    'OPS/recovery.xhtml': '<h1>Recovery</h1><p>restore the workspace journal</p>',
  } });
  const { root, adapter } = setup({ 'docs/book.epub': epubBytes }, { extractEpubText: createEpubTextExtractor() });
  const result = await adapter.readWorkspaceReferenceFiles(root, { maxFileBytes: 1024, maxTotalBytes: 8192, maxFiles: 10 });
  assert.equal(result.files.length, 1);
  assert.equal(result.files[0].path, 'docs/book.epub');
  assert.deepEqual(result.files[0].source_members, ['OPS/recovery.xhtml']);
  assert.match(result.files[0].content, /restore the workspace journal/u);
  assert.deepEqual(result.unsupported_extensions, []);
  assert.deepEqual(result.extraction_failures, []);

  const failed = setup({ 'private-name.epub': epubBytes }, { async extractEpubText() { throw new Error('synthetic parse failure'); } });
  const failedResult = await failed.adapter.readWorkspaceReferenceFiles(failed.root,
    { maxFileBytes: 1024, maxTotalBytes: 8192, maxFiles: 10 });
  assert.deepEqual(failedResult.files, []);
  assert.deepEqual(failedResult.extraction_failures, ['.epub']);
  assert.equal(JSON.stringify(failedResult).includes('private-name'), false);
});

test('permission filtering precedes file hashes and reference reads', async () => {
  const { root, adapter, hashCalls } = setup({ 'public.txt': 'public', 'private/secret.txt': 'secret' });
  const filterReadablePaths = async (paths) => paths.filter((path) => !path.startsWith('private/'));
  const snapshot = await adapter.readWorkspaceFiles(root, { filterReadablePaths });
  assert.deepEqual(snapshot.map((file) => file.path), ['public.txt']);
  assert.equal(hashCalls.length, 1);
  const references = await adapter.readWorkspaceReferenceFiles(root, {
    filterReadablePaths, maxFileBytes: 1024, maxTotalBytes: 8192, maxFiles: 10,
  });
  assert.deepEqual(references.files.map((file) => file.path), ['public.txt']);
});
