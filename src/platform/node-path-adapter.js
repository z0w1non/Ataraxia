import path from 'node:path';
import process from 'node:process';

export function createNodePathAdapter({ platform = process.platform } = {}) {
  return Object.freeze({
    resolveProjectPath: (root, name) => path.resolve(root, name),
    resolveProjectPathFromSession: (sessionPath) => path.resolve(sessionPath, '..', '..'),
    resolveProjectSettingsPath: (root, name) => path.resolve(root, name, 'project.json'),
    resolveProjectKnowledgeNotesPath: (root, name) => path.resolve(root, name, 'knowledge-notes.json'),
    resolveProjectSettingsPathFromSession: (sessionPath) => path.resolve(sessionPath, '..', '..', 'project.json'),
    resolveSessionRoot: (projectPath) => path.resolve(projectPath, 'sessions'),
    resolveSessionPath: (sessionsRoot, sessionId) => path.resolve(sessionsRoot, sessionId),
    resolveSessionFilePath: (sessionPath, fileName) => path.resolve(sessionPath, fileName),
    pathsEqual(left, right) {
      const normalizedLeft = path.resolve(left);
      const normalizedRight = path.resolve(right);
      return platform === 'win32'
        ? normalizedLeft.toLocaleLowerCase('en-US') === normalizedRight.toLocaleLowerCase('en-US')
        : normalizedLeft === normalizedRight;
    },
    resolveRolePromptPath: (root, fileName) => path.resolve(root, fileName),
    resolveWorkspacePath: (sessionPath) => path.resolve(sessionPath, 'workspace'),
    resolveWorkspaceFilePath: (workspaceRoot, relativePath) => path.resolve(workspaceRoot, relativePath),
    resolveSnapshotBlobDirectory: (snapshotRoot) => path.resolve(snapshotRoot, 'blobs'),
    resolveSnapshotBlobPath: (snapshotRoot, sha256) => path.resolve(snapshotRoot, 'blobs', `${sha256}.blob`),
    isWithinDirectory(root, candidate) {
      const relative = path.relative(path.resolve(root), path.resolve(candidate));
      return relative !== '' && relative !== '..'
        && !relative.startsWith(`..${path.sep}`)
        && !path.isAbsolute(relative);
    },
  });
}
