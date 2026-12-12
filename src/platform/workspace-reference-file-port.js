import { createHash } from 'node:crypto';

const extensions = Object.freeze(['md', 'markdown', 'txt', 'rst', 'csv', 'json', 'jsonl', 'xml',
  'html', 'htm', 'yml', 'yaml', 'toml', 'epub', 'pdf']);
const maximumFiles = 16;
const maximumFileBytes = 4_194_304;
const maximumTotalBytes = 16_777_216;

function within(root, candidate, pathApi) {
  const relative = pathApi.relative(root, candidate);
  return relative !== '' && !pathApi.isAbsolute(relative) && relative !== '..' && !relative.startsWith(`..${pathApi.sep}`);
}

export function createWorkspaceReferenceFilePort({ showOpenDialog, fileSystem, paths } = {}) {
  if (typeof showOpenDialog !== 'function' || typeof fileSystem?.realpath !== 'function'
      || typeof fileSystem?.lstat !== 'function' || typeof fileSystem?.readFile !== 'function'
      || typeof paths?.pathApi?.resolve !== 'function' || typeof paths?.pathApi?.join !== 'function'
      || typeof paths?.pathsEqual !== 'function') {
    throw new TypeError('Workspace reference file port requires dialog and filesystem operations.');
  }
  const { pathApi } = paths;
  return Object.freeze({
    async pick({ parentWindow, workspaceRoot } = {}) {
      if (typeof workspaceRoot !== 'string' || !pathApi.isAbsolute(workspaceRoot)) {
        throw new TypeError('An absolute workspace root is required to select reference documents.');
      }
      const root = pathApi.resolve(workspaceRoot);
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
        const selected = pathApi.resolve(filePath);
        if (!within(root, selected, pathApi)) throw new RangeError('Selected document must be inside the active workspace.');
        const relativePath = pathApi.relative(root, selected).split(pathApi.sep).join('/');
        const extension = pathApi.extname(selected).slice(1).toLowerCase();
        if (!extensions.includes(extension)) throw new TypeError('Selected document has an unsupported text extension.');
        if ([...seen].some((existing) => paths.pathsEqual(existing, selected))) {
          throw new TypeError('Selected documents contain a duplicate path.');
        }
        seen.add(selected);
        const realSelected = await fileSystem.realpath(selected);
        if (!within(realRoot, realSelected, pathApi)) throw new RangeError('Selected document resolves outside the active workspace.');
        let current = root;
        const segments = pathApi.relative(root, selected).split(pathApi.sep);
        for (let index = 0; index < segments.length; index += 1) {
          current = pathApi.join(current, segments[index]);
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
