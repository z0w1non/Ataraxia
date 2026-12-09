import { createHash } from 'node:crypto';
import path from 'node:path';

const extensions = Object.freeze(['md', 'markdown', 'txt', 'rst', 'csv', 'json', 'jsonl', 'xml',
  'html', 'htm', 'yml', 'yaml', 'toml', 'epub', 'pdf']);
const maximumFiles = 16;
const maximumFileBytes = 4_194_304;
const maximumTotalBytes = 16_777_216;

function within(root, candidate) {
  const relative = path.relative(root, candidate);
  return relative !== '' && !path.isAbsolute(relative) && relative !== '..' && !relative.startsWith(`..${path.sep}`);
}

export function createWorkspaceReferenceFilePort({ showOpenDialog, fileSystem } = {}) {
  if (typeof showOpenDialog !== 'function' || typeof fileSystem?.realpath !== 'function'
      || typeof fileSystem?.lstat !== 'function' || typeof fileSystem?.readFile !== 'function') {
    throw new TypeError('Workspace reference file port requires dialog and filesystem operations.');
  }
  return Object.freeze({
    async pick({ parentWindow, workspaceRoot } = {}) {
      if (typeof workspaceRoot !== 'string' || !path.isAbsolute(workspaceRoot)) {
        throw new TypeError('An absolute workspace root is required to select reference documents.');
      }
      const root = path.resolve(workspaceRoot);
      const rootInfo = await fileSystem.lstat(root);
      if (!rootInfo.isDirectory() || rootInfo.isSymbolicLink()) throw new TypeError('Workspace root must be a real directory.');
      const result = await showOpenDialog(parentWindow, {
        title: '参考文書を選択', defaultPath: root, properties: ['openFile', 'multiSelections'],
        filters: [{ name: '文書', extensions: [...extensions] }],
      });
      if (result?.canceled === true) return [];
      if (!Array.isArray(result?.filePaths) || result.filePaths.length > maximumFiles
          || result.filePaths.some((item) => typeof item !== 'string')) {
        throw new TypeError('Reference document picker returned an invalid selection.');
      }
      const realRoot = await fileSystem.realpath(root);
      const seen = new Set();
      const references = [];
      let totalBytes = 0;
      for (const filePath of result.filePaths) {
        const selected = path.resolve(filePath);
        if (!within(root, selected)) throw new RangeError('Selected document must be inside the active workspace.');
        const relativePath = path.relative(root, selected).split(path.sep).join('/');
        const extension = path.extname(selected).slice(1).toLowerCase();
        if (!extensions.includes(extension)) throw new TypeError('Selected document has an unsupported text extension.');
        const key = relativePath.toLowerCase();
        if (seen.has(key)) throw new TypeError('Selected documents contain a duplicate path.');
        seen.add(key);
        const realSelected = await fileSystem.realpath(selected);
        if (!within(realRoot, realSelected)) throw new RangeError('Selected document resolves outside the active workspace.');
        let current = root;
        const segments = path.relative(root, selected).split(path.sep);
        for (let index = 0; index < segments.length; index += 1) {
          current = path.join(current, segments[index]);
          const info = await fileSystem.lstat(current);
          if (!info || info.isSymbolicLink()) throw new TypeError('Linked reference document paths are not allowed.');
          const isFile = index === segments.length - 1;
          if (isFile ? !info.isFile() || info.size < 1 || info.size > maximumFileBytes
            : !info.isDirectory()) {
            throw new RangeError('Selected document is not a regular workspace file within the size limit.');
          }
        }
        const bytes = await fileSystem.readFile(selected);
        const after = await fileSystem.lstat(selected);
        if (!Buffer.isBuffer(bytes) || bytes.length < 1 || bytes.length > maximumFileBytes
            || bytes.length !== after.size || after.isSymbolicLink() || !after.isFile()
            || totalBytes + bytes.length > maximumTotalBytes) {
          throw new RangeError('Selected documents changed or exceed the configured size limit.');
        }
        totalBytes += bytes.length;
        references.push({ path: relativePath, sha256: createHash('sha256').update(bytes).digest('hex') });
      }
      return references;
    },
  });
}
