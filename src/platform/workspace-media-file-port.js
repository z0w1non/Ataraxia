import { validateConversationVideoPreview, validateWorkspaceMedia } from '../domain/media-attachments.js';
import { createHash } from 'node:crypto';

const definitions = Object.freeze({
  image: Object.freeze({ name: '画像', extensions: Object.freeze(['png', 'jpg', 'jpeg', 'webp']) }),
  audio: Object.freeze({ name: '音声', extensions: Object.freeze(['wav', 'mp3', 'flac']) }),
});

function within(root, candidate, pathApi) {
  const relative = pathApi.relative(root, candidate);
  return relative !== '' && !pathApi.isAbsolute(relative) && relative !== '..' && !relative.startsWith(`..${pathApi.sep}`);
}

export function createWorkspaceMediaFilePort({ showOpenDialog, fileSystem, paths } = {}) {
  if (typeof showOpenDialog !== 'function' || typeof fileSystem?.realpath !== 'function'
      || typeof fileSystem?.lstat !== 'function' || typeof fileSystem?.readFile !== 'function'
      || typeof paths?.pathApi?.resolve !== 'function' || typeof paths?.pathApi?.join !== 'function'
      || typeof paths?.pathsEqual !== 'function') {
    throw new TypeError('Workspace media file port requires dialog and filesystem operations.');
  }
  const { pathApi } = paths;
  const mimeByExtension = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp',
    wav: 'audio/wav', mp3: 'audio/mpeg', flac: 'audio/flac' };
  async function readWorkspacePath(root, selected, { maxFileBytes = 10_485_760, videoPreview = false } = {}) {
    if (!within(root, selected, pathApi)) throw new RangeError('Selected media must be inside the active workspace.');
    const realRoot = await fileSystem.realpath(root);
    const realSelected = await fileSystem.realpath(selected);
    if (!within(realRoot, realSelected, pathApi)) throw new RangeError('Selected media resolves outside the active workspace.');
    let current = root;
    const relativeSegments = pathApi.relative(root, selected).split(pathApi.sep);
    for (let index = 0; index < relativeSegments.length; index += 1) {
      current = pathApi.join(current, relativeSegments[index]);
      const info = await fileSystem.lstat(current);
      if (!info || info.isSymbolicLink()) throw new TypeError('Linked media paths are not allowed.');
      const isLast = index === relativeSegments.length - 1;
      if (isLast ? !info.isFile() : !info.isDirectory()) throw new TypeError('Selected media path is not a regular file inside the workspace.');
      if (isLast && Number.isFinite(info.size) && info.size > maxFileBytes) throw new RangeError('Selected media exceeds its configured file-size limit.');
    }
    const extension = pathApi.extname(selected).slice(1).toLowerCase();
    const kind = videoPreview && extension === 'mp4' ? 'video' : ['png', 'jpg', 'jpeg', 'webp'].includes(extension) ? 'image' : 'audio';
    const bytes = await fileSystem.readFile(selected);
    if (!Buffer.isBuffer(bytes) || bytes.length < 1 || bytes.length > maxFileBytes) {
      throw new RangeError('Selected media exceeds its configured file-size limit.');
    }
    const record = { path: pathApi.relative(root, selected).split(pathApi.sep).join('/'),
      mime_type: kind === 'video' ? 'video/mp4' : mimeByExtension[extension], data_base64: bytes.toString('base64'), byte_length: bytes.length };
    const media = kind === 'video' ? validateConversationVideoPreview(record) : validateWorkspaceMedia(record, kind);
    return { ...media, kind, sha256: createHash('sha256').update(bytes).digest('hex') };
  }
  return Object.freeze({
    async discoverLegacy({ workspaceRoot, maxFileBytes, maxTotalBytes, mediaExtensions = Object.keys(mimeByExtension).map((extension) => `.${extension}`), ignoredDirectories = ['.git', '.svn'],
      maximumEntries = 100_000, filterReadablePaths } = {}) {
      if (typeof fileSystem.listEntries !== 'function' || typeof workspaceRoot !== 'string' || !pathApi.isAbsolute(workspaceRoot)
          || !Number.isSafeInteger(maxFileBytes) || maxFileBytes < 1 || maxFileBytes > 10_485_760
          || !Number.isSafeInteger(maxTotalBytes) || maxTotalBytes < 1
          || !Number.isSafeInteger(maximumEntries) || maximumEntries < 1 || maximumEntries > 100_000
          || !Array.isArray(mediaExtensions) || mediaExtensions.some((extension) => typeof extension !== 'string'
            || !Object.hasOwn(mimeByExtension, extension.toLowerCase().replace(/^\./u, '')))
          || !Array.isArray(ignoredDirectories) || ignoredDirectories.some((item) => typeof item !== 'string')) {
        throw new TypeError('Legacy workspace media discovery settings are invalid.');
      }
      const root = pathApi.resolve(workspaceRoot);
      const rootInfo = await fileSystem.lstat(root);
      if (!rootInfo.isDirectory() || rootInfo.isSymbolicLink()) throw new TypeError('Workspace root must be a real directory.');
      const ignored = new Set(ignoredDirectories.map((name) => name.toLowerCase()));
      const allowedExtensions = new Set(mediaExtensions.map((extension) => extension.toLowerCase().replace(/^\./u, '')));
      const directories = [root];
      const candidates = [];
      let visited = 0;
      while (directories.length) {
        const directory = directories.pop();
        for (const entry of await fileSystem.listEntries(directory)) {
          if (++visited > maximumEntries) throw new RangeError('Workspace media discovery exceeds its entry limit.');
          if (entry.isSymbolicLink || typeof entry.name !== 'string' || !entry.name || /[\\/]/u.test(entry.name)
              || entry.name === '.' || entry.name === '..') continue;
          const target = pathApi.join(directory, entry.name);
          if (entry.isDirectory) {
            if (!ignored.has(entry.name.toLowerCase())) directories.push(target);
          } else if (entry.isFile && Number.isSafeInteger(entry.size) && entry.size > 0 && entry.size <= maxFileBytes) {
            const extension = pathApi.extname(entry.name).slice(1).toLowerCase();
            if (!allowedExtensions.has(extension)) continue;
            const kind = definitions.image.extensions.includes(extension) ? 'image'
              : definitions.audio.extensions.includes(extension) ? 'audio' : null;
            if (kind) candidates.push({ target, kind, size: entry.size });
          }
        }
      }
      candidates.sort((a, b) => a.target.localeCompare(b.target, 'en'));
      let readable;
      if (filterReadablePaths !== undefined) {
        if (typeof filterReadablePaths !== 'function') throw new TypeError('Media permission filter must be a function.');
        const relative = candidates.map(({ target }) => pathApi.relative(root, target).split(pathApi.sep).join('/'));
        readable = new Set(await filterReadablePaths(relative));
      }
      const result = [];
      const counts = { image: 0, audio: 0 };
      let total = 0;
      for (const candidate of candidates) {
        if (readable && !readable.has(pathApi.relative(root, candidate.target).split(pathApi.sep).join('/'))) continue;
        if (counts[candidate.kind] >= 64 || total + candidate.size > maxTotalBytes) continue;
        const item = await readWorkspacePath(root, candidate.target, { maxFileBytes });
        if (total + item.byte_length > maxTotalBytes) continue;
        result.push(item);
        total += item.byte_length;
        counts[candidate.kind]++;
      }
      return result;
    },
    async pick({ parentWindow, workspaceRoot, kind } = {}) {
      const definition = definitions[kind];
      if (!definition || typeof workspaceRoot !== 'string' || !pathApi.isAbsolute(workspaceRoot)) {
        throw new TypeError('A valid media kind and absolute workspace root are required.');
      }
      const root = pathApi.resolve(workspaceRoot);
      const result = await showOpenDialog(parentWindow, {
        title: `${definition.name}ファイルを選択`, defaultPath: root, properties: ['openFile'],
        filters: [{ name: definition.name, extensions: [...definition.extensions] }],
      });
      if (result?.canceled === true) return null;
      if (!Array.isArray(result?.filePaths) || result.filePaths.length !== 1
          || typeof result.filePaths[0] !== 'string') throw new TypeError('Media picker returned an invalid selection.');
      const selected = pathApi.resolve(result.filePaths[0]);
      const media = await readWorkspacePath(root, selected);
      if (media.kind !== kind) throw new TypeError('Selected media extension does not match the requested kind.');
      return validateWorkspaceMedia(media, kind);
    },
    async readSelected({ workspaceRoot, paths: selectedPaths, maxFileBytes = 262_144, maxTotalBytes = 524_288, videoPreview = false } = {}) {
      if (typeof workspaceRoot !== 'string' || !pathApi.isAbsolute(workspaceRoot)
          || !Array.isArray(selectedPaths) || selectedPaths.length > 16
          || !Number.isSafeInteger(maxFileBytes) || maxFileBytes < 1
          || !Number.isSafeInteger(maxTotalBytes) || maxTotalBytes < 1 || typeof videoPreview !== 'boolean') {
        throw new TypeError('Selected workspace media paths or limits are invalid.');
      }
      const root = pathApi.resolve(workspaceRoot);
      const seen = [];
      const media = [];
      let total = 0;
      for (const relativePath of selectedPaths) {
        if (typeof relativePath !== 'string' || !relativePath.trim() || relativePath.includes('\\')
            || relativePath.startsWith('/') || /^[A-Za-z]:/u.test(relativePath)
            || relativePath.split('/').some((segment) => !segment || segment === '.' || segment === '..')) {
          throw new TypeError('Selected media path is invalid.');
        }
        const selected = pathApi.resolve(root, ...relativePath.split('/'));
        if (seen.some((existing) => paths.pathsEqual(existing, selected))) throw new TypeError('Selected media paths must be unique.');
        seen.push(selected);
        const item = await readWorkspacePath(root, selected, { maxFileBytes, videoPreview });
        total += item.byte_length;
        if (total > maxTotalBytes) throw new RangeError('Selected media exceeds its aggregate size limit.');
        media.push(item);
      }
      return media;
    },
  });
}
