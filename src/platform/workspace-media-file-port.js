import { validateConversationVideoPreview, validateWorkspaceMedia } from '../domain/media-attachments.js';
import { createHash } from 'node:crypto';
import { readPngGenerationInfo } from './png-generation-info.js';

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
    const parameters = extension === 'png' ? readPngGenerationInfo(bytes)?.parameters : null;
    return { ...media, kind, sha256: createHash('sha256').update(bytes).digest('hex'),
      ...(parameters ? { untrusted_png_parameters: parameters.slice(0, 16000) } : {}) };
  }
  return Object.freeze({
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
