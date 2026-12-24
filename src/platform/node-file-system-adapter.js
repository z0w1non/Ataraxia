import { createReadStream, createWriteStream } from 'node:fs';
import { lstat, link, mkdir, open, readFile, readdir, rename, rm, rmdir, statfs, unlink, writeFile } from 'node:fs/promises';
import { createHash, randomUUID } from 'node:crypto';
import { Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { createNodePathAdapter } from './node-path-adapter.js';

export function createNodeFileSystemAdapter({
  platform = process.platform,
  pathApi = createNodePathAdapter({ platform }).pathApi,
  inspectDirectory = lstat,
  openFile = open,
  readDirectory = readdir,
  mkdirDirectory = mkdir,
  renameDirectory = rename,
  readFileContents = readFile,
  writeFileContents = writeFile,
  renameFile = rename,
  removeFile = unlink,
  removePath = rm,
  removeEmptyDirectory = rmdir,
  linkFile = link,
  inspectFileSystem = statfs,
  createTemporaryId = randomUUID,
  onJsonInvalid,
} = {}) {
  const path = pathApi;
  for (const operation of ['resolve', 'relative', 'isAbsolute', 'dirname', 'basename', 'join']) {
    if (typeof path?.[operation] !== 'function') throw new TypeError(`Node file system adapter requires a path API with ${operation}().`);
  }
  if (typeof path.sep !== 'string' || path.sep.length === 0) throw new TypeError('Node file system adapter requires a path API separator.');

  async function replaceFileWithRetry(temporaryPath, filePath) {
    for (let attempt = 0; ; attempt += 1) {
      try {
        await renameFile(temporaryPath, filePath);
        return;
      } catch (error) {
        if (platform !== 'win32' || !['EPERM', 'EBUSY'].includes(error?.code) || attempt >= 5) throw error;
        await new Promise((resolve) => setTimeout(resolve, 40 * 2 ** attempt));
      }
    }
  }

  async function writeAndSyncTemporaryFile(filePath, contents, options, markOwned) {
    const handle = await openFile(filePath, 'wx');
    markOwned();
    try {
      await handle.writeFile(contents, options.encoding ? { encoding: options.encoding } : undefined);
      await handle.sync();
    } catch (error) {
      try { await handle.close(); } catch { /* Preserve the write or sync failure. */ }
      throw error;
    }
    await handle.close();
  }

  function resolveDirectProjectChild(rootPath, directoryPath) {
    const root = path.resolve(rootPath);
    const directory = path.resolve(directoryPath);
    const relative = path.relative(root, directory);
    if (!relative || relative === '..' || relative.startsWith(`..${path.sep}`)
        || path.isAbsolute(relative) || relative.includes(path.sep)) {
      throw Object.assign(new Error('Project target must be a direct child of the project root.'), {
        code: 'UNSAFE_PROJECT_PATH',
      });
    }
    return { root, directory };
  }

  async function assertProjectQuiescent(root, directory) {
    const rootInfo = await inspectDirectory(root);
    const projectInfo = await inspectDirectory(directory);
    if (!rootInfo.isDirectory() || rootInfo.isSymbolicLink()
        || !projectInfo.isDirectory() || projectInfo.isSymbolicLink()) {
      throw Object.assign(new Error('Project operation refuses a linked or invalid directory.'), {
        code: 'UNSAFE_DIRECTORY',
      });
    }
    const activeMarkers = new Set(['.ataraxia-run.lock', 'request-transaction.json', 'run-changes.json']);
    let maximumRelativeLength = 0;
    async function inspectTree(currentPath) {
      for (const entry of await readDirectory(currentPath, { withFileTypes: true })) {
        if (activeMarkers.has(entry.name)) {
          throw Object.assign(new Error('Project contains an active or unrecovered session operation.'), { code: 'PROJECT_BUSY' });
        }
        const entryPath = path.join(currentPath, entry.name);
        maximumRelativeLength = Math.max(maximumRelativeLength, path.relative(directory, entryPath).length);
        const info = await inspectDirectory(entryPath);
        if (info.isSymbolicLink()) {
          throw Object.assign(new Error('Project operation refuses reparse points.'), { code: 'UNSAFE_DIRECTORY' });
        }
        if (info.isDirectory()) await inspectTree(entryPath);
        else if (!info.isFile()) {
          throw Object.assign(new Error('Project operation refuses special files.'), { code: 'UNSAFE_FILE' });
        }
      }
    }
    await inspectTree(directory);
    return maximumRelativeLength;
  }

  return Object.freeze({
    async getAvailableDiskBytes(targetPath) {
      const info = await inspectFileSystem(targetPath, { bigint: true });
      return info.bavail * info.bsize;
    },

    async listDirectories(directoryPath) {
      let entries;
      try {
        const directoryInfo = await inspectDirectory(directoryPath);
        if (directoryInfo.isSymbolicLink() || !directoryInfo.isDirectory()) {
          throw Object.assign(new Error('Project root is not a real directory.'), { code: 'UNSAFE_DIRECTORY' });
        }
        entries = await readDirectory(directoryPath, { withFileTypes: true });
      } catch (error) {
        if (error?.code === 'ENOENT') return [];
        throw error;
      }

      return entries.map((entry) => ({
        name: entry.name,
        isDirectory: entry.isDirectory(),
        isSymbolicLink: entry.isSymbolicLink(),
      }));
    },

    async listEntries(directoryPath) {
      const directoryInfo = await inspectDirectory(directoryPath);
      if (directoryInfo.isSymbolicLink() || !directoryInfo.isDirectory()) {
        throw Object.assign(new Error('Workspace directory is not a real directory.'), { code: 'UNSAFE_DIRECTORY' });
      }
      const entries = await readDirectory(directoryPath, { withFileTypes: true });
      const result = [];
      for (const entry of entries) {
        const entryPath = path.join(directoryPath, entry.name);
        let info;
        try { info = await inspectDirectory(entryPath); }
        catch (error) {
          // Atomic replacement can remove a temporary entry after readdir but before lstat.
          if (error?.code === 'ENOENT') continue;
          throw error;
        }
        result.push({ name: entry.name, isDirectory: info.isDirectory(), isFile: info.isFile(),
          isSymbolicLink: info.isSymbolicLink(), size: info.size });
      }
      return result;
    },

    async createDirectory(directoryPath) {
      await mkdirDirectory(directoryPath, { recursive: false });
    },

    async removeDirectory(directoryPath) {
      const info = await inspectDirectory(directoryPath);
      if (!info.isDirectory() || info.isSymbolicLink()) throw new TypeError('Directory must be a real directory.');
      await rmdir(directoryPath);
    },

    async ensureDirectory(directoryPath) {
      await mkdirDirectory(directoryPath, { recursive: true });
    },

    async inspectPath(targetPath) {
      let info;
      try { info = await inspectDirectory(targetPath); }
      catch (error) { if (error?.code === 'ENOENT') return null; throw error; }
      return { isDirectory: info.isDirectory(), isFile: info.isFile(), isSymbolicLink: info.isSymbolicLink(), size: info.size };
    },

    async readBytes(filePath, maximumBytes = 1_048_576) {
      const info = await inspectDirectory(filePath);
      if (!info.isFile() || info.isSymbolicLink()) throw Object.assign(new Error('Workspace reads refuse links and non-file paths.'), { code: 'UNSAFE_FILE' });
      if (info.size > maximumBytes) throw new RangeError('Workspace file exceeds the configured size limit.');
      const contents = await readFileContents(filePath);
      const bytes = Buffer.isBuffer(contents) ? contents : Buffer.from(contents);
      if (bytes.byteLength > maximumBytes) throw new RangeError('Workspace file exceeds the configured size limit.');
      return bytes;
    },

    async hashFile(filePath) {
      const info = await inspectDirectory(filePath);
      if (!info.isFile() || info.isSymbolicLink()) throw Object.assign(new Error('Workspace hashes refuse links and non-file paths.'), { code: 'UNSAFE_FILE' });
      const hash = createHash('sha256');
      for await (const chunk of createReadStream(filePath)) hash.update(chunk);
      return hash.digest('hex');
    },

    async copyFileAtomically(sourcePath, targetPath, { maxBytes } = {}) {
      if (!Number.isSafeInteger(maxBytes) || maxBytes < 0) throw new RangeError('Atomic copy requires a non-negative byte limit.');
      const sourceInfo = await inspectDirectory(sourcePath);
      if (!sourceInfo.isFile() || sourceInfo.isSymbolicLink()) throw Object.assign(new Error('Snapshot copies refuse links and non-file sources.'), { code: 'UNSAFE_FILE' });
      if (sourceInfo.size > maxBytes) throw new RangeError('Snapshot source exceeds the configured size limit.');
      const parentPath = path.dirname(targetPath);
      await mkdirDirectory(parentPath, { recursive: true });
      const parentInfo = await inspectDirectory(parentPath);
      if (!parentInfo.isDirectory() || parentInfo.isSymbolicLink()) throw Object.assign(new Error('Snapshot blob parent is not a real directory.'), { code: 'UNSAFE_DIRECTORY' });
      const existing = await this.inspectPath(targetPath);
      if (existing) throw Object.assign(new Error('Snapshot blob target already exists.'), { code: 'BLOB_EXISTS' });
      const temporaryPath = path.join(parentPath, `.${path.basename(targetPath)}.${createTemporaryId()}.tmp`);
      const hash = createHash('sha256');
      let byteLength = 0;
      let temporaryCreated = false;
      try {
        const limiter = new Transform({
          transform(chunk, _encoding, callback) {
            byteLength += chunk.length;
            if (byteLength > maxBytes) return callback(new RangeError('Snapshot source exceeds the configured size limit.'));
            hash.update(chunk);
            callback(null, chunk);
          },
        });
        temporaryCreated = true;
        await pipeline(createReadStream(sourcePath), limiter, createWriteStream(temporaryPath, { flags: 'wx' }));
        const finalSourceInfo = await inspectDirectory(sourcePath);
        if (!finalSourceInfo.isFile() || finalSourceInfo.isSymbolicLink() || finalSourceInfo.size !== byteLength) {
          throw Object.assign(new Error('Snapshot source changed while being copied.'), { code: 'SOURCE_CHANGED' });
        }
        await linkFile(temporaryPath, targetPath);
        await removeFile(temporaryPath);
        temporaryCreated = false;
        return { sha256: hash.digest('hex'), byteLength };
      } catch (error) {
        if (temporaryCreated) { try { await removeFile(temporaryPath); } catch { /* Preserve the original failure. */ } }
        throw error;
      }
    },

    async writeBytesAtomically(filePath, value, { signal } = {}) {
      signal?.throwIfAborted();
      const bytes = Buffer.from(value);
      const parentPath = path.dirname(filePath);
      await mkdirDirectory(parentPath, { recursive: true });
      const parentInfo = await inspectDirectory(parentPath);
      if (!parentInfo.isDirectory() || parentInfo.isSymbolicLink()) throw Object.assign(new Error('Workspace write parent is not a real directory.'), { code: 'UNSAFE_DIRECTORY' });
      const existing = await this.inspectPath(filePath);
      if (existing && (!existing.isFile || existing.isSymbolicLink)) throw Object.assign(new Error('Workspace write target is not a regular file.'), { code: 'UNSAFE_FILE' });
      const temporaryPath = path.join(parentPath, `.${path.basename(filePath)}.${createTemporaryId()}.tmp`);
      let temporaryCreated = false;
      try {
        await writeAndSyncTemporaryFile(temporaryPath, bytes, {}, () => { temporaryCreated = true; });
        // 置換開始前の取消では既存ファイルを保持する。rename開始後は確定結果を待つ。
        signal?.throwIfAborted();
        await replaceFileWithRetry(temporaryPath, filePath);
      } catch (error) {
        if (temporaryCreated) { try { await removeFile(temporaryPath); } catch { /* Preserve the original failure. */ } }
        throw error;
      }
    },

    async renameDirectory(sourcePath, targetPath) {
      await renameDirectory(sourcePath, targetPath);
    },

    async writeTextExclusive(filePath, contents) {
      await writeFileContents(filePath, contents, { encoding: 'utf8', flag: 'wx' });
    },

    async writeBytesExclusive(filePath, contents) {
      const bytes = Buffer.from(contents);
      const parentPath = path.dirname(filePath);
      const parentInfo = await inspectDirectory(parentPath);
      if (!parentInfo.isDirectory() || parentInfo.isSymbolicLink()) {
        throw Object.assign(new Error('Exclusive write parent is not a real directory.'), { code: 'UNSAFE_DIRECTORY' });
      }
      const existing = await this.inspectPath(filePath);
      if (existing) throw Object.assign(new Error('Exclusive write target already exists.'), { code: 'FILE_EXISTS' });
      await writeFileContents(filePath, bytes, { flag: 'wx' });
    },

    async replaceFileAtomically(temporaryPath, destinationPath) {
      if (path.dirname(path.resolve(temporaryPath)) !== path.dirname(path.resolve(destinationPath))) {
        throw Object.assign(new Error('Atomic replacement requires a temporary file beside its destination.'), { code: 'UNSAFE_REPLACE_PATH' });
      }
      const sourceInfo = await this.inspectPath(temporaryPath);
      const destinationInfo = await this.inspectPath(destinationPath);
      if (!sourceInfo?.isFile || sourceInfo.isSymbolicLink
          || !destinationInfo?.isFile || destinationInfo.isSymbolicLink) {
        throw Object.assign(new Error('Atomic replacement refuses links and non-file paths.'), { code: 'UNSAFE_FILE' });
      }
      await renameFile(temporaryPath, destinationPath);
    },

    async deleteFile(filePath) {
      const info = await this.inspectPath(filePath);
      if (!info || !info.isFile || info.isSymbolicLink) throw Object.assign(new Error('Workspace delete target is not a regular file.'), { code: 'UNSAFE_FILE' });
      await removeFile(filePath);
    },

    async renameProjectDirectory(rootPath, sourcePath, targetPath) {
      const source = resolveDirectProjectChild(rootPath, sourcePath);
      const target = resolveDirectProjectChild(rootPath, targetPath);
      let useShortPathFallback = false;
      let switchToShortPath = false;
      for (let attempt = 0; ; attempt += 1) {
        try {
          const maximumRelativeLength = await assertProjectQuiescent(source.root, source.directory);
          try {
            await inspectDirectory(target.directory);
            throw Object.assign(new Error('Project target already exists.'), { code: 'PROJECT_EXISTS' });
          } catch (error) { if (error?.code !== 'ENOENT') throw error; }
          // 移動元と移動先の両方で子孫を含む長さを確認する。
          const needsNamespace = platform === 'win32' && !useShortPathFallback
            && Math.max(source.directory.length, target.directory.length) + (maximumRelativeLength ? 1 + maximumRelativeLength : 0) >= 248;
          const from = needsNamespace ? path.toNamespacedPath(source.directory) : source.directory;
          const to = needsNamespace ? path.toNamespacedPath(target.directory) : target.directory;
          try { await renameDirectory(from, to); }
          catch (error) {
            if (needsNamespace && !useShortPathFallback && ['EPERM', 'EBUSY'].includes(error?.code)
                && Math.max(source.directory.length, target.directory.length) < 248) switchToShortPath = true;
            const maximum = target.directory.length + (maximumRelativeLength ? 1 + maximumRelativeLength : 0);
            throw Object.assign(new Error(`${error.message} PROJECT_RENAME_PATH_LENGTHS max=${maximum}`, { cause: error }), { code: error.code });
          }
          return;
        } catch (error) {
          if (switchToShortPath) {
            switchToShortPath = false;
            useShortPathFallback = true;
            continue;
          }
          if (platform !== 'win32' || !['EPERM', 'EBUSY'].includes(error?.code) || attempt >= 5) throw error;
          await new Promise((resolve) => setTimeout(resolve, 50 * 2 ** attempt));
          // 通常形式も失敗した場合は、次の試行で名前空間形式を再検証する。
          useShortPathFallback = false;
        }
      }
    },

    async removeProjectDirectory(rootPath, directoryPath) {
      const { root, directory } = resolveDirectProjectChild(rootPath, directoryPath);
      await assertProjectQuiescent(root, directory);
      await removePath(directory, { recursive: true, force: false });
    },

    async removeEmptyProjectDirectory(rootPath, directoryPath) {
      const { root, directory } = resolveDirectProjectChild(rootPath, directoryPath);
      const rootInfo = await inspectDirectory(root);
      const directoryInfo = await inspectDirectory(directory);
      if (!rootInfo.isDirectory() || rootInfo.isSymbolicLink()
          || !directoryInfo.isDirectory() || directoryInfo.isSymbolicLink()) {
        throw Object.assign(new Error('Project cleanup refuses linked or invalid directories.'), { code: 'UNSAFE_DIRECTORY' });
      }
      // rmdir refuses nonempty directories, including files added concurrently.
      await removeEmptyDirectory(directory);
    },

    async removeSessionDirectory(rootPath, directoryPath, { sessionExecutionLockHeld = false } = {}) {
      if (typeof sessionExecutionLockHeld !== 'boolean') throw new TypeError('Session lock state is invalid.');
      const normalizedRoot = path.resolve(rootPath);
      const normalizedDirectory = path.resolve(directoryPath);
      const relative = path.relative(normalizedRoot, normalizedDirectory);
      if (!relative || relative === '..' || relative.startsWith(`..${path.sep}`)
          || path.isAbsolute(relative) || relative.includes(path.sep)
          || !/^session-[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$/u.test(relative)) {
        throw Object.assign(new Error('Session deletion target must be a direct child with a valid session ID.'), {
          code: 'UNSAFE_SESSION_PATH',
        });
      }
      const rootInfo = await inspectDirectory(normalizedRoot);
      const sessionInfo = await inspectDirectory(normalizedDirectory);
      if (!rootInfo.isDirectory() || rootInfo.isSymbolicLink()
          || !sessionInfo.isDirectory() || sessionInfo.isSymbolicLink()) {
        throw Object.assign(new Error('Session deletion refuses a linked or invalid directory.'), { code: 'UNSAFE_DIRECTORY' });
      }
      const activeMarkers = new Set(['.ataraxia-run.lock', 'request-transaction.json', 'run-changes.json']);
      let foundOwnedLock = false;
      async function assertDeletableTree(currentPath) {
        for (const entry of await readDirectory(currentPath, { withFileTypes: true })) {
          if (sessionExecutionLockHeld && currentPath === normalizedDirectory && entry.name === '.ataraxia-run.lock') {
            const lockPath = path.join(currentPath, entry.name);
            const lockInfo = await inspectDirectory(lockPath);
            if (!lockInfo.isDirectory() || lockInfo.isSymbolicLink()
                || (await readDirectory(lockPath, { withFileTypes: true })).length !== 0) {
              throw Object.assign(new Error('Session lock directory is unsafe.'), { code: 'UNSAFE_DIRECTORY' });
            }
            foundOwnedLock = true;
            continue;
          }
          if (activeMarkers.has(entry.name)) {
            throw Object.assign(new Error('Session contains an active or unrecovered operation.'), { code: 'SESSION_BUSY' });
          }
          const entryPath = path.join(currentPath, entry.name);
          const info = await inspectDirectory(entryPath);
          if (info.isSymbolicLink()) {
            throw Object.assign(new Error('Session deletion refuses reparse points.'), { code: 'UNSAFE_DIRECTORY' });
          }
          if (info.isDirectory()) await assertDeletableTree(entryPath);
          else if (!info.isFile()) {
            throw Object.assign(new Error('Session deletion refuses special files.'), { code: 'UNSAFE_FILE' });
          }
        }
      }
      await assertDeletableTree(normalizedDirectory);
      if (sessionExecutionLockHeld) {
        if (!foundOwnedLock) throw Object.assign(new Error('Session execution lock is missing.'), { code: 'SESSION_BUSY' });
        const id = String(createTemporaryId()).replaceAll('-', '').toLowerCase();
        if (!/^[a-f0-9]{32}$/u.test(id)) throw new TypeError('Session deletion identifier is invalid.');
        const retired = path.join(normalizedRoot, `.${relative}.deleting-${id}`);
        try {
          await inspectDirectory(retired);
          throw Object.assign(new Error('Session deletion destination already exists.'), { code: 'SESSION_DELETE_CONFLICT' });
        } catch (error) { if (error?.code !== 'ENOENT') throw error; }
        // Remove the Session from its public path atomically while its execution lock is held.
        for (let attempt = 0; ; attempt += 1) {
          try { await renameDirectory(normalizedDirectory, retired); break; }
          catch (error) {
            if (platform !== 'win32' || !['EPERM', 'EBUSY'].includes(error?.code) || attempt >= 5) throw error;
            await new Promise((resolve) => setTimeout(resolve, 50 * 2 ** attempt));
          }
        }
        try { await removePath(retired, { recursive: true, force: false }); }
        catch (cause) {
          throw Object.assign(new Error(`Session deletion cleanup failed at ${retired}.`, { cause }), {
            code: 'SESSION_DELETE_CLEANUP_FAILED', retiredPath: retired,
          });
        }
        return;
      }
      await removePath(normalizedDirectory, { recursive: true, force: false });
    },

    async removeOwnedDirectory(rootPath, directoryPath, markerName, ownerId) {
      const normalizedRoot = path.resolve(rootPath);
      const normalizedDirectory = path.resolve(directoryPath);
      const relative = path.relative(normalizedRoot, normalizedDirectory);
      if (!relative || relative === '..' || relative.startsWith(`..${path.sep}`)
          || path.isAbsolute(relative) || relative.includes(path.sep)
          || typeof markerName !== 'string' || path.basename(markerName) !== markerName) {
        throw Object.assign(new Error('Owned directory cleanup target is outside its direct-child root.'), {
          code: 'UNSAFE_CLEANUP_PATH',
        });
      }

      const rootInfo = await inspectDirectory(normalizedRoot);
      const directoryInfo = await inspectDirectory(normalizedDirectory);
      if (!rootInfo.isDirectory() || rootInfo.isSymbolicLink()
          || !directoryInfo.isDirectory() || directoryInfo.isSymbolicLink()) {
        throw Object.assign(new Error('Owned directory cleanup refuses a linked or invalid path.'), {
          code: 'UNSAFE_DIRECTORY',
        });
      }
      const markerPath = path.join(normalizedDirectory, markerName);
      const markerContents = await readFileContents(markerPath, 'utf8');
      if (String(markerContents) !== ownerId) {
        throw Object.assign(new Error('Owned directory cleanup owner marker did not match.'), {
          code: 'OWNER_MISMATCH',
        });
      }

      async function assertTreeHasNoReparsePoints(currentPath) {
        for (const entry of await readDirectory(currentPath, { withFileTypes: true })) {
          const entryPath = path.join(currentPath, entry.name);
          const entryInfo = await inspectDirectory(entryPath);
          if (entryInfo.isSymbolicLink()) {
            throw Object.assign(new Error('Owned directory cleanup refuses reparse points.'), {
              code: 'UNSAFE_DIRECTORY',
            });
          }
          if (entryInfo.isDirectory()) await assertTreeHasNoReparsePoints(entryPath);
        }
      }

      await assertTreeHasNoReparsePoints(normalizedDirectory);
      await removePath(normalizedDirectory, { recursive: true, force: false });
    },

    async readJson(filePath) {
      async function readAndParse() {
        const contents = await readFileContents(filePath);
        const bytes = Buffer.isBuffer(contents) ? contents : Buffer.from(String(contents), 'utf8');
        let text;
        try { text = new TextDecoder('utf-8', { fatal: true }).decode(bytes).replace(/^\uFEFF/u, ''); }
        catch (error) { throw Object.assign(new SyntaxError('JSON file is not valid UTF-8.'), { code: 'JSON_UTF8_INVALID', cause: error }); }
        try { return JSON.parse(text); }
        catch (error) { throw Object.assign(new SyntaxError('JSON file is malformed.'), { code: 'JSON_INVALID', cause: error }); }
      }
      try { return await readAndParse(); }
      catch (error) {
        if (!['JSON_INVALID', 'JSON_UTF8_INVALID'].includes(error?.code) || typeof onJsonInvalid !== 'function') throw error;
        const repaired = await onJsonInvalid(filePath, { code: error.code, message: error.message });
        if (repaired?.applied !== true) throw error;
        return readAndParse();
      }
    },

    async readUtf8Text(filePath, maximumBytes = 1_048_576) {
      if (!Number.isSafeInteger(maximumBytes) || maximumBytes < 1) {
        throw new RangeError('Text file size limit must be a positive integer.');
      }
      const info = await inspectDirectory(filePath);
      if (!info.isFile() || info.isSymbolicLink()) {
        throw Object.assign(new Error('Text file reads refuse links and non-file paths.'), { code: 'UNSAFE_FILE' });
      }
      if (info.size > maximumBytes) throw new RangeError('Text file exceeds the configured size limit.');
      const contents = await readFileContents(filePath);
      const bytes = Buffer.isBuffer(contents) ? contents : Buffer.from(contents);
      if (bytes.byteLength > maximumBytes) throw new RangeError('Text file exceeds the configured size limit.');
      let text;
      try { text = new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
      catch { throw Object.assign(new TypeError('Text file is not valid UTF-8.'), { code: 'UTF8_INVALID' }); }
      return text.replace(/^\uFEFF/, '');
    },

    async readFileBytes(filePath, maximumBytes = 1_048_576) {
      if (!Number.isSafeInteger(maximumBytes) || maximumBytes < 1) {
        throw new RangeError('File byte size limit must be a positive integer.');
      }
      const info = await inspectDirectory(filePath);
      if (!info.isFile() || info.isSymbolicLink()) {
        throw Object.assign(new Error('File byte reads refuse links and non-file paths.'), { code: 'UNSAFE_FILE' });
      }
      if (info.size > maximumBytes) throw new RangeError('File exceeds the configured byte size limit.');
      const contents = await readFileContents(filePath);
      const bytes = Buffer.isBuffer(contents) ? contents : Buffer.from(contents);
      if (bytes.byteLength > maximumBytes) throw new RangeError('File exceeds the configured byte size limit.');
      return bytes;
    },

    async writeJsonAtomically(filePath, value) {
      const temporaryPath = path.join(path.dirname(filePath), `.${path.basename(filePath)}.${createTemporaryId()}.tmp`);
      let temporaryCreated = false;
      try {
        await writeAndSyncTemporaryFile(temporaryPath, `${JSON.stringify(value, null, 2)}\n`,
          { encoding: 'utf8' }, () => { temporaryCreated = true; });
        await replaceFileWithRetry(temporaryPath, filePath);
      } catch (error) {
        if (temporaryCreated) {
          try { await removeFile(temporaryPath); } catch { /* Keep the original failure. */ }
        }
        throw error;
      }
    },
  });
}
