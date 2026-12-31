import { createHash } from 'node:crypto';
import { validateWorkspaceMedia } from '../domain/media-attachments.js';
import { readPngGenerationInfo } from './png-generation-info.js';

const documents = new Set(['md', 'markdown', 'txt', 'rst', 'csv', 'json', 'jsonl', 'xml', 'html', 'htm', 'yml', 'yaml', 'toml', 'epub', 'pdf']);
const mediaFormats = Object.freeze({
  png: ['image', 'image/png'], jpg: ['image', 'image/jpeg'], jpeg: ['image', 'image/jpeg'], webp: ['image', 'image/webp'],
  wav: ['audio', 'audio/wav'], mp3: ['audio', 'audio/mpeg'], flac: ['audio', 'audio/flac'],
});

export function createConversationAttachmentFilePort({ paths, fileSystem, showOpenDialog, createId } = {}) {
  if (!paths?.pathApi || typeof paths.pathsEqual !== 'function' || typeof showOpenDialog !== 'function'
      || typeof createId !== 'function' || ['realpath', 'lstat', 'readBytes', 'createDirectory',
        'writeBytesExclusive', 'deleteFile', 'removeDirectory'].some((key) => typeof fileSystem?.[key] !== 'function')) {
    throw new TypeError('会話添付のファイル操作が不足しています。');
  }
  const { pathApi } = paths;
  const inside = (root, file) => {
    const relative = pathApi.relative(root, file);
    return relative && !pathApi.isAbsolute(relative) && relative !== '..' && !relative.startsWith('..' + pathApi.sep);
  };
  return Object.freeze({
    async storeGeneratedImage({ workspaceRoot, imageId, bytes, maxMediaBytes = 10_485_760 } = {}) {
      if (typeof workspaceRoot !== 'string' || !pathApi.isAbsolute(workspaceRoot)
          || typeof imageId !== 'string' || !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/u.test(imageId)
          || !Number.isSafeInteger(maxMediaBytes) || maxMediaBytes < 1 || maxMediaBytes > 10_485_760
          || !Buffer.isBuffer(bytes) || bytes.length < 1 || bytes.length > maxMediaBytes) {
        throw new TypeError('生成画像の添付設定が不正です。');
      }
      const id = createId();
      if (typeof id !== 'string' || !/^[a-f0-9]{32}$/u.test(id)) throw new TypeError('添付識別子が不正です。');
      const root = pathApi.resolve(workspaceRoot);
      const info = await fileSystem.lstat(root);
      if (!info.isDirectory() || info.isSymbolicLink() || !paths.pathsEqual(root, await fileSystem.realpath(root))) {
        throw new TypeError('作業領域はリンクを含まない実ディレクトリである必要があります。');
      }
      const directory = pathApi.join(root, 'attachments-' + id);
      const name = 'generated-' + imageId + '.png';
      const relative = 'attachments-' + id + '/' + name;
      const media = validateWorkspaceMedia({ path: relative, mime_type: 'image/png',
        data_base64: bytes.toString('base64'), byte_length: bytes.length }, 'image');
      await fileSystem.createDirectory(directory);
      try {
        await fileSystem.writeBytesExclusive(pathApi.join(directory, name), bytes);
      } catch (error) {
        await fileSystem.removeDirectory(directory);
        throw error;
      }
      const parameters = readPngGenerationInfo(bytes)?.parameters;
      return { kind: 'image', path: relative, sha256: createHash('sha256').update(bytes).digest('hex'), media,
        ...(parameters ? { pngParameters: parameters.slice(0, 16000) } : {}) };
    },
    async pick({ parentWindow, workspaceRoot, maxMediaBytes = 10_485_760, maxTotalMediaBytes = 20_971_520 } = {}) {
      if (typeof workspaceRoot !== 'string' || !pathApi.isAbsolute(workspaceRoot)
          || !Number.isSafeInteger(maxMediaBytes) || maxMediaBytes < 1 || maxMediaBytes > 10_485_760
          || !Number.isSafeInteger(maxTotalMediaBytes) || maxTotalMediaBytes < 1) throw new TypeError('添付設定が不正です。');
      const root = pathApi.resolve(workspaceRoot);
      const rootInfo = await fileSystem.lstat(root);
      const realRoot = await fileSystem.realpath(root);
      if (!rootInfo.isDirectory() || rootInfo.isSymbolicLink() || !paths.pathsEqual(root, realRoot)) {
        throw new TypeError('作業領域はリンクを含まない実ディレクトリである必要があります。');
      }
      const selection = await showOpenDialog(parentWindow, { title: '会話に添付するファイルを選択', defaultPath: root,
        properties: ['openFile', 'multiSelections'], filters: [{ name: '文書・画像・音声',
          extensions: [...documents, ...Object.keys(mediaFormats)] }] });
      if (selection?.canceled) return [];
      if (!Array.isArray(selection?.filePaths) || selection.filePaths.length > 16
          || selection.filePaths.some((file) => typeof file !== 'string' || !pathApi.isAbsolute(file))) {
        throw new TypeError('添付ファイルの選択結果が不正です。');
      }
      const prepared = [];
      const seen = [];
      let mediaBytes = 0;
      let documentBytes = 0;
      for (const file of selection.filePaths) {
        const selected = pathApi.resolve(file);
        if (seen.some((item) => paths.pathsEqual(item, selected))) throw new TypeError('添付ファイルが重複しています。');
        seen.push(selected);
        const real = await fileSystem.realpath(selected);
        const info = await fileSystem.lstat(selected);
        const extension = pathApi.extname(selected).slice(1).toLowerCase();
        const format = mediaFormats[extension];
        const kind = format?.[0] ?? (documents.has(extension) ? 'document' : null);
        const limit = kind === 'document' ? 4_194_304 : maxMediaBytes;
        if (!kind || !paths.pathsEqual(real, selected) || !info.isFile() || info.isSymbolicLink()
            || !Number.isSafeInteger(info.size) || info.size < 1 || info.size > limit) throw new TypeError('添付形式またはサイズが不正です。');
        const bytes = await fileSystem.readBytes(selected, limit);
        const after = await fileSystem.lstat(selected);
        if (!Buffer.isBuffer(bytes) || bytes.length !== info.size || after.size !== info.size
            || !after.isFile() || after.isSymbolicLink()) throw new TypeError('添付ファイルが変更されました。');
        if (kind === 'document') documentBytes += bytes.length;
        else mediaBytes += bytes.length;
        if (documentBytes > 16_777_216 || mediaBytes > maxTotalMediaBytes) throw new RangeError('添付の合計サイズが上限を超えています。');
        const name = pathApi.basename(selected);
        const safeName = name.replace(/[^\p{L}\p{N}._ -]/gu, '_').replace(/[. ]+$/u, '').slice(0, 180);
        const relative = inside(root, selected) ? pathApi.relative(root, selected).split(pathApi.sep).join('/') : null;
        const media = format ? validateWorkspaceMedia({ path: relative ?? ('file-' + safeName), mime_type: format[1],
          data_base64: bytes.toString('base64'), byte_length: bytes.length }, kind) : null;
        const parameters = extension === 'png' ? readPngGenerationInfo(bytes)?.parameters : null;
        prepared.push({ selected, relative, safeName, kind, bytes, media, parameters,
          sha256: createHash('sha256').update(bytes).digest('hex') });
      }
      let directory;
      const written = [];
      try {
        if (prepared.some((item) => !item.relative)) {
          const id = createId();
          if (typeof id !== 'string' || !/^[a-f0-9]{32}$/u.test(id)) throw new TypeError('添付識別子が不正です。');
          const candidate = pathApi.join(root, 'attachments-' + id);
          await fileSystem.createDirectory(candidate);
          directory = candidate;
        }
        const results = [];
        for (const [index, item] of prepared.entries()) {
          let relative = item.relative;
          if (!relative) {
            const name = String(index + 1).padStart(2, '0') + '-' + item.safeName;
            const destination = pathApi.join(directory, name);
            await fileSystem.writeBytesExclusive(destination, item.bytes);
            written.push(destination);
            relative = pathApi.relative(root, destination).split(pathApi.sep).join('/');
          }
          results.push({ kind: item.kind, path: relative, sha256: item.sha256,
            ...(item.parameters ? { pngParameters: item.parameters.slice(0, 16000) } : {}),
            ...(item.media ? { media: { ...item.media, path: relative } } : {}) });
        }
        return results;
      } catch (error) {
        if (directory) {
          for (const file of written.reverse()) await fileSystem.deleteFile(file);
          await fileSystem.removeDirectory(directory);
        }
        throw error;
      }
    },
  });
}
