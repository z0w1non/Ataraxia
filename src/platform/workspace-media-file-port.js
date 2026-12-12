import { validateWorkspaceMedia } from '../domain/media-attachments.js';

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
      }
      const extension = pathApi.extname(selected).slice(1).toLowerCase();
      const bytes = await fileSystem.readFile(selected);
      if (!Buffer.isBuffer(bytes) || bytes.length > 10_485_760) throw new RangeError('Selected media must not exceed 10 MiB.');
      const mimeByExtension = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp',
        wav: 'audio/wav', mp3: 'audio/mpeg', flac: 'audio/flac' };
      const media = {
        path: pathApi.relative(root, selected).split(pathApi.sep).join('/'), mime_type: mimeByExtension[extension],
        data_base64: bytes.toString('base64'), byte_length: bytes.length,
      };
      return validateWorkspaceMedia(media, kind);
    },
  });
}
