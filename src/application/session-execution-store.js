const projectNamePattern = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;
const sessionIdPattern = /^session-[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$/;
const taskFilePattern = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,159}\.task\.json$/i;

function invalid(code, message) {
  return Object.assign(new TypeError(message), { code });
}

function assertJsonSize(value, maximumBytes, label) {
  let json;
  try { json = JSON.stringify(value); } catch { throw new TypeError(`${label} must be JSON serializable.`); }
  if (typeof json !== 'string' || new TextEncoder().encode(json).byteLength > maximumBytes) {
    throw new RangeError(`${label} exceeds the ${maximumBytes} byte size limit.`);
  }
}

function validateTask(task, sessionId) {
  if (task === null || typeof task !== 'object' || Array.isArray(task)
      || task.name !== sessionId || !Array.isArray(task.roles)
      || !task.workflow || !Array.isArray(task.workflow.stages)) {
    throw invalid('SESSION_TASK_INVALID', 'Session task name or workflow structure is invalid.');
  }
  assertJsonSize(task, 4_194_304, 'Session task');
}

function validateState(state) {
  if (state === null || typeof state !== 'object' || Array.isArray(state)
      || !Number.isSafeInteger(state.cycle) || state.cycle < 0
      || typeof state.phase !== 'string' || !state.phase.trim()
      || !Array.isArray(state.history)
      || state.results === null || typeof state.results !== 'object' || Array.isArray(state.results)) {
    throw invalid('SESSION_STATE_INVALID', 'Session workflow state is invalid.');
  }
  assertJsonSize(state, 2_097_152, 'Session state');
}

export function createSessionExecutionStore({ root, fileSystem, paths }) {
  if (typeof root !== 'string' || !root
      || typeof fileSystem?.listDirectories !== 'function'
      || typeof fileSystem?.readJson !== 'function'
      || typeof fileSystem?.writeJsonAtomically !== 'function'
      || typeof paths?.resolveProjectPath !== 'function'
      || typeof paths?.resolveSessionRoot !== 'function'
      || typeof paths?.resolveSessionPath !== 'function'
      || typeof paths?.resolveSessionFilePath !== 'function'
      || typeof paths?.pathApi?.basename !== 'function'
      || typeof paths?.isWithinDirectory !== 'function') {
    throw new TypeError('Session execution store requires filesystem and path ports.');
  }

  const writeQueues = new Map();

  async function resolveSessionFiles(projectName, sessionId) {
    if (typeof projectName !== 'string' || !projectNamePattern.test(projectName)) {
      throw invalid('PROJECT_NAME_INVALID', 'Invalid project name.');
    }
    if (typeof sessionId !== 'string' || !sessionIdPattern.test(sessionId)) {
      throw invalid('SESSION_ID_INVALID', 'Invalid session ID.');
    }
    const projects = await fileSystem.listDirectories(root);
    const project = projects.find((entry) => entry.isDirectory && !entry.isSymbolicLink
      && projectNamePattern.test(entry.name) && entry.name.toLowerCase() === projectName.toLowerCase());
    if (!project) throw Object.assign(new Error('Project does not exist.'), { code: 'PROJECT_NOT_FOUND' });
    const projectPath = paths.resolveProjectPath(root, project.name);
    if (!paths.isWithinDirectory(root, projectPath)) throw invalid('UNSAFE_PROJECT_PATH', 'Project path is outside the project root.');
    const sessionsRoot = paths.resolveSessionRoot(projectPath);
    if (!paths.isWithinDirectory(projectPath, sessionsRoot)) throw invalid('UNSAFE_SESSION_PATH', 'Session root is outside its project.');
    const sessions = await fileSystem.listDirectories(sessionsRoot);
    const session = sessions.find((entry) => entry.isDirectory && !entry.isSymbolicLink && entry.name === sessionId);
    if (!session) throw Object.assign(new Error('Session does not exist.'), { code: 'SESSION_NOT_FOUND' });
    const sessionPath = paths.resolveSessionPath(sessionsRoot, session.name);
    if (!paths.isWithinDirectory(sessionsRoot, sessionPath)) throw invalid('UNSAFE_SESSION_PATH', 'Session path is outside its session root.');
    const metadataPath = paths.resolveSessionFilePath(sessionPath, 'session.json');
    if (!paths.isWithinDirectory(sessionPath, metadataPath)) throw invalid('UNSAFE_SESSION_PATH', 'Session metadata path is outside its session.');
    const metadata = await fileSystem.readJson(metadataPath);
    const taskFile = metadata?.task_file;
    if (metadata?.artifact_type !== 'session' || metadata.id !== sessionId
        || typeof taskFile !== 'string' || !taskFilePattern.test(taskFile)
        || paths.pathApi.basename(taskFile) !== taskFile) {
      throw invalid('SESSION_METADATA_INVALID', 'Session metadata or task_file is invalid.');
    }
    const taskPath = paths.resolveSessionFilePath(sessionPath, taskFile);
    const statePath = paths.resolveSessionFilePath(sessionPath, 'state.json');
    if (!paths.isWithinDirectory(sessionPath, taskPath) || !paths.isWithinDirectory(sessionPath, statePath)) {
      throw invalid('UNSAFE_SESSION_PATH', 'Task or state path is outside its session.');
    }
    return { taskPath, statePath };
  }

  async function getExecutionData(projectName, sessionId) {
    const { taskPath, statePath } = await resolveSessionFiles(projectName, sessionId);
    const task = await fileSystem.readJson(taskPath);
    validateTask(task, sessionId);
    let state;
    try {
      state = await fileSystem.readJson(statePath);
      validateState(state);
    } catch (error) {
      if (error?.code !== 'ENOENT') throw error;
      const initialPhase = task.workflow.stages[0]?.id;
      if (typeof initialPhase !== 'string' || !initialPhase) {
        throw invalid('SESSION_TASK_INVALID', 'Session task does not define an initial workflow stage.');
      }
      state = { cycle: 0, phase: initialPhase, history: [], results: {} };
    }
    return { task, state };
  }

  function saveExecutionData(projectName, sessionId, { task, state }) {
    const key = `${projectName.toLowerCase()}\0${sessionId}`;
    const previous = writeQueues.get(key) ?? Promise.resolve();
    const operation = previous.then(async () => {
      validateTask(task, sessionId);
      validateState(state);
      const { taskPath, statePath } = await resolveSessionFiles(projectName, sessionId);
      const priorTask = await fileSystem.readJson(taskPath);
      await fileSystem.writeJsonAtomically(taskPath, task);
      try {
        await fileSystem.writeJsonAtomically(statePath, state);
      } catch (error) {
        try {
          await fileSystem.writeJsonAtomically(taskPath, priorTask);
        } catch (restoreError) {
          throw new AggregateError([error, restoreError], 'Session execution save failed and task restoration needs attention.');
        }
        throw error;
      }
      return { task: structuredClone(task), state: structuredClone(state) };
    });
    writeQueues.set(key, operation.catch(() => undefined));
    return operation;
  }

  return Object.freeze({ getExecutionData, saveExecutionData });
}
