import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createNodePathAdapter } from '../../src/platform/node-path-adapter.js';
import { createSessionWorkspaceResolver } from '../../src/platform/session-workspace-resolver.js';

function setup({ linked = false, linkedSession = false, metadataId = 'session-a', workingDirectory = 'workspace', platform = process.platform } = {}) {
  const pathApi = createNodePathAdapter({ platform }).pathApi;
  const root = platform === 'linux' ? '/synthetic-projects' : path.resolve('synthetic-projects');
  const projectPath = pathApi.join(root, 'Research');
  const sessionPath = pathApi.join(projectPath, 'sessions', 'session-a');
  const workspacePath = pathApi.resolve(sessionPath, workingDirectory);
  const sessionsPath = pathApi.join(projectPath, 'sessions');
  const directories = new Set([root, projectPath, sessionsPath, sessionPath, workspacePath]);
  const fileSystem = {
    async listDirectories(target) {
      if (target === root) return [{ name: 'Research', isDirectory: true, isSymbolicLink: false }];
      if (target === sessionsPath) return [{ name: 'session-a', isDirectory: true, isSymbolicLink: false }];
      return [];
    },
    async inspectPath(target) {
      if (!directories.has(target)) return null;
      return { isDirectory: true, isFile: false, isSymbolicLink: (linked && target === workspacePath)
        || (linkedSession && target === sessionPath) };
    },
    async readJson() { return { artifact_type: 'session', id: metadataId, task_file: 'session-a.task.json' }; },
  };
  const paths = {
    normalizeLegacySessionWorkspace: createNodePathAdapter({ platform }).normalizeLegacySessionWorkspace,
    pathApi,
    resolveProjectPath: (base, name) => pathApi.resolve(base, name),
    resolveSessionRoot: (project) => pathApi.resolve(project, 'sessions'),
    resolveSessionPath: (sessions, id) => pathApi.resolve(sessions, id),
    resolveSessionFilePath: (session, name) => pathApi.resolve(session, name),
    isWithinDirectory(base, target) { const relative = pathApi.relative(base, target); return relative !== '' && relative !== '..' && !relative.startsWith(`..${pathApi.sep}`) && !pathApi.isAbsolute(relative); },
  };
  return { resolver: createSessionWorkspaceResolver({ root, fileSystem, paths }), projectPath, sessionPath, workspacePath };
}

test('選択セッションと保存メタデータが異なる場合やリンクの場合は作業領域を返さない', async () => {
  for (const [options, code] of [[{ metadataId: 'session-b' }, 'SESSION_METADATA_INVALID'],
    [{ linkedSession: true }, 'UNSAFE_SESSION_PATH']]) {
    const { resolver } = setup(options);
    await assert.rejects(resolver({ projectName: 'Research', sessionId: 'session-a',
      task: { working_directory: 'workspace' } }), { code });
  }
});

test('resolves only a real relative workspace within the selected existing Session', async () => {
  const { resolver, workspacePath } = setup();
  assert.equal(await resolver({ projectName: 'Research', sessionId: 'session-a', task: { working_directory: 'workspace' } }), workspacePath);
});

test('uses injected POSIX path grammar for relative workspace resolution on a Windows host', async () => {
  const { resolver, workspacePath } = setup({ platform: 'linux' });
  assert.equal(workspacePath, '/synthetic-projects/Research/sessions/session-a/workspace');
  assert.equal(await resolver({ projectName: 'Research', sessionId: 'session-a', task: { working_directory: 'workspace' } }), workspacePath);
});

test('keeps a POSIX backslash inside a workspace directory name', async () => {
  const workingDirectory = 'notes\\..';
  const { resolver, workspacePath } = setup({ platform: 'linux', workingDirectory });
  assert.equal(workspacePath, '/synthetic-projects/Research/sessions/session-a/notes\\..');
  assert.equal(await resolver({ projectName: 'Research', sessionId: 'session-a', task: { working_directory: workingDirectory } }), workspacePath);
});

test('rejects traversal segments with either Windows path separator', async () => {
  for (const workingDirectory of ['notes\\..', 'notes/..']) {
    const { resolver } = setup({ platform: 'win32', workingDirectory });
    await assert.rejects(resolver({ projectName: 'Research', sessionId: 'session-a', task: { working_directory: workingDirectory } }),
      { code: 'WORKSPACE_PATH_INVALID' });
  }
});

test('rejects obsolete absolute workspace paths after relocation', async () => {
  const { resolver, workspacePath } = setup();
  const legacyWindowsPath = path.win32.join('F:\\Ataraxia', 'projects', 'OldProject', 'sessions', 'session-a', 'workspace');
  const legacyPosixPath = path.posix.join('/legacy/Ataraxia', 'projects', 'OldProject', 'sessions', 'session-a', 'workspace');
  await assert.rejects(resolver({ projectName: 'Research', sessionId: 'session-a', task: { working_directory: legacyWindowsPath } }), { code: 'WORKSPACE_PATH_INVALID' });
  await assert.rejects(resolver({ projectName: 'Research', sessionId: 'session-a', task: { working_directory: legacyPosixPath } }), { code: 'WORKSPACE_PATH_INVALID' });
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
