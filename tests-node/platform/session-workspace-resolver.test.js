import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createSessionWorkspaceResolver } from '../../src/platform/session-workspace-resolver.js';

function setup({ linked = false, workingDirectory = 'workspace' } = {}) {
  const root = path.resolve('synthetic-projects');
  const projectPath = path.join(root, 'Research');
  const sessionPath = path.join(projectPath, 'sessions', 'session-a');
  const workspacePath = path.resolve(sessionPath, workingDirectory);
  const directories = new Set([root, projectPath, path.join(projectPath, 'sessions'), sessionPath, workspacePath]);
  const fileSystem = {
    async listDirectories(target) {
      if (target === root) return [{ name: 'Research', isDirectory: true, isSymbolicLink: false }];
      if (target === path.join(projectPath, 'sessions')) return [{ name: 'session-a', isDirectory: true, isSymbolicLink: false }];
      return [];
    },
    async inspectPath(target) {
      if (!directories.has(target)) return null;
      return { isDirectory: true, isFile: false, isSymbolicLink: linked && target === workspacePath };
    },
    async readJson() { return { artifact_type: 'session', id: 'session-a', task_file: 'session-a.task.json' }; },
  };
  const paths = {
    resolveProjectPath: (base, name) => path.resolve(base, name),
    resolveSessionRoot: (project) => path.resolve(project, 'sessions'),
    resolveSessionPath: (sessions, id) => path.resolve(sessions, id),
    resolveSessionFilePath: (session, name) => path.resolve(session, name),
    isWithinDirectory(base, target) { const relative = path.relative(base, target); return relative !== '' && relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative); },
  };
  return { resolver: createSessionWorkspaceResolver({ root, fileSystem, paths }), projectPath, sessionPath, workspacePath };
}

test('resolves only a real relative workspace within the selected existing Session', async () => {
  const { resolver, workspacePath } = setup();
  assert.equal(await resolver({ projectName: 'Research', sessionId: 'session-a', task: { working_directory: 'workspace' } }), workspacePath);
});

test('maps legacy PowerShell absolute workspace paths to the current Session workspace after relocation', async () => {
  const { resolver, workspacePath } = setup();
  const legacyWindowsPath = path.win32.join('F:\\Ataraxia', 'projects', 'OldProject', 'sessions', 'session-a', 'workspace');
  const legacyPosixPath = path.posix.join('/legacy/Ataraxia', 'projects', 'OldProject', 'sessions', 'session-a', 'workspace');
  assert.equal(await resolver({ projectName: 'Research', sessionId: 'session-a', task: { working_directory: legacyWindowsPath } }), workspacePath);
  assert.equal(await resolver({ projectName: 'Research', sessionId: 'session-a', task: { working_directory: legacyPosixPath } }), workspacePath);
});

test('rejects traversal, absolute paths, symbolic workspace roots, and unknown Sessions', async () => {
  const { resolver } = setup();
  for (const working_directory of ['../outside', 'C:\\outside', '/outside']) {
    await assert.rejects(resolver({ projectName: 'Research', sessionId: 'session-a', task: { working_directory } }));
  }
  const linked = setup({ linked: true });
  await assert.rejects(linked.resolver({ projectName: 'Research', sessionId: 'session-a', task: { working_directory: 'workspace' } }), /symbolic|real directory/i);
  await assert.rejects(resolver({ projectName: 'Research', sessionId: 'session-b', task: { working_directory: 'workspace' } }), /does not exist/i);
});
