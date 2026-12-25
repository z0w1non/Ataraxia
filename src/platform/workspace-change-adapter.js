import { createHash } from 'node:crypto';

const maximumFiles = 100;
const maximumOperations = 5000;
const maximumFileBytes = 1_048_576;
const journalName = '.ataraxia-run-journal.json';
const maximumJournalBytes = 8_388_608;
const invalid = (code, message) => Object.assign(new TypeError(message), { code });
const fileHash = (bytes) => createHash('sha256').update(bytes).digest('hex');
const reservedSegment = /^(?:CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])(?:\..*)?$/i;

function normalizeRelativePath(value) {
  if (typeof value !== 'string' || !value.trim() || value.includes('\0')
      || /^[\\/]/.test(value) || /^[A-Za-z]:/.test(value)) {
    throw invalid('WORKSPACE_PATH_INVALID', 'Workspace change path must be a safe relative path.');
  }
  const normalized = value.replaceAll('\\', '/');
  const segments = normalized.split('/');
  if (segments.some((segment) => !segment || segment === '.' || segment === '..'
      || /[\x00-\x1f\x7f<>:"|?*]/.test(segment) || segment.endsWith('.') || segment.endsWith(' ')
      || reservedSegment.test(segment) || segment.toLocaleLowerCase('en-US') === journalName)) {
    throw invalid('WORKSPACE_PATH_INVALID', 'Workspace change path contains an invalid or reserved segment.');
  }
  return segments.join('/');
}

function applyOperations(before, operations) {
  if (!Array.isArray(operations) || operations.length > maximumOperations) throw invalid('WORKSPACE_PATCH_INVALID', 'Workspace diff operation count is invalid.');
  const source = before.length === 0 ? [] : before.split(/\r\n|\n|\r/);
  const output = [];
  let cursor = 0;
  const replacement = operations.filter((operation) => operation?.op === 'replace');
  if (replacement.length) {
    if (operations.length !== 1 || replacement[0].count !== 0 || !Array.isArray(replacement[0].lines) || replacement[0].lines.length === 0) {
      throw invalid('WORKSPACE_PATCH_INVALID', 'Whole-file replacement must be the only operation and include lines.');
    }
    return replacement[0].lines.join('\r\n');
  }
  for (const operation of operations) {
    if (!operation || typeof operation !== 'object' || !Array.isArray(operation.lines)
        || operation.lines.some((line) => typeof line !== 'string' || /[\r\n\0]/.test(line))) {
      throw invalid('WORKSPACE_PATCH_INVALID', 'Workspace diff operation lines are invalid.');
    }
    if (operation.op === 'retain') {
      if (!Number.isSafeInteger(operation.count) || operation.count < 1 || operation.lines.length !== 0 || cursor + operation.count > source.length) {
        throw invalid('WORKSPACE_PATCH_INVALID', 'Workspace retain operation is invalid.');
      }
      for (let index = 0; index < operation.count; index += 1) output.push(source[cursor++]);
    } else if (operation.op === 'delete') {
      if (operation.count !== 0 || operation.lines.length === 0) throw invalid('WORKSPACE_PATCH_INVALID', 'Workspace delete operation is invalid.');
      for (const line of operation.lines) {
        if (source[cursor] !== line) throw invalid('WORKSPACE_PATCH_INVALID', 'Workspace diff delete lines do not match the current file.');
        cursor += 1;
      }
    } else if (operation.op === 'insert') {
      if (operation.count !== 0 || operation.lines.length === 0) throw invalid('WORKSPACE_PATCH_INVALID', 'Workspace insert operation is invalid.');
      output.push(...operation.lines);
    } else throw invalid('WORKSPACE_PATCH_INVALID', 'Workspace diff operation is unsupported.');
  }
  if (cursor !== source.length) throw invalid('WORKSPACE_PATCH_INVALID', 'Workspace diff must consume the complete base file.');
  return output.join('\r\n');
}

function decodeText(bytes) {
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes).replace(/^\uFEFF/, ''); }
  catch { throw invalid('WORKSPACE_TEXT_INVALID', 'Workspace changes only support valid UTF-8 text files.'); }
}

function encodeText(text) {
  if (text.includes('\0') || Buffer.byteLength(text, 'utf8') > maximumFileBytes) throw new RangeError('Workspace content is binary or exceeds the 1 MiB safety limit.');
  return Buffer.from(text, 'utf8');
}

export function createWorkspaceChangeAdapter({ fileSystem, paths, extractPdfText, extractEpubText } = {}) {
  if (typeof fileSystem?.inspectPath !== 'function' || typeof fileSystem?.readBytes !== 'function'
      || typeof fileSystem?.hashFile !== 'function'
      || typeof fileSystem?.writeBytesAtomically !== 'function' || typeof fileSystem?.deleteFile !== 'function'
      || typeof fileSystem?.ensureDirectory !== 'function' || typeof fileSystem?.listEntries !== 'function'
      || typeof fileSystem?.writeJsonAtomically !== 'function' || typeof fileSystem?.readJson !== 'function'
      || typeof paths?.pathApi?.join !== 'function' || typeof paths?.pathApi?.resolve !== 'function'
      || typeof paths?.pathApi?.relative !== 'function' || typeof paths?.pathApi?.isAbsolute !== 'function'
      || typeof paths?.pathApi?.extname !== 'function' || typeof paths?.pathApi?.dirname !== 'function'
      || typeof paths?.pathApi?.sep !== 'string'
      || typeof paths?.resolveWorkspaceFilePath !== 'function'
      || typeof paths?.isWithinDirectory !== 'function'
      || (extractPdfText !== undefined && typeof extractPdfText !== 'function')
      || (extractEpubText !== undefined && typeof extractEpubText !== 'function')) throw new TypeError('Workspace change adapter requires filesystem and path ports.');
  const pathApi = paths.pathApi;

  async function inspectSafeTarget(workspaceRoot, relativePath) {
    const normalized = normalizeRelativePath(relativePath);
    const targetPath = paths.resolveWorkspaceFilePath(workspaceRoot, normalized.split('/').join(pathApi.sep));
    if (!paths.isWithinDirectory(workspaceRoot, targetPath)) throw invalid('UNSAFE_WORKSPACE_PATH', 'Workspace target is outside the assigned workspace.');
    let parentPath = workspaceRoot;
    for (const segment of normalized.split('/').slice(0, -1)) {
      parentPath = pathApi.join(parentPath, segment);
      const parent = await fileSystem.inspectPath(parentPath);
      if (parent && (!parent.isDirectory || parent.isSymbolicLink)) throw invalid('UNSAFE_WORKSPACE_PATH', 'Workspace path traverses a symbolic link or non-directory.');
    }
    const info = await fileSystem.inspectPath(targetPath);
    if (info && (!info.isFile || info.isSymbolicLink)) throw invalid('UNSAFE_WORKSPACE_PATH', 'Workspace target must be a regular file.');
    return { normalized, targetPath, info };
  }

  async function inspectWorkspacePaths(workspaceRoot, relativePaths) {
    if (typeof workspaceRoot !== 'string' || !pathApi.isAbsolute(workspaceRoot) || !Array.isArray(relativePaths)) {
      throw new TypeError('Workspace path inspection requires an absolute root and relative paths.');
    }
    const rootInfo = await fileSystem.inspectPath(workspaceRoot);
    if (!rootInfo?.isDirectory || rootInfo.isSymbolicLink) throw invalid('UNSAFE_WORKSPACE_PATH', 'Assigned workspace must be a real directory.');
    const results = [];
    for (const relativePath of relativePaths) {
      const { normalized, info } = await inspectSafeTarget(workspaceRoot, relativePath);
      results.push({ path: normalized, exists: Boolean(info) });
    }
    return results;
  }

  async function assertNoPendingRecovery(workspaceRoot) {
    const journalPath = pathApi.join(workspaceRoot, journalName);
    if (await fileSystem.inspectPath(journalPath)) {
      throw invalid('WORKSPACE_RECOVERY_REQUIRED', 'Explicit workspace recovery is required before continuing.');
    }
  }

  async function prepareChanges(workspaceRoot, changes) {
    if (typeof workspaceRoot !== 'string' || !pathApi.isAbsolute(workspaceRoot)) throw new TypeError('Workspace root must be an absolute path.');
    const rootInfo = await fileSystem.inspectPath(workspaceRoot);
    if (!rootInfo?.isDirectory || rootInfo.isSymbolicLink) throw invalid('UNSAFE_WORKSPACE_PATH', 'Assigned workspace must be a real directory.');
    await assertNoPendingRecovery(workspaceRoot);
    if (!Array.isArray(changes) || changes.length > maximumFiles) throw new RangeError('A role may change at most 100 workspace files.');
    const seen = new Set();
    const plan = [];
    for (const change of changes) {
      if (!change || typeof change !== 'object' || Array.isArray(change)) throw invalid('WORKSPACE_CHANGE_INVALID', 'Workspace change must be an object.');
      const { normalized, targetPath, info } = await inspectSafeTarget(workspaceRoot, change.path);
      const portableKey = normalized.toLocaleLowerCase('en-US');
      if (seen.has(portableKey)) throw invalid('WORKSPACE_CHANGE_DUPLICATE', 'Workspace change contains a duplicate portable path.');
      seen.add(portableKey);
      if (!['create', 'modify', 'delete'].includes(change.action)) throw invalid('WORKSPACE_CHANGE_INVALID', 'Workspace change action is unsupported.');
      if (typeof change.base_hash !== 'string' || !/^[0-9a-f]{64}$/.test(change.base_hash)) throw invalid('WORKSPACE_HASH_INVALID', 'Workspace base hash must be lowercase SHA-256.');
      if (info && info.size > maximumFileBytes) throw new RangeError('Workspace file exceeds the 1 MiB change safety limit.');
      if (change.action === 'create' && info) throw invalid('WORKSPACE_CREATE_EXISTS', 'Workspace create target already exists.');
      if (change.action !== 'create' && !info) throw invalid('WORKSPACE_FILE_MISSING', 'Workspace change target does not exist.');
      const beforeBytes = info ? Buffer.from(await fileSystem.readBytes(targetPath, maximumFileBytes)) : Buffer.alloc(0);
      const beforeHash = fileHash(beforeBytes);
      if (beforeHash !== change.base_hash) throw invalid('WORKSPACE_BASE_HASH_MISMATCH', `Workspace base hash does not match: ${normalized}`);
      let afterBytes = null;
      if (change.action !== 'delete') afterBytes = encodeText(applyOperations(info ? decodeText(beforeBytes) : '', change.operations));
      else if (!Array.isArray(change.operations) || change.operations.length !== 0) throw invalid('WORKSPACE_CHANGE_INVALID', 'Delete changes must not include text operations.');
      plan.push({ relativePath: normalized, targetPath, beforeExists: Boolean(info), beforeBytes, beforeHash,
        afterExists: change.action !== 'delete', afterBytes, afterHash: afterBytes ? fileHash(afterBytes) : '' });
    }
    return plan;
  }

  async function commitChanges(workspaceRoot, plan, { retainJournal = false } = {}) {
    if (!Array.isArray(plan) || plan.length > maximumFiles) throw new TypeError('Workspace change plan is invalid.');
    for (const item of plan) {
      const current = await inspectSafeTarget(workspaceRoot, item.relativePath);
      const bytes = current.info ? Buffer.from(await fileSystem.readBytes(current.targetPath, maximumFileBytes)) : Buffer.alloc(0);
      if (current.targetPath !== item.targetPath || Boolean(current.info) !== item.beforeExists || fileHash(bytes) !== item.beforeHash) {
        throw invalid('WORKSPACE_CHANGED_AFTER_VALIDATION', 'Workspace files changed after validation; no changes were applied.');
      }
    }
    const journalPath = pathApi.join(workspaceRoot, journalName);
    const journalInfo = await fileSystem.inspectPath(journalPath);
    if (journalInfo) throw invalid('WORKSPACE_RECOVERY_REQUIRED', 'An unfinished workspace journal must be recovered before applying changes.');
    const journal = {
      schema_version: 1,
      status: 'active',
      workspace_root: pathApi.resolve(workspaceRoot),
      entries: plan.map((item) => ({ path: item.relativePath, before_exists: item.beforeExists,
        before_base64: item.beforeBytes.toString('base64'), before_hash: item.beforeExists ? item.beforeHash : '',
        after_exists: item.afterExists, after_hash: item.afterHash })),
    };
    if (Buffer.byteLength(JSON.stringify(journal), 'utf8') > maximumJournalBytes) throw new RangeError('Workspace recovery journal exceeds the 8 MiB safety limit.');
    await fileSystem.writeJsonAtomically(journalPath, journal);
    try {
      for (const item of plan) {
        await fileSystem.ensureDirectory(pathApi.dirname(item.targetPath));
        if (item.afterExists) await fileSystem.writeBytesAtomically(item.targetPath, item.afterBytes);
        else if (item.beforeExists) await fileSystem.deleteFile(item.targetPath);
      }
      if (!retainJournal) await fileSystem.deleteFile(journalPath);
    } catch (error) {
      try { await recoverChanges(workspaceRoot); }
      catch (restoreError) { throw new AggregateError([error, restoreError], 'Workspace batch failed and durable recovery remains pending.'); }
      throw error;
    }
    return { files_changed: plan.filter((item) => item.beforeExists !== item.afterExists || item.beforeHash !== item.afterHash).map((item) => item.relativePath), journal_retained: retainJournal };
  }

  async function finalizeChanges(workspaceRoot) {
    const journalPath = pathApi.join(workspaceRoot, journalName);
    const info = await fileSystem.inspectPath(journalPath);
    if (!info) return { finalized: false };
    if (!info.isFile || info.isSymbolicLink || info.size > maximumJournalBytes) throw invalid('WORKSPACE_JOURNAL_INVALID', 'Workspace journal cannot be finalized safely.');
    await fileSystem.deleteFile(journalPath);
    return { finalized: true };
  }

  async function recoverChanges(workspaceRoot) {
    if (typeof workspaceRoot !== 'string' || !pathApi.isAbsolute(workspaceRoot)) throw new TypeError('Workspace root must be an absolute path.');
    const journalPath = pathApi.join(workspaceRoot, journalName);
    const info = await fileSystem.inspectPath(journalPath);
    if (!info) return { recovered: false, files_restored: [] };
    if (!info.isFile || info.isSymbolicLink || info.size > maximumJournalBytes) throw invalid('WORKSPACE_JOURNAL_INVALID', 'Workspace recovery journal is linked, oversized, or not a regular file.');
    const journal = await fileSystem.readJson(journalPath);
    if (!journal || journal.schema_version !== 1 || journal.status !== 'active'
        || typeof journal.workspace_root !== 'string' || pathApi.resolve(journal.workspace_root) !== pathApi.resolve(workspaceRoot)
        || !Array.isArray(journal.entries) || journal.entries.length > maximumFiles) {
      throw invalid('WORKSPACE_JOURNAL_INVALID', 'Workspace recovery journal does not match this workspace.');
    }
    const plan = [];
    const seen = new Set();
    for (const entry of journal.entries) {
      const { normalized, targetPath } = await inspectSafeTarget(workspaceRoot, entry.path);
      const key = normalized.toLocaleLowerCase('en-US');
      if (seen.has(key) || typeof entry.before_exists !== 'boolean' || typeof entry.after_exists !== 'boolean'
          || typeof entry.before_base64 !== 'string' || typeof entry.before_hash !== 'string' || typeof entry.after_hash !== 'string'
          || (entry.before_exists ? !/^[0-9a-f]{64}$/.test(entry.before_hash) : entry.before_hash !== '')
          || (entry.after_exists ? !/^[0-9a-f]{64}$/.test(entry.after_hash) : entry.after_hash !== '')) {
        throw invalid('WORKSPACE_JOURNAL_INVALID', 'Workspace recovery journal entry is invalid.');
      }
      seen.add(key);
      const beforeBytes = Buffer.from(entry.before_base64, 'base64');
      if (beforeBytes.toString('base64') !== entry.before_base64 || beforeBytes.byteLength > maximumFileBytes
          || (entry.before_exists && fileHash(beforeBytes) !== entry.before_hash)
          || (!entry.before_exists && beforeBytes.byteLength !== 0)) {
        throw invalid('WORKSPACE_JOURNAL_INVALID', 'Workspace recovery journal hashes are inconsistent.');
      }
      const current = await fileSystem.inspectPath(targetPath);
      if (current && (!current.isFile || current.isSymbolicLink)) throw invalid('UNSAFE_WORKSPACE_PATH', 'Recovery target is not a regular file.');
      const currentBytes = current ? Buffer.from(await fileSystem.readBytes(targetPath, maximumFileBytes)) : Buffer.alloc(0);
      const beforeMatches = Boolean(current) === entry.before_exists && (!current || fileHash(currentBytes) === entry.before_hash);
      const afterMatches = Boolean(current) === entry.after_exists && (!current || fileHash(currentBytes) === entry.after_hash);
      if (!beforeMatches && !afterMatches) throw invalid('WORKSPACE_ROLLBACK_CONFLICT', `Workspace file changed outside the active run: ${normalized}`);
      plan.push({ normalized, targetPath, beforeBytes, beforeExists: entry.before_exists, alreadyRestored: beforeMatches });
    }
    const restored = [];
    for (const item of plan.reverse()) {
      if (item.alreadyRestored) continue;
      if (item.beforeExists) await fileSystem.writeBytesAtomically(item.targetPath, item.beforeBytes);
      else await fileSystem.deleteFile(item.targetPath);
      restored.push(item.normalized);
    }
    await fileSystem.deleteFile(journalPath);
    return { recovered: true, files_restored: restored };
  }

  async function readWorkspaceReferenceFiles(workspaceRoot, {
    maxFileBytes = 262_144,
    maxTotalBytes = 2_097_152,
    maxFiles = 256,
    ignoredDirectories = ['.git', '.svn'],
    snapshotFiles = [],
    filterReadablePaths,
  } = {}) {
    if (typeof workspaceRoot !== 'string' || !pathApi.isAbsolute(workspaceRoot)) {
      throw new TypeError('Workspace reference root must be an absolute path.');
    }
    if (!Number.isSafeInteger(maxFileBytes) || maxFileBytes < 1024 || maxFileBytes > 4_194_304
        || !Number.isSafeInteger(maxTotalBytes) || maxTotalBytes < maxFileBytes || maxTotalBytes > 16_777_216
        || !Number.isSafeInteger(maxFiles) || maxFiles < 1 || maxFiles > 2048
        || !Array.isArray(ignoredDirectories) || ignoredDirectories.some((entry) => typeof entry !== 'string')
        || !Array.isArray(snapshotFiles)) throw new RangeError('Workspace reference source limits are invalid.');
    const root = pathApi.resolve(workspaceRoot);
    const rootInfo = await fileSystem.inspectPath(root);
    if (!rootInfo?.isDirectory || rootInfo.isSymbolicLink) throw invalid('UNSAFE_WORKSPACE_PATH', 'Assigned workspace must be a real directory.');
    await assertNoPendingRecovery(root);
    const directories = [root];
    const listedFiles = [];
    let visitedEntries = 0;
    while (directories.length) {
      const current = directories.pop();
      for (const entry of await fileSystem.listEntries(current)) {
        visitedEntries += 1;
        if (visitedEntries > 100_000) throw new RangeError('Workspace reference traversal exceeds 100,000 entries.');
        if (entry.isSymbolicLink) continue;
        const absolutePath = pathApi.join(current, entry.name);
        if (entry.isDirectory) {
          if (!ignoredDirectories.includes(entry.name)) directories.push(absolutePath);
        } else if (entry.isFile) {
          const relativePath = pathApi.relative(root, absolutePath).split(pathApi.sep).join('/');
          try { normalizeRelativePath(relativePath); } catch { continue; }
          listedFiles.push({ absolutePath, relativePath, byteLength: entry.size,
            extension: pathApi.extname(entry.name).toLowerCase() });
        }
      }
    }
    listedFiles.sort((left, right) => left.relativePath < right.relativePath ? -1 : left.relativePath > right.relativePath ? 1 : 0);
    if (filterReadablePaths !== undefined) {
      if (typeof filterReadablePaths !== 'function') throw new TypeError('Workspace permission filter must be a function.');
      const allowed = new Set(await filterReadablePaths(listedFiles.map((file) => file.relativePath)));
      for (let index = listedFiles.length - 1; index >= 0; index -= 1) {
        if (!allowed.has(listedFiles[index].relativePath)) listedFiles.splice(index, 1);
      }
    }
    const textExtensions = new Set(['.md', '.markdown', '.txt', '.rst', '.csv', '.json', '.jsonl',
      '.xml', '.html', '.htm', '.yml', '.yaml', '.toml']);
    const unsupportedExtensions = new Set();
    const snapshotByPath = new Map(snapshotFiles.filter((entry) => typeof entry?.path === 'string')
      .map((entry) => [entry.path.toLowerCase(), entry]));
    const documents = [];
    const extractionFailures = new Set();
    let totalSourceBytes = 0;
    let totalContentBytes = 0;
    for (const listed of listedFiles) {
      if ((listed.extension === '.epub' && typeof extractEpubText !== 'function')
          || (listed.extension === '.pdf' && typeof extractPdfText !== 'function')) {
        unsupportedExtensions.add(listed.extension);
        continue;
      }
      const isPdf = listed.extension === '.pdf';
      const isEpub = listed.extension === '.epub';
      if (!isPdf && !isEpub && !textExtensions.has(listed.extension)) continue;
      if (documents.length >= maxFiles || listed.byteLength < 1 || listed.byteLength > maxFileBytes
          || totalSourceBytes + listed.byteLength > maxTotalBytes) continue;
      const normalized = normalizeRelativePath(listed.relativePath);
      const targetPath = paths.resolveWorkspaceFilePath(root, normalized.split('/').join(pathApi.sep));
      if (!paths.isWithinDirectory(root, targetPath)) continue;
      let parentPath = root;
      let pathIsSafe = true;
      for (const segment of normalized.split('/').slice(0, -1)) {
        parentPath = pathApi.join(parentPath, segment);
        const parent = await fileSystem.inspectPath(parentPath);
        if (!parent?.isDirectory || parent.isSymbolicLink) { pathIsSafe = false; break; }
      }
      if (!pathIsSafe) continue;
      const before = await fileSystem.inspectPath(targetPath);
      if (!before?.isFile || before.isSymbolicLink || before.size !== listed.byteLength) continue;
      let bytes;
      try { bytes = Buffer.from(await fileSystem.readBytes(targetPath, maxFileBytes)); }
      catch (error) { if (error?.code === 'ENOENT' || error?.code === 'UNSAFE_FILE') continue; throw error; }
      if (bytes.byteLength !== listed.byteLength || bytes.byteLength > maxFileBytes) continue;
      const sourceHash = fileHash(bytes);
      let content;
      let contentHash;
      let sourcePages;
      let sourceMembers;
      if (isPdf) {
        try {
          const extracted = await extractPdfText(bytes, { maximumExpandedBytes: maxTotalBytes - totalContentBytes });
          if (!extracted || typeof extracted.content !== 'string' || !extracted.content.trim()
              || !/^[a-fA-F0-9]{64}$/u.test(extracted.content_sha256 ?? '')
              || fileHash(Buffer.from(extracted.content, 'utf8')) !== extracted.content_sha256.toLowerCase()
              || !Array.isArray(extracted.source_pages) || extracted.source_pages.length < 1
              || extracted.source_pages.length > 512
              || extracted.source_pages.some((page, index) => !Number.isSafeInteger(page) || page < 1 || page > 512
                || (index > 0 && page <= extracted.source_pages[index - 1]))) {
            throw new TypeError('PDF text extractor returned invalid page text.');
          }
          content = extracted.content;
          contentHash = extracted.content_sha256.toLowerCase();
          sourcePages = [...extracted.source_pages];
        } catch {
          extractionFailures.add('.pdf');
          continue;
        }
      } else if (isEpub) {
        try {
          const extracted = await extractEpubText(bytes, { maximumExpandedBytes: maxTotalBytes - totalContentBytes });
          if (!extracted || typeof extracted.content !== 'string' || !extracted.content.trim()
              || !/^[a-fA-F0-9]{64}$/u.test(extracted.content_sha256 ?? '')
              || fileHash(Buffer.from(extracted.content, 'utf8')) !== extracted.content_sha256.toLowerCase()
              || !Array.isArray(extracted.source_members) || extracted.source_members.length < 1
              || extracted.source_members.length > 512
              || extracted.source_members.some((member) => typeof member !== 'string' || !member || member.length > 512
                || member.startsWith('/') || member.includes('\\') || member.includes('\0')
                || member.split('/').some((segment) => !segment || segment === '.' || segment === '..'))
              || new Set(extracted.source_members.map((member) => member.toLowerCase())).size !== extracted.source_members.length) {
            throw new TypeError('EPUB text extractor returned invalid section text.');
          }
          content = extracted.content;
          contentHash = extracted.content_sha256.toLowerCase();
          sourceMembers = [...extracted.source_members];
        } catch {
          extractionFailures.add('.epub');
          continue;
        }
      } else {
        try { content = decodeText(bytes); } catch { continue; }
      }
      if (!content.trim() || content.includes('\0')) continue;
      const contentBytes = new TextEncoder().encode(content).byteLength;
      if (totalContentBytes + contentBytes > maxTotalBytes) continue;
      const after = await fileSystem.inspectPath(targetPath);
      if (!after?.isFile || after.isSymbolicLink || after.size !== bytes.byteLength) continue;
      const snapshot = snapshotByPath.get(normalized.toLowerCase());
      if (snapshot && snapshot.sha256 !== sourceHash) continue;
      documents.push({ path: normalized, sha256: sourceHash, ...(contentHash ? { content_sha256: contentHash } : {}),
        ...(sourcePages ? { source_pages: sourcePages } : {}), ...(sourceMembers ? { source_members: sourceMembers } : {}),
        content_available: true, content,
        already_in_workspace_snapshot: !isPdf && !isEpub && snapshot?.content_available === true });
      totalSourceBytes += bytes.byteLength;
      totalContentBytes += contentBytes;
    }
    return { files: documents, unsupported_extensions: [...unsupportedExtensions].sort(),
      extraction_failures: [...extractionFailures].sort() };
  }

  async function readExplicitWorkspaceAttachments(workspaceRoot, {
    paths: selectedPaths, expectedSourceHashes, maxFileBytes = 262_144, maxTotalBytes = 2_097_152,
    maxContextBytes = 16_384,
  } = {}) {
    if (typeof workspaceRoot !== 'string' || !pathApi.isAbsolute(workspaceRoot)
        || !Array.isArray(selectedPaths) || selectedPaths.length > 16
        || !Number.isSafeInteger(maxFileBytes) || maxFileBytes < 1 || maxFileBytes > 4_194_304
        || !Number.isSafeInteger(maxTotalBytes) || maxTotalBytes < maxFileBytes || maxTotalBytes > 16_777_216
        || !Number.isSafeInteger(maxContextBytes) || maxContextBytes < 1 || maxContextBytes > 262_144) {
      throw new RangeError('Explicit workspace attachment limits or paths are invalid.');
    }
    const root = pathApi.resolve(workspaceRoot);
    const rootInfo = await fileSystem.inspectPath(root);
    if (!rootInfo?.isDirectory || rootInfo.isSymbolicLink) throw invalid('UNSAFE_WORKSPACE_PATH', 'Assigned workspace must be a real directory.');
    await assertNoPendingRecovery(root);

    const hashEntries = expectedSourceHashes;
    if (hashEntries !== undefined && (!hashEntries || typeof hashEntries !== 'object' || Array.isArray(hashEntries))) {
      throw new TypeError('Explicit workspace attachment hashes must be a path-to-SHA-256 object.');
    }
    const expected = new Map();
    for (const [rawPath, hash] of Object.entries(hashEntries ?? {})) {
      let normalized;
      try { normalized = normalizeRelativePath(rawPath.replaceAll('\\', '/')); }
      catch { throw new TypeError('Explicit workspace attachment hashes contain an invalid relative path.'); }
      const key = normalized.toLowerCase();
      if (expected.has(key) || typeof hash !== 'string' || !/^[a-fA-F0-9]{64}$/u.test(hash)) {
        throw new TypeError('Explicit workspace attachment hashes contain a duplicate path or invalid SHA-256.');
      }
      expected.set(key, { path: normalized, hash: hash.toLowerCase() });
    }
    if (selectedPaths.length === 0) {
      if (expected.size) throw new TypeError('Expected source hashes were supplied without selected documents.');
      return [];
    }
    const extensions = new Set(['.md', '.markdown', '.txt', '.rst', '.csv', '.json', '.jsonl',
      '.xml', '.html', '.htm', '.yml', '.yaml', '.toml', '.epub', '.pdf']);
    const selected = new Set();
    const results = [];
    let aggregateBytes = 0;
    let contextBytes = 0;
    for (const rawPath of selectedPaths) {
      if (typeof rawPath !== 'string') throw new TypeError('Explicit workspace attachment paths must be strings.');
      let normalized;
      try { normalized = normalizeRelativePath(rawPath.replaceAll('\\', '/')); }
      catch { throw invalid('UNSAFE_WORKSPACE_PATH', 'Selected document paths must be relative workspace paths without traversal.'); }
      const key = normalized.toLowerCase();
      if (selected.has(key)) throw new TypeError('Selected document paths contain a duplicate path.');
      selected.add(key);
      const selection = expected.get(key);
      if (!selection || selection.path.toLowerCase() !== normalized.toLowerCase()) {
        throw new TypeError('Selected document has no matching source hash from selection.');
      }
      if (normalized.length > 1024 || !extensions.has(pathApi.extname(normalized).toLowerCase())) {
        throw new TypeError('Selected document has an unsupported text extension.');
      }
      const { targetPath } = await inspectSafeTarget(root, normalized);
      const before = await fileSystem.inspectPath(targetPath);
      if (!before?.isFile || before.isSymbolicLink || before.size < 1 || before.size > maxFileBytes
          || aggregateBytes + before.size > maxTotalBytes) {
        throw new RangeError('Selected document is missing, unsafe, or exceeds the configured source limit.');
      }
      const bytes = Buffer.from(await fileSystem.readBytes(targetPath, maxFileBytes));
      if (bytes.byteLength !== before.size || bytes.byteLength > maxFileBytes) {
        throw invalid('WORKSPACE_REFERENCE_CHANGED', 'Selected document changed while it was being read.');
      }
      const sourceHash = fileHash(bytes);
      if (sourceHash !== selection.hash) throw invalid('WORKSPACE_REFERENCE_CHANGED', 'Selected document changed since selection.');

      const extension = pathApi.extname(normalized).toLowerCase();
      let content;
      let sourcePages = [];
      let sourceMembers = [];
      if (extension === '.pdf') {
        if (typeof extractPdfText !== 'function') throw new TypeError('Selected PDF documents require the PDF text extractor.');
        const extracted = await extractPdfText(bytes, { maximumExpandedBytes: maxTotalBytes - aggregateBytes });
        if (!extracted || typeof extracted.content !== 'string' || !extracted.content.trim()
            || !/^[a-fA-F0-9]{64}$/u.test(extracted.content_sha256 ?? '')
            || fileHash(Buffer.from(extracted.content, 'utf8')) !== extracted.content_sha256.toLowerCase()
            || !Array.isArray(extracted.source_pages) || extracted.source_pages.length < 1 || extracted.source_pages.length > 512
            || extracted.source_pages.some((page, index) => !Number.isSafeInteger(page) || page < 1 || page > 512
              || (index > 0 && page <= extracted.source_pages[index - 1]))) {
          throw new TypeError('Selected PDF text or page provenance is invalid.');
        }
        content = extracted.content;
        sourcePages = [...extracted.source_pages];
      } else if (extension === '.epub') {
        if (typeof extractEpubText !== 'function') throw new TypeError('Selected EPUB documents require the EPUB text extractor.');
        const extracted = await extractEpubText(bytes, { maximumExpandedBytes: maxTotalBytes - aggregateBytes });
        if (!extracted || typeof extracted.content !== 'string' || !extracted.content.trim()
            || !/^[a-fA-F0-9]{64}$/u.test(extracted.content_sha256 ?? '')
            || fileHash(Buffer.from(extracted.content, 'utf8')) !== extracted.content_sha256.toLowerCase()
            || !Array.isArray(extracted.source_members) || extracted.source_members.length < 1 || extracted.source_members.length > 512
            || extracted.source_members.some((member) => typeof member !== 'string' || !member || member.length > 512
              || member.startsWith('/') || member.includes('\\') || member.includes('\0')
              || member.split('/').some((segment) => !segment || segment === '.' || segment === '..'))
            || new Set(extracted.source_members.map((member) => member.toLowerCase())).size !== extracted.source_members.length) {
          throw new TypeError('Selected EPUB text or section provenance is invalid.');
        }
        content = extracted.content;
        sourceMembers = [...extracted.source_members];
      } else content = decodeText(bytes);
      if (!content.trim() || content.includes('\0')) throw new TypeError('Selected document is empty or contains binary data.');
      const contentHash = fileHash(Buffer.from(content, 'utf8'));
      const after = await fileSystem.inspectPath(targetPath);
      if (!after?.isFile || after.isSymbolicLink || after.size !== bytes.byteLength) {
        throw invalid('WORKSPACE_REFERENCE_CHANGED', 'Selected document changed while it was being read.');
      }
      const lineCount = content.split(/\r\n|\n|\r/u).length;
      const result = { path: normalized, line_start: 1, line_end: lineCount, source_sha256: sourceHash,
        content_sha256: contentHash, source_members: sourceMembers, source_pages: sourcePages, content,
        already_in_workspace_snapshot: false, matched_terms: [], retrieval_mode: 'explicit_attachment',
        is_explicit_attachment: true };
      const itemBytes = Buffer.byteLength(JSON.stringify(result), 'utf8');
      if (contextBytes + itemBytes > maxContextBytes) throw new RangeError('Selected documents exceed the configured context budget.');
      contextBytes += itemBytes;
      aggregateBytes += bytes.byteLength + Buffer.byteLength(content, 'utf8');
      if (aggregateBytes > maxTotalBytes) throw new RangeError('Selected documents exceed the total reference source limit.');
      results.push(result);
    }
    if (selected.size !== expected.size) throw new TypeError('Expected source hashes do not exactly match selected documents.');
    return results;
  }

  async function readWorkspaceFiles(workspaceRoot, {
    maxFileBytes = 8192,
    maxTotalBytes = 16_384,
    maximumEntries = 100_000,
    ignoredDirectories = ['.git', '.svn'],
    filterReadablePaths,
  } = {}) {
    if (!Number.isSafeInteger(maxFileBytes) || maxFileBytes < 1
        || !Number.isSafeInteger(maxTotalBytes) || maxTotalBytes < 1
        || !Number.isSafeInteger(maximumEntries) || maximumEntries < 1 || maximumEntries > 100_000
        || !Array.isArray(ignoredDirectories) || ignoredDirectories.some((entry) => typeof entry !== 'string')) {
      throw new TypeError('Workspace snapshot limits are invalid.');
    }
    const rootInfo = await fileSystem.inspectPath(workspaceRoot);
    if (!rootInfo?.isDirectory || rootInfo.isSymbolicLink) throw invalid('UNSAFE_WORKSPACE_PATH', 'Assigned workspace must be a real directory.');
    await assertNoPendingRecovery(workspaceRoot);
    const directories = [workspaceRoot];
    const files = [];
    let visitedEntries = 0;
    while (directories.length) {
      const current = directories.pop();
      for (const entry of await fileSystem.listEntries(current)) {
        visitedEntries += 1;
        if (visitedEntries > maximumEntries) throw new RangeError(`Workspace snapshot exceeds ${maximumEntries} entries.`);
        if (entry.isSymbolicLink) continue;
        const absolutePath = pathApi.join(current, entry.name);
        if (entry.isDirectory) {
          if (!ignoredDirectories.includes(entry.name)) directories.push(absolutePath);
          continue;
        }
        if (entry.isFile) files.push({ absolutePath, byteLength: entry.size });
      }
    }
    files.sort((left, right) => left.absolutePath.localeCompare(right.absolutePath, 'en'));
    let allowed;
    if (filterReadablePaths !== undefined) {
      if (typeof filterReadablePaths !== 'function') throw new TypeError('Workspace permission filter must be a function.');
      const relative = files.map((file) => pathApi.relative(workspaceRoot, file.absolutePath).split(pathApi.sep).join('/'));
      allowed = new Set(await filterReadablePaths(relative));
    }
    let totalBytes = 0;
    const snapshot = [];
    for (const file of files) {
      const relativePath = pathApi.relative(workspaceRoot, file.absolutePath).split(pathApi.sep).join('/');
      if (allowed && !allowed.has(relativePath)) continue;
      const available = file.byteLength <= maxFileBytes && totalBytes + file.byteLength <= maxTotalBytes;
      let content = '';
      const hash = await fileSystem.hashFile(file.absolutePath);
      if (available) {
        const bytes = Buffer.from(await fileSystem.readBytes(file.absolutePath, maxFileBytes));
        try {
          content = decodeText(bytes);
          if (content.includes('\0')) content = '';
          else totalBytes += bytes.byteLength;
        } catch { content = ''; }
      }
      snapshot.push({ path: relativePath, sha256: hash, byte_length: file.byteLength,
        content_available: Boolean(content) || file.byteLength === 0, content });
    }
    return snapshot;
  }

  return Object.freeze({ prepareChanges, commitChanges, finalizeChanges, recoverChanges,
    readWorkspaceFiles, readWorkspaceReferenceFiles, readExplicitWorkspaceAttachments, inspectWorkspacePaths });
}
