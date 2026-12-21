const projectId = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/u;
const sessionIdPattern = /^session-[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$/u;
const maximumIndexBytes = 67_108_864;
const unsafe = () => Object.assign(new Error('Unsafe workspace reference index path.'), { code: 'UNSAFE_REFERENCE_INDEX_PATH' });

function createSessionReferenceIndexStore({ root, paths, fileSystem } = {}, fileName) {
  if (typeof root !== 'string' || !paths?.pathApi?.isAbsolute(root)
      || typeof fileSystem?.inspectPath !== 'function' || typeof fileSystem?.listDirectories !== 'function'
      || typeof fileSystem?.readBytes !== 'function' || typeof fileSystem?.writeBytesAtomically !== 'function') {
    throw new TypeError('Workspace reference index storage requires project paths and filesystem ports.');
  }
  async function resolve({ projectName, sessionId } = {}) {
    if (typeof projectName !== 'string' || !projectId.test(projectName)
        || typeof sessionId !== 'string' || !sessionIdPattern.test(sessionId)) {
      throw new TypeError('Workspace reference index identity is invalid.');
    }
    const projects = await fileSystem.listDirectories(root);
    const project = projects.find((entry) => entry.isDirectory && !entry.isSymbolicLink
      && entry.name.toLowerCase() === projectName.toLowerCase());
    if (!project) throw unsafe();
    const projectPath = paths.resolveProjectPath(root, project.name);
    const sessionsPath = paths.resolveSessionRoot(projectPath);
    const sessionPath = paths.resolveSessionPath(sessionsPath, sessionId);
    const target = paths.resolveSessionFilePath(sessionPath, fileName);
    if (!paths.isWithinDirectory(root, projectPath) || !paths.isWithinDirectory(projectPath, sessionsPath)
        || !paths.isWithinDirectory(sessionsPath, sessionPath) || !paths.isWithinDirectory(sessionPath, target)) throw unsafe();
    for (const directory of [root, projectPath, sessionsPath, sessionPath]) {
      const info = await fileSystem.inspectPath(directory);
      if (!info?.isDirectory || info.isSymbolicLink) throw unsafe();
    }
    const info = await fileSystem.inspectPath(target);
    if (info && (!info.isFile || info.isSymbolicLink)) throw unsafe();
    return { target, exists: Boolean(info) };
  }
  async function read(key) {
    const { target, exists } = await resolve(key);
    if (!exists) return null;
    const bytes = await fileSystem.readBytes(target, maximumIndexBytes);
    try { return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)); }
    catch (error) { if (error instanceof SyntaxError || error instanceof TypeError) return null; throw error; }
  }
  async function write(key, value, { signal } = {}) {
    signal?.throwIfAborted();
    const { target } = await resolve(key);
    signal?.throwIfAborted();
    const bytes = Buffer.from(JSON.stringify(value), 'utf8');
    if (bytes.length > maximumIndexBytes) throw new RangeError('Workspace reference index exceeds its size limit.');
    await fileSystem.writeBytesAtomically(target, bytes, { signal });
  }
  return Object.freeze({ read, write });
}

export function createWorkspaceReferenceIndexStore(options) {
  return createSessionReferenceIndexStore(options, 'reference-index.json');
}

export function createConversationReferenceIndexStore(options) {
  return createSessionReferenceIndexStore(options, 'conversation-reference-index.json');
}
