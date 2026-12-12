const projectNamePattern = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;
const sessionIdPattern = /^session-[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$/;

export function createSessionWorkspaceResolver({ root, fileSystem, paths } = {}) {
  if (typeof root !== 'string' || !root
      || typeof fileSystem?.listDirectories !== 'function'
      || typeof fileSystem?.inspectPath !== 'function'
      || typeof fileSystem?.readJson !== 'function'
      || typeof paths?.resolveProjectPath !== 'function'
      || typeof paths?.resolveSessionRoot !== 'function'
      || typeof paths?.resolveSessionPath !== 'function'
      || typeof paths?.resolveSessionFilePath !== 'function'
      || typeof paths?.pathApi?.resolve !== 'function'
      || typeof paths?.pathApi?.relative !== 'function'
      || typeof paths?.pathApi?.isAbsolute !== 'function'
      || typeof paths?.pathApi?.join !== 'function'
      || typeof paths?.pathApi?.sep !== 'string'
      || typeof paths?.normalizeLegacySessionWorkspace !== 'function'
      || typeof paths?.isWithinDirectory !== 'function') {
    throw new TypeError('Session workspace resolver requires filesystem and path ports.');
  }
  const pathApi = paths.pathApi;

  return async function resolveSessionWorkspace({ projectName, sessionId, task } = {}) {
    if (typeof projectName !== 'string' || !projectNamePattern.test(projectName)
        || typeof sessionId !== 'string' || !sessionIdPattern.test(sessionId)) {
      throw new TypeError('Workspace resolution requires a valid project and session identity.');
    }
    const storedWorkingDirectory = task?.working_directory;
    const workingDirectory = paths.normalizeLegacySessionWorkspace(storedWorkingDirectory, sessionId) ?? storedWorkingDirectory;
    if (typeof workingDirectory !== 'string' || !workingDirectory.trim()
        || pathApi.isAbsolute(workingDirectory) || /^[A-Za-z]:/.test(workingDirectory)) {
      throw Object.assign(new TypeError('Task workspace must be a safe relative directory.'), { code: 'WORKSPACE_PATH_INVALID' });
    }
    const segments = pathApi.sep === '\\'
      ? workingDirectory.split(/[\\/]/u)
      : workingDirectory.split(pathApi.sep);
    if (segments.some((segment) => !segment || segment === '.' || segment === '..'
        || /[\x00-\x1f\x7f]/.test(segment)
        || (pathApi.sep === '\\' && (/[<>:"|?*]/.test(segment) || segment.endsWith('.') || segment.endsWith(' '))))) {
      throw Object.assign(new TypeError('Task workspace path contains an invalid segment.'), { code: 'WORKSPACE_PATH_INVALID' });
    }
    const projects = await fileSystem.listDirectories(root);
    const project = projects.find((entry) => entry.isDirectory && !entry.isSymbolicLink
      && projectNamePattern.test(entry.name) && entry.name.toLowerCase() === projectName.toLowerCase());
    if (!project) throw Object.assign(new Error('Project does not exist.'), { code: 'PROJECT_NOT_FOUND' });
    const projectPath = paths.resolveProjectPath(root, project.name);
    if (!paths.isWithinDirectory(root, projectPath)) throw Object.assign(new RangeError('Project path is outside the project root.'), { code: 'UNSAFE_PROJECT_PATH' });
    const projectInfo = await fileSystem.inspectPath(projectPath);
    if (!projectInfo?.isDirectory || projectInfo.isSymbolicLink) throw Object.assign(new Error('Project is not a real directory.'), { code: 'UNSAFE_PROJECT_PATH' });
    const sessionsRoot = paths.resolveSessionRoot(projectPath);
    if (!paths.isWithinDirectory(projectPath, sessionsRoot)) throw Object.assign(new RangeError('Session root is outside its project.'), { code: 'UNSAFE_SESSION_PATH' });
    const sessions = await fileSystem.listDirectories(sessionsRoot);
    const session = sessions.find((entry) => entry.isDirectory && !entry.isSymbolicLink && entry.name === sessionId);
    if (!session) throw Object.assign(new Error('Session does not exist.'), { code: 'SESSION_NOT_FOUND' });
    const sessionPath = paths.resolveSessionPath(sessionsRoot, session.name);
    if (!paths.isWithinDirectory(sessionsRoot, sessionPath)) throw Object.assign(new RangeError('Session path is outside its root.'), { code: 'UNSAFE_SESSION_PATH' });
    const sessionInfo = await fileSystem.inspectPath(sessionPath);
    if (!sessionInfo?.isDirectory || sessionInfo.isSymbolicLink) throw Object.assign(new Error('Session is not a real directory.'), { code: 'UNSAFE_SESSION_PATH' });
    const metadataPath = paths.resolveSessionFilePath(sessionPath, 'session.json');
    if (!paths.isWithinDirectory(sessionPath, metadataPath)) throw Object.assign(new RangeError('Session metadata path is outside its session.'), { code: 'UNSAFE_SESSION_PATH' });
    const metadata = await fileSystem.readJson(metadataPath);
    if (metadata?.artifact_type !== 'session' || metadata.id !== sessionId) throw Object.assign(new TypeError('Session metadata does not match the selected session.'), { code: 'SESSION_METADATA_INVALID' });

    const workspaceRoot = pathApi.resolve(sessionPath, workingDirectory);
    if (!paths.isWithinDirectory(sessionPath, workspaceRoot)) throw Object.assign(new RangeError('Workspace path is outside its session.'), { code: 'UNSAFE_WORKSPACE_PATH' });
    const relative = pathApi.relative(sessionPath, workspaceRoot).split(pathApi.sep).filter(Boolean);
    let currentPath = sessionPath;
    for (const segment of relative) {
      currentPath = pathApi.join(currentPath, segment);
      const info = await fileSystem.inspectPath(currentPath);
      if (!info?.isDirectory || info.isSymbolicLink) throw Object.assign(new Error('Workspace path is missing, linked, or not a real directory.'), { code: 'UNSAFE_WORKSPACE_PATH' });
    }
    return workspaceRoot;
  };
}
