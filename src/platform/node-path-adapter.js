import path from 'node:path';
import process from 'node:process';

function getPathApi(platform) {
  if (!['win32', 'darwin', 'linux'].includes(platform)) throw new TypeError(`Unsupported platform: ${platform}`);
  return platform === 'win32' ? path.win32 : path.posix;
}

function normalizeLegacyWorkspacePath(value, sessionId) {
  if (typeof value !== 'string' || typeof sessionId !== 'string' || !sessionId
      || value.includes('\0') || /[\u0001-\u001f\u007f]/u.test(value)) return null;
  const windowsRoot = path.win32.parse(value).root;
  const windowsDriveOrShare = /^[A-Za-z]:\\$/u.test(windowsRoot)
    || /^\\\\[^\\]+\\[^\\]+\\$/u.test(windowsRoot);
  const pathApi = path.posix.isAbsolute(value) ? path.posix
    : windowsDriveOrShare && path.win32.isAbsolute(value) ? path.win32 : undefined;
  if (!pathApi) return null;
  const workspace = pathApi.basename(value);
  const session = pathApi.basename(pathApi.dirname(value));
  const sessions = pathApi.basename(pathApi.dirname(pathApi.dirname(value)));
  const windowsPath = pathApi === path.win32;
  const equal = windowsPath
    ? (left, right) => left.toLowerCase() === right.toLowerCase()
    : (left, right) => left === right;
  return equal(workspace, 'workspace') && equal(session, sessionId) && equal(sessions, 'sessions')
    ? 'workspace' : null;
}

export function arePathsEqualForPlatform(left, right, platform) {
  if (typeof left !== 'string' || typeof right !== 'string') throw new TypeError('Path comparison requires string paths.');
  const pathApi = getPathApi(platform);
  const normalizedLeft = pathApi.resolve(left);
  const normalizedRight = pathApi.resolve(right);
  return platform === 'win32'
    ? normalizedLeft.toLocaleLowerCase('en-US') === normalizedRight.toLocaleLowerCase('en-US')
    : normalizedLeft === normalizedRight;
}

export function createNodePathAdapter({ platform = process.platform } = {}) {
  const pathApi = getPathApi(platform);
  const isSinglePathSegment = (value) => typeof value === 'string' && value.length > 0 && value !== '.' && value !== '..'
    && !value.includes('/') && !value.includes('\0')
    && (platform !== 'win32' || !value.includes('\\'));
  const joinPortableRelativePath = (relativeDirectory, entryName) => {
    const directorySegments = relativeDirectory === '' ? []
      : typeof relativeDirectory === 'string' ? relativeDirectory.split('/') : null;
    if (!directorySegments || directorySegments.some((segment) => !isSinglePathSegment(segment))
        || !isSinglePathSegment(entryName)) {
      throw new TypeError('Portable relative paths require valid single path segments.');
    }
    return [...directorySegments, entryName].join('/');
  };
  return Object.freeze({
    pathApi: Object.freeze({
      toNamespacedPath: (value) => pathApi.toNamespacedPath(value),
      resolve: (...segments) => pathApi.resolve(...segments),
      normalize: (value) => pathApi.normalize(value),
      isAbsolute: (value) => pathApi.isAbsolute(value),
      extname: (value) => pathApi.extname(value),
      dirname: (value) => pathApi.dirname(value),
      basename: (value, suffix) => pathApi.basename(value, suffix),
      join: (...segments) => pathApi.join(...segments),
      relative: (from, to) => pathApi.relative(from, to),
      sep: pathApi.sep,
    }),
    resolveProjectPath: (root, name) => pathApi.resolve(root, name),
    resolveProjectMigrationMarkerPath: (projectPath, markerFileName) => pathApi.resolve(projectPath, markerFileName),
    resolveProjectPathFromSession: (sessionPath) => pathApi.resolve(sessionPath, '..', '..'),
    resolveProjectSettingsPath: (root, name) => pathApi.resolve(root, name, 'project.json'),
    resolveProjectKnowledgeNotesPath: (root, name) => pathApi.resolve(root, name, 'knowledge-notes.json'),
    resolveProjectSettingsPathFromSession: (sessionPath) => pathApi.resolve(sessionPath, '..', '..', 'project.json'),
    resolveSessionRoot: (projectPath) => pathApi.resolve(projectPath, 'sessions'),
    resolveSessionPath: (sessionsRoot, sessionId) => pathApi.resolve(sessionsRoot, sessionId),
    resolveSessionFilePath: (sessionPath, fileName) => pathApi.resolve(sessionPath, fileName),
    pathsEqual(left, right) {
      return arePathsEqualForPlatform(left, right, platform);
    },
    isSinglePathSegment(value) {
      return isSinglePathSegment(value);
    },
    joinPortableRelativePath,
    normalizeLegacySessionWorkspace: normalizeLegacyWorkspacePath,
    resolveRolePromptPath: (root, fileName) => pathApi.resolve(root, fileName),
    resolveWorkspacePath: (sessionPath) => pathApi.resolve(sessionPath, 'workspace'),
    resolveWorkspaceFilePath: (workspaceRoot, relativePath) => pathApi.resolve(workspaceRoot, relativePath),
    resolveSnapshotBlobDirectory: (snapshotRoot) => pathApi.resolve(snapshotRoot, 'blobs'),
    resolveSnapshotBlobPath: (snapshotRoot, sha256) => pathApi.resolve(snapshotRoot, 'blobs', `${sha256}.blob`),
    resolveSnapshotBlobEntryPath: (blobDirectory, entryName) => pathApi.resolve(blobDirectory, entryName),
    isWithinDirectory(root, candidate) {
      const relative = pathApi.relative(pathApi.resolve(root), pathApi.resolve(candidate));
      return relative !== '' && relative !== '..'
        && !relative.startsWith(`..${pathApi.sep}`)
        && !pathApi.isAbsolute(relative);
    },
  });
}
