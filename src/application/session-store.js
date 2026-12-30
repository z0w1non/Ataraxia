import { createSessionTaskTemplate, resolveConfiguredTaskRoles } from './session-task-template.js';
import { utf8ByteLength } from '../domain/utf8-byte-length.js';
import { validateSessionGoalState } from '../domain/session-goal.js';
import { createConversationBranch, validateConversation } from '../domain/conversation-model.js';
import { validatePromptComponents } from '../domain/prompt-components.js';
import { validateAgentProfile } from '../domain/agent-profile.js';
import { readSessionModelParameterPreset, setSessionModelParameterPreset } from '../domain/session-model-parameter-preset.js';
import { normalizeSessionTags } from '../domain/session-tags.js';
import { normalizeSessionPriority, normalizeSessionStatus } from '../domain/session-classification.js';
import { normalizeSessionFlag } from '../domain/session-flags.js';
import { restoreSessionClassification as restoreClassification } from '../domain/session-classification-undo.js';
import { createEmptySessionSummary, restorePreviousSessionSummary as restorePreviousSummaryState, saveSessionSummary,
  validateSessionSummary } from '../domain/session-summary.js';

const projectNamePattern = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;
const sessionIdPattern = /^session-[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$/;
const ownerMarkerName = '.ataraxia-session-owner';

function invalidTitle() {
  return Object.assign(new TypeError('Session title must contain 1 to 256 printable characters.'), {
    code: 'SESSION_TITLE_INVALID',
  });
}

function normalizeTitle(title) {
  const normalized = typeof title === 'string' ? title.trim() : '';
  if (!normalized) return 'New session';
  if (normalized.length > 256 || /[\u0000-\u001f\u007f]/.test(normalized)) throw invalidTitle();
  return normalized;
}

function normalizeTimestamp(value) {
  const date = value instanceof Date ? value : new Date(value);
  if (!Number.isFinite(date.getTime())) throw new TypeError('Session clock returned an invalid time.');
  return date;
}

function validateImportedSessionMetadata(metadata) {
  if (metadata === null || typeof metadata !== 'object' || Array.isArray(metadata)
      || Object.keys(metadata).some((key) => !['tags', 'pinned', 'archived'].includes(key))) {
    throw Object.assign(new TypeError('Imported Session metadata is invalid.'), { code: 'SESSION_INITIAL_DATA_INVALID' });
  }
  if (Object.hasOwn(metadata, 'pinned') && typeof metadata.pinned !== 'boolean'
      || Object.hasOwn(metadata, 'archived') && typeof metadata.archived !== 'boolean') {
    throw Object.assign(new TypeError('Imported Session state must be boolean.'), { code: 'SESSION_INITIAL_DATA_INVALID' });
  }
  if (Object.hasOwn(metadata, 'tags')) {
    if (!Array.isArray(metadata.tags) || metadata.tags.length > 16) {
      throw Object.assign(new TypeError('Imported Session tags must be a bounded array.'), { code: 'SESSION_INITIAL_DATA_INVALID' });
    }
    const seen = new Set();
    for (const tag of metadata.tags) {
      if (typeof tag !== 'string' || !tag.trim() || tag !== tag.trim() || tag.length > 32
          || /[,\r\n\u0000-\u001f\u007f]/u.test(tag) || seen.has(tag.toLowerCase())) {
        throw Object.assign(new TypeError('Imported Session tag is invalid or duplicated.'), { code: 'SESSION_INITIAL_DATA_INVALID' });
      }
      seen.add(tag.toLowerCase());
    }
  }
  return structuredClone(metadata);
}

function sessionIdFrom(date, generatedId) {
  const randomPart = String(generatedId).replaceAll('-', '').toLowerCase();
  if (!/^[0-9a-f]{32}$/.test(randomPart)) throw new TypeError('Session ID provider must return a 128-bit hexadecimal ID.');
  const timestamp = date.toISOString().slice(0, 19).replaceAll('-', '').replace('T', '-').replaceAll(':', '');
  return `session-${timestamp}-${randomPart.slice(0, 8)}`;
}

function normalizeSessionMetadata(metadata, directoryName, pathApi) {
  if (metadata === null || typeof metadata !== 'object' || Array.isArray(metadata)
      || metadata.artifact_type !== 'session' || metadata.id !== directoryName) return null;
  for (const field of ['pinned', 'archived', 'unread']) {
    if (Object.hasOwn(metadata, field) && typeof metadata[field] !== 'boolean') return null;
  }
  let status = '';
  let priority = '';
  try {
    status = metadata.status === undefined ? '' : normalizeSessionStatus(metadata.status);
    priority = metadata.priority === undefined ? '' : normalizeSessionPriority(metadata.priority);
  } catch { return null; }
  const taskFile = metadata.task_file;
  if (typeof taskFile !== 'string' || !taskFile || pathApi.basename(taskFile) !== taskFile) return null;
  const title = typeof metadata.title === 'string' && metadata.title.trim()
    ? metadata.title : taskFile.replace(/\.task\.json$/i, '');
  if (typeof metadata.pinned === 'boolean' && typeof metadata.archived === 'boolean'
      && typeof metadata.unread === 'boolean') {
    // Keep legacy metadata values and unknown fields in storage; expose only the session-list contract.
  }
  const normalized = {
    id: directoryName,
    title,
    created_at: typeof metadata.created_at === 'string' ? metadata.created_at : '',
    updated_at: typeof metadata.updated_at === 'string' ? metadata.updated_at : '',
    pinned: metadata.pinned === true,
    archived: metadata.archived === true,
    unread: metadata.unread === true,
    tags: Array.isArray(metadata.tags) ? metadata.tags.filter((tag) => typeof tag === 'string') : [],
    status,
    priority,
  };
  if (typeof metadata.parent_session_id === 'string') normalized.parent_session_id = metadata.parent_session_id;
  if (typeof metadata.branch_id === 'string') normalized.branch_id = metadata.branch_id;
  if (Number.isSafeInteger(metadata.fork_entry_index) && metadata.fork_entry_index >= 0) {
    normalized.fork_entry_index = metadata.fork_entry_index;
  }
  return normalized;
}

export function createSessionStore({
  root,
  fileSystem,
  paths,
  roleContracts,
  locale,
  now,
  createId,
  snapshotStore,
  validateParameterPreset,
  acquireSessionExecutionLock,
  acquireProjectMutationLock,
  activeSessionRegistry = new Set(),
  onCleanupWarning = () => undefined,
}) {
  if (typeof root !== 'string' || !root
      || typeof fileSystem?.listDirectories !== 'function'
      || typeof fileSystem?.ensureDirectory !== 'function'
      || typeof fileSystem?.createDirectory !== 'function'
      || typeof fileSystem?.renameDirectory !== 'function'
      || typeof fileSystem?.readJson !== 'function'
      || typeof fileSystem?.writeJsonAtomically !== 'function'
      || typeof fileSystem?.writeTextExclusive !== 'function'
      || typeof fileSystem?.deleteFile !== 'function'
      || typeof fileSystem?.removeOwnedDirectory !== 'function'
      || typeof fileSystem?.removeSessionDirectory !== 'function'
      || typeof paths?.resolveProjectPath !== 'function'
      || typeof paths?.resolveSessionRoot !== 'function'
      || typeof paths?.resolveSessionPath !== 'function'
      || typeof paths?.resolveSessionFilePath !== 'function'
      || typeof paths?.resolveWorkspacePath !== 'function'
      || typeof paths?.pathApi?.basename !== 'function'
      || typeof paths?.isWithinDirectory !== 'function'
      || typeof paths?.pathsEqual !== 'function'
      || typeof paths?.normalizeLegacySessionWorkspace !== 'function'
      || roleContracts === null || typeof roleContracts !== 'object'
      || locale === null || typeof locale !== 'object' || typeof now !== 'function'
      || typeof createId !== 'function' || typeof onCleanupWarning !== 'function'
      || typeof validateParameterPreset !== 'function') {
    throw new TypeError('Session store requires valid project, filesystem, path, role, locale, and clock ports.');
  }
  if (typeof acquireSessionExecutionLock !== 'function') throw new TypeError('Session store requires an execution lock port.');
  if (typeof acquireProjectMutationLock !== 'function') throw new TypeError('Session store requires a project mutation lock port.');
  if (!(activeSessionRegistry instanceof Set)) throw new TypeError('Session store requires a shared active-session registry.');

  let createQueue = Promise.resolve();

  async function withProjectMutationLock(operation) {
    const release = await acquireProjectMutationLock();
    if (typeof release !== 'function') throw new TypeError('Project mutation lock must return a release function.');
    let failure;
    try { return await operation(); }
    catch (error) { failure = error; throw error; }
    finally {
      try { await release(); }
      catch (error) {
        if (failure) throw new AggregateError([failure, error], 'Session creation and project lock release failed.');
        throw error;
      }
    }
  }

  function enqueueMetadataMutation(operation) {
    const result = createQueue.then(operation);
    createQueue = result.catch(() => undefined);
    return result;
  }

  function enqueueIdleSessionMutation(projectName, sessionId, operation) {
    return enqueueMetadataMutation(async () => {
      const key = `${String(projectName).toLowerCase()}\0${sessionId}`;
      const busy = () => Object.assign(new Error('Cannot change a session while its workflow is active.'), {
        code: 'SESSION_ACTIVITY_ACTIVE',
      });
      if (activeSessionRegistry.has(key)) throw busy();
      activeSessionRegistry.add(key);
      let release;
      try {
        await resolveSessionMetadata(projectName, sessionId);
        try { release = await acquireSessionExecutionLock({ projectName, sessionId }); }
        catch (error) { if (error?.code === 'WORKFLOW_ALREADY_RUNNING') throw busy(); throw error; }
        if (typeof release !== 'function') throw new TypeError('Session execution lock must return a release function.');
        return await operation();
      } finally {
        try { if (typeof release === 'function') await release(); }
        finally { activeSessionRegistry.delete(key); }
      }
    });
  }

  async function resolveExistingProject(projectName) {
    if (typeof projectName !== 'string' || !projectNamePattern.test(projectName)) {
      throw Object.assign(new TypeError('Invalid project name.'), { code: 'PROJECT_NAME_INVALID' });
    }
    const entries = await fileSystem.listDirectories(root);
    const entry = entries.find((candidate) => candidate.isDirectory && !candidate.isSymbolicLink
      && projectNamePattern.test(candidate.name) && candidate.name.toLowerCase() === projectName.toLowerCase());
    if (!entry) throw Object.assign(new Error('Project does not exist.'), { code: 'PROJECT_NOT_FOUND' });
    const projectPath = paths.resolveProjectPath(root, entry.name);
    if (!paths.isWithinDirectory(root, projectPath)) {
      throw Object.assign(new RangeError('Project path is outside the projects directory.'), { code: 'UNSAFE_PROJECT_PATH' });
    }
    return { name: entry.name, path: projectPath };
  }

  async function listSessions(projectName) {
    const project = await resolveExistingProject(projectName);
    const sessionsRoot = paths.resolveSessionRoot(project.path);
    if (!paths.isWithinDirectory(project.path, sessionsRoot)) {
      throw Object.assign(new RangeError('Session root is outside its project.'), { code: 'UNSAFE_SESSION_PATH' });
    }
    const entries = await fileSystem.listDirectories(sessionsRoot);
    const sessions = [];
    for (const entry of entries) {
      if (!entry.isDirectory || entry.isSymbolicLink || !sessionIdPattern.test(entry.name)) continue;
      const sessionPath = paths.resolveSessionPath(sessionsRoot, entry.name);
      const metadataPath = paths.resolveSessionFilePath(sessionPath, 'session.json');
      if (!paths.isWithinDirectory(sessionsRoot, sessionPath)
          || !paths.isWithinDirectory(sessionPath, metadataPath)) continue;
      try {
        const metadata = await fileSystem.readJson(metadataPath);
        const normalized = normalizeSessionMetadata(metadata, entry.name, paths.pathApi);
        if (normalized) sessions.push(normalized);
      } catch (error) {
        if (error?.code !== 'ENOENT' && error?.code !== 'JSON_INVALID') throw error;
      }
    }
    return sessions.sort((left, right) => {
      if (left.updated_at !== right.updated_at) return left.updated_at > right.updated_at ? -1 : 1;
      return left.id < right.id ? -1 : left.id > right.id ? 1 : 0;
    });
  }

  async function createSessionExclusive(projectName, requestedTitle, initializeSession = async () => ({})) {
    const title = normalizeTitle(requestedTitle);
    const project = await resolveExistingProject(projectName);
    const sessionsRoot = paths.resolveSessionRoot(project.path);
    if (!paths.isWithinDirectory(project.path, sessionsRoot)) {
      throw Object.assign(new RangeError('Session root is outside its project.'), { code: 'UNSAFE_SESSION_PATH' });
    }
    await fileSystem.ensureDirectory(sessionsRoot);

    let timestamp;
    let sessionId;
    let sessionPath;
    let stagingPath;
    let ownerId;
    for (let attempt = 0; attempt < 5; attempt += 1) {
      timestamp = normalizeTimestamp(now());
      sessionId = sessionIdFrom(timestamp, createId());
      sessionPath = paths.resolveSessionPath(sessionsRoot, sessionId);
      if (!paths.isWithinDirectory(sessionsRoot, sessionPath)) {
        throw Object.assign(new RangeError('Session path is outside its sessions directory.'), { code: 'UNSAFE_SESSION_PATH' });
      }
      const existingSessions = await fileSystem.listDirectories(sessionsRoot);
      if (existingSessions.some((entry) => entry.name.toLowerCase() === sessionId.toLowerCase())) continue;
      ownerId = String(createId()).replaceAll('-', '').toLowerCase();
      if (!/^[0-9a-f]{32}$/.test(ownerId)) throw new TypeError('Session owner ID provider must return a 128-bit hexadecimal ID.');
      stagingPath = paths.resolveSessionPath(sessionsRoot, `.pending-${sessionId}-${ownerId}`);
      if (!paths.isWithinDirectory(sessionsRoot, stagingPath)) {
        throw Object.assign(new RangeError('Session staging path is outside its sessions directory.'), { code: 'UNSAFE_SESSION_PATH' });
      }
      break;
    }
    if (!sessionPath || !stagingPath) {
      throw Object.assign(new Error('Could not allocate a unique session ID.'), { code: 'SESSION_ID_COLLISION' });
    }

    let stagingCreated = false;
    let sessionCommitted = false;
    try {
      await fileSystem.createDirectory(stagingPath);
      stagingCreated = true;
      await fileSystem.writeTextExclusive(paths.resolveSessionFilePath(stagingPath, ownerMarkerName), ownerId);

      const workspacePath = paths.resolveWorkspacePath(sessionPath);
      if (!paths.isWithinDirectory(sessionPath, workspacePath)) {
        throw Object.assign(new RangeError('Session workspace is outside its session.'), { code: 'UNSAFE_SESSION_PATH' });
      }
      await fileSystem.createDirectory(paths.resolveWorkspacePath(stagingPath));
      const taskFile = `${sessionId}.task.json`;
      const taskPath = paths.resolveSessionFilePath(stagingPath, taskFile);
      if (!paths.isWithinDirectory(stagingPath, taskPath)) {
        throw Object.assign(new RangeError('Session task path is outside its staging directory.'), { code: 'UNSAFE_SESSION_PATH' });
      }
      let task = createSessionTaskTemplate({
        sessionId,
        workspaceDirectory: 'workspace',
        roleContracts,
        locale,
      });
      const timestampText = timestamp.toISOString();
      const seed = await initializeSession({ sessionId, timestampText, task, stagingPath,
        stagingWorkspacePath: paths.resolveWorkspacePath(stagingPath), finalWorkspacePath: workspacePath });
      if (!seed || typeof seed !== 'object' || Array.isArray(seed)) throw new TypeError('Session initializer returned an invalid seed.');
      if (seed.task !== undefined) task = seed.task;
      if (task === null || typeof task !== 'object' || Array.isArray(task)
          || task.name !== sessionId || typeof task.working_directory !== 'string') {
        throw Object.assign(new Error('Initialized Session task is invalid.'), { code: 'SESSION_TASK_INVALID' });
      }
      if (seed.state !== undefined && seed.state !== null) {
        await fileSystem.writeJsonAtomically(paths.resolveSessionFilePath(stagingPath, 'state.json'), seed.state);
      }
      if (seed.conversation !== undefined) {
        await fileSystem.writeJsonAtomically(paths.resolveSessionFilePath(stagingPath, 'conversation.json'), seed.conversation);
      }
      const metadata = {
        schema_version: 1,
        artifact_type: 'session',
        id: sessionId,
        title,
        title_generated: false,
        title_source: 'pending',
        created_at: timestampText,
        updated_at: timestampText,
        task_file: taskFile,
        pinned: false,
        archived: false,
        unread: false,
        tags: [],
        status: '',
        priority: '',
        ...(seed.metadata ?? {}),
      };
      await fileSystem.writeJsonAtomically(taskPath, task);
      await fileSystem.writeJsonAtomically(paths.resolveSessionFilePath(stagingPath, 'session.json'), metadata);
      await fileSystem.renameDirectory(stagingPath, sessionPath);
      sessionCommitted = true;
      try {
        await fileSystem.deleteFile(paths.resolveSessionFilePath(sessionPath, ownerMarkerName));
      } catch (warning) {
        onCleanupWarning({ sessionId, warning });
      }
      return normalizeSessionMetadata(metadata, sessionId, paths.pathApi);
    } catch (error) {
      if (stagingCreated && !sessionCommitted) {
        try {
          await fileSystem.removeOwnedDirectory(sessionsRoot, stagingPath, ownerMarkerName, ownerId);
        } catch (cleanupError) {
          onCleanupWarning({ sessionId, stagingPath, warning: cleanupError });
          throw new AggregateError([error, cleanupError], 'Session creation failed and staging cleanup needs attention.');
        }
      }
      throw error;
    }
  }

  function createSession(projectName, title = 'New session', initialData) {
    let seed = {};
    if (initialData !== undefined) {
      if (initialData === null || typeof initialData !== 'object' || Array.isArray(initialData)
          || Object.keys(initialData).some((key) => !['conversation', 'metadata'].includes(key))
          || initialData.conversation === null || typeof initialData.conversation !== 'object') {
        throw Object.assign(new TypeError('Session initial data is invalid.'), { code: 'SESSION_INITIAL_DATA_INVALID' });
      }
      seed = { conversation: validateConversation(initialData.conversation),
        ...(Object.hasOwn(initialData, 'metadata') ? { metadata: validateImportedSessionMetadata(initialData.metadata) } : {}) };
    }
    const result = createQueue.then(() => withProjectMutationLock(
      () => createSessionExclusive(projectName, title, async () => structuredClone(seed))));
    createQueue = result.catch(() => undefined);
    return result;
  }

  async function resolveBranchSource(projectName, sourceSessionId, { sessionExecutionLockHeld = false } = {}) {
    if (typeof fileSystem.inspectPath !== 'function') throw new TypeError('Session branch requires path inspection.');
    const project = await resolveExistingProject(projectName);
    if (typeof sourceSessionId !== 'string' || !sessionIdPattern.test(sourceSessionId)) {
      throw Object.assign(new TypeError('Source session ID is invalid.'), { code: 'SESSION_ID_INVALID' });
    }
    const sessionsRoot = paths.resolveSessionRoot(project.path);
    const sessionEntries = await fileSystem.listDirectories(sessionsRoot);
    const found = sessionEntries.find((entry) => entry.name === sourceSessionId && entry.isDirectory && !entry.isSymbolicLink);
    if (!found) throw Object.assign(new Error('Source session does not exist.'), { code: 'SESSION_NOT_FOUND' });
    const sessionPath = paths.resolveSessionPath(sessionsRoot, sourceSessionId);
    if (!paths.isWithinDirectory(sessionsRoot, sessionPath)) throw Object.assign(new Error('Source session path is unsafe.'), { code: 'UNSAFE_SESSION_PATH' });
    const sessionInfo = await fileSystem.inspectPath(sessionPath);
    if (!sessionInfo?.isDirectory || sessionInfo.isSymbolicLink) throw Object.assign(new Error('Source session is unsafe.'), { code: 'UNSAFE_SESSION' });
    const metadataPath = paths.resolveSessionFilePath(sessionPath, 'session.json');
    const metadata = await fileSystem.readJson(metadataPath);
    if (metadata?.artifact_type !== 'session' || metadata.id !== sourceSessionId
        || typeof metadata.task_file !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9_.-]{0,159}\.task\.json$/i.test(metadata.task_file)) {
      throw Object.assign(new Error('Source session metadata is invalid.'), { code: 'SESSION_METADATA_INVALID' });
    }
    for (const journal of ['request-transaction.json', 'run-changes.json', '.ataraxia-run.lock']) {
      const journalPath = paths.resolveSessionFilePath(sessionPath, journal);
      const info = await fileSystem.inspectPath(journalPath);
      if (info && journal === '.ataraxia-run.lock' && sessionExecutionLockHeld
          && info.isDirectory && !info.isSymbolicLink && typeof fileSystem.listEntries === 'function'
          && (await fileSystem.listEntries(journalPath)).length === 0) continue;
      if (info) {
        throw Object.assign(new Error(`Cannot branch a session with active activity: ${journal}`), { code: 'SESSION_ACTIVITY_ACTIVE' });
      }
    }
    const taskPath = paths.resolveSessionFilePath(sessionPath, metadata.task_file);
    const conversationPath = paths.resolveSessionFilePath(sessionPath, 'conversation.json');
    const workspacePath = paths.resolveWorkspacePath(sessionPath);
    const storedTask = await fileSystem.readJson(taskPath);
    const legacyWorkspace = paths.normalizeLegacySessionWorkspace(storedTask?.working_directory, sourceSessionId);
    const task = legacyWorkspace ? { ...storedTask, working_directory: legacyWorkspace } : storedTask;
    const conversation = validateConversation(await fileSystem.readJson(conversationPath));
    if (task?.name !== sourceSessionId || typeof task.working_directory !== 'string'
        || !paths.isWithinDirectory(sessionPath, workspacePath)
        || (task.working_directory !== 'workspace' && !paths.pathsEqual(task.working_directory, workspacePath))) {
      throw Object.assign(new Error('Source task does not target its own workspace.'), { code: 'SESSION_WORKSPACE_INVALID' });
    }
    const workspaceInfo = await fileSystem.inspectPath?.(workspacePath);
    if (workspaceInfo && (!workspaceInfo.isDirectory || workspaceInfo.isSymbolicLink)) {
      throw Object.assign(new Error('Source workspace is unsafe.'), { code: 'UNSAFE_WORKSPACE' });
    }
    return { project, sessionPath, metadata, task, conversation, workspacePath };
  }

  async function collectWorkspaceFiles(workspacePath) {
    if (typeof fileSystem.listEntries !== 'function' || typeof paths.resolveWorkspaceFilePath !== 'function') {
      throw new TypeError('Session branch requires safe workspace enumeration ports.');
    }
    const files = [];
    const portablePaths = new Set();
    let totalBytes = 0;
    const pending = [{ directory: workspacePath, relative: '' }];
    while (pending.length > 0) {
      const current = pending.pop();
      for (const entry of await fileSystem.listEntries(current.directory)) {
        if (entry.isSymbolicLink || (!entry.isDirectory && !entry.isFile)) {
          throw Object.assign(new Error('Session branch refuses links and non-regular workspace entries.'), { code: 'UNSAFE_WORKSPACE' });
        }
        const relativePath = current.relative ? `${current.relative}/${entry.name}` : entry.name;
        const entryPath = paths.resolveWorkspaceFilePath(current.directory, entry.name);
        if (!paths.isWithinDirectory(current.directory, entryPath)) throw Object.assign(new Error('Workspace entry escaped its directory.'), { code: 'UNSAFE_WORKSPACE_PATH' });
        if (entry.isDirectory) pending.push({ directory: entryPath, relative: relativePath });
        else {
          if (!Number.isSafeInteger(entry.size) || entry.size < 0) throw Object.assign(new Error('Workspace file size is invalid.'), { code: 'UNSAFE_WORKSPACE' });
          const portableKey = relativePath.normalize('NFC').toLocaleLowerCase('en-US');
          if (portablePaths.has(portableKey)) throw Object.assign(new Error('Workspace paths collide on a case-insensitive filesystem.'), { code: 'SNAPSHOT_PATH_DUPLICATE' });
          portablePaths.add(portableKey);
          totalBytes += entry.size;
          if (!Number.isSafeInteger(totalBytes) || totalBytes > 536_870_912) throw new RangeError('Session branch workspace exceeds the byte limit.');
          files.push({ source_path: entryPath, relative_path: relativePath, byte_length: entry.size });
        }
        if (files.length + pending.length > 10_000) throw new RangeError('Session branch workspace exceeds the file-count limit.');
      }
    }
    return files.sort((left, right) => left.relative_path < right.relative_path ? -1 : left.relative_path > right.relative_path ? 1 : 0);
  }

  async function createSessionBranchExclusive(projectName, sourceSessionId, entryIndex, branchId) {
      const source = await resolveBranchSource(projectName, sourceSessionId, { sessionExecutionLockHeld: true });
      const branchedConversation = createConversationBranch(source.conversation, entryIndex, branchId,
        normalizeTimestamp(now()).toISOString(), { createId });
      const selectedQuery = branchedConversation.entries[entryIndex];
      let selectedTask = source.task;
      let selectedState = null;
      let workspaceFiles;
      let snapshot = null;
      const snapshotCandidateId = source.conversation.entries[entryIndex]?.active_candidate_id ?? '';
      if (typeof snapshotStore?.getTurnSnapshot === 'function') {
        snapshot = await snapshotStore.getTurnSnapshot({ sessionPath: source.sessionPath, queryEntryIndex: entryIndex,
          stage: 'completed', candidateId: snapshotCandidateId });
      }
      const latestQueryIndex = source.conversation.entries.reduce((latest, entry, index) => entry.kind === 'user_query' ? index : latest, -1);
      if (!snapshot && entryIndex !== latestQueryIndex) {
        throw Object.assign(new Error('Cannot branch from an older request without a verified completed snapshot.'), { code: 'SNAPSHOT_NOT_FOUND' });
      }
      if (snapshot) {
        selectedTask = await fileSystem.readJson(snapshot.task_path);
        selectedState = snapshot.state_path ? await fileSystem.readJson(snapshot.state_path) : null;
        workspaceFiles = snapshot.workspace_files;
        if (selectedTask?.goal !== selectedQuery.body) {
          throw Object.assign(new Error('Selected request does not match the task state stored in its snapshot.'), { code: 'SNAPSHOT_QUERY_MISMATCH' });
        }
      } else {
        selectedState = await fileSystem.readJson(paths.resolveSessionFilePath(source.sessionPath, 'state.json')).catch((error) => {
          if (error?.code === 'ENOENT') return null;
          throw error;
        });
        workspaceFiles = await collectWorkspaceFiles(source.workspacePath);
        if (selectedTask.goal !== selectedQuery.body) {
          throw Object.assign(new Error('Selected request does not match the current task state.'), { code: 'SNAPSHOT_QUERY_MISMATCH' });
        }
      }
      if (!selectedTask || !Array.isArray(selectedTask.roles) || !Array.isArray(selectedTask.workflow?.stages)) {
        throw Object.assign(new Error('Selected branch task structure is invalid.'), { code: 'SESSION_TASK_INVALID' });
      }
      if (selectedState !== null && (selectedState === undefined || typeof selectedState !== 'object'
          || !Number.isSafeInteger(selectedState.cycle) || selectedState.cycle < 0
          || typeof selectedState.phase !== 'string' || !Array.isArray(selectedState.history)
          || selectedState.results === null || typeof selectedState.results !== 'object' || Array.isArray(selectedState.results))) {
        throw Object.assign(new Error('Selected branch workflow state is invalid.'), { code: 'SESSION_STATE_INVALID' });
      }
      if (typeof fileSystem.copyFileAtomically !== 'function') throw new TypeError('Session branch requires atomic file copy support.');
      const titleBase = typeof source.metadata.title === 'string' && source.metadata.title.trim() ? source.metadata.title : 'Session';
      let branchTitle = `Branch: ${titleBase}`;
      if (branchTitle.length > 64) branchTitle = branchTitle.slice(0, 64).trimEnd();
      return createSessionExclusive(projectName, branchTitle, async ({ sessionId, stagingPath, stagingWorkspacePath, finalWorkspacePath, task }) => {
        const branchTask = structuredClone(selectedTask);
        branchTask.name = sessionId;
        branchTask.working_directory = 'workspace';
        for (const file of workspaceFiles) {
          const destination = paths.resolveWorkspaceFilePath(stagingWorkspacePath, file.relative_path);
          if (!paths.isWithinDirectory(stagingWorkspacePath, destination)) throw Object.assign(new Error('Branch file escaped its workspace.'), { code: 'UNSAFE_WORKSPACE_PATH' });
          const copied = await fileSystem.copyFileAtomically(file.source_path, destination, { maxBytes: file.byte_length ?? 536_870_912 });
          if (file.sha256 && (copied?.sha256 !== file.sha256 || copied?.byteLength !== file.byte_length)) {
            throw Object.assign(new Error('Branch workspace copy failed snapshot verification.'), { code: 'SNAPSHOT_BLOB_INVALID' });
          }
        }
      const metadataSeed = { parent_session_id: sourceSessionId, branch_id: branchId, fork_entry_index: entryIndex,
          tags: Array.isArray(source.metadata.tags) ? [...source.metadata.tags] : [],
          status: typeof source.metadata.status === 'string' ? source.metadata.status : '',
          priority: typeof source.metadata.priority === 'string' ? source.metadata.priority : '' };
        if (snapshot) {
          const manifest = snapshot.manifest;
          Object.assign(metadataSeed, {
            common_prompt: manifest.session_common_prompt,
            project_common_prompt_snapshot: manifest.project_common_prompt,
            prompt_components: manifest.session_prompt_components,
            ...(manifest.session_rag_settings != null ? { rag_settings: structuredClone(manifest.session_rag_settings) } : {}),
            project_prompt_components_snapshot: manifest.project_prompt_components,
            knowledge_evidence_query_sha256: manifest.knowledge_evidence_query_sha256,
            knowledge_evidence_snapshot: manifest.knowledge_evidence_snapshot,
          });
          if (manifest.roleplay_selection) metadataSeed.roleplay_selection = structuredClone(manifest.roleplay_selection);
          const snapshotProfileId = manifest.active_agent_profile_id || manifest.project_agent_profile_id;
          const snapshotProfile = manifest.active_agent_profile_id
            ? manifest.agent_profile_snapshot : manifest.project_agent_profile_snapshot;
          if (snapshotProfileId) Object.assign(metadataSeed, {
            active_agent_profile_id: snapshotProfileId, agent_profile_snapshot: snapshotProfile,
          });
          if (manifest.active_parameter_preset_id) Object.assign(metadataSeed, {
            active_parameter_preset_id: manifest.active_parameter_preset_id, parameter_preset_snapshot: manifest.parameter_preset_snapshot,
          });
        } else {
          for (const key of ['common_prompt', 'project_common_prompt_snapshot', 'prompt_components',
            'project_prompt_components_snapshot', 'knowledge_evidence_query_sha256', 'knowledge_evidence_snapshot',
            'active_agent_profile_id', 'agent_profile_snapshot', 'active_parameter_preset_id', 'parameter_preset_snapshot', 'rag_settings', 'roleplay_selection']) {
            if (Object.hasOwn(source.metadata, key)) metadataSeed[key] = structuredClone(source.metadata[key]);
          }
        }
        return { task: { ...task, ...branchTask }, state: selectedState ?? undefined,
          conversation: branchedConversation, metadata: metadataSeed };
      });
  }

  async function resolveSessionMetadata(projectName, sessionId) {
    const project = await resolveExistingProject(projectName);
    if (typeof sessionId !== 'string' || !sessionIdPattern.test(sessionId)) {
      throw Object.assign(new TypeError('Invalid session ID.'), { code: 'SESSION_ID_INVALID' });
    }
    const sessionsRoot = paths.resolveSessionRoot(project.path);
    const sessionPath = paths.resolveSessionPath(sessionsRoot, sessionId);
    const metadataPath = paths.resolveSessionFilePath(sessionPath, 'session.json');
    if (!paths.isWithinDirectory(project.path, sessionsRoot) || !paths.isWithinDirectory(sessionsRoot, sessionPath)
        || !paths.isWithinDirectory(sessionPath, metadataPath)) {
      throw Object.assign(new RangeError('Session metadata path is outside its project.'), { code: 'UNSAFE_SESSION_PATH' });
    }
    const metadata = await fileSystem.readJson(metadataPath);
    if (metadata?.artifact_type !== 'session' || metadata.id !== sessionId) {
      throw Object.assign(new TypeError('Session metadata is invalid.'), { code: 'SESSION_METADATA_INVALID' });
    }
    return { metadataPath, metadata, sessionPath };
  }

  async function getSessionNamingState(projectName, sessionId) {
    const { metadata } = await resolveSessionMetadata(projectName, sessionId);
    return { title_generated: metadata.title_generated === true };
  }

  function setGeneratedSessionTitle(projectName, sessionId, title) {
    return enqueueMetadataMutation(async () => {
      const normalized = typeof title === 'string' ? title.replace(/\s+/gu, ' ').trim() : '';
      if (!normalized || normalized.length > 48 || /[\u0000-\u001f\u007f]/u.test(normalized)) {
        throw Object.assign(new TypeError('Generated Session title must contain 1 to 48 printable characters.'), {
          code: 'SESSION_TITLE_INVALID',
        });
      }
      const { metadata, metadataPath } = await resolveSessionMetadata(projectName, sessionId);
      if (metadata.title_generated === true) return false;
      const updated = { ...metadata, title: normalized, title_generated: true, title_source: 'agent', updated_at: normalizeTimestamp(now()).toISOString() };
      await fileSystem.writeJsonAtomically(metadataPath, updated);
      return true;
    });
  }

  function renameSession(projectName, sessionId, title) {
    return enqueueIdleSessionMutation(projectName, sessionId, async () => {
      const normalized = typeof title === 'string' ? title.replace(/\s+/gu, ' ').trim() : '';
      if (!normalized || normalized.length > 64 || /[\u0000-\u001f\u007f]/u.test(normalized)) {
        throw Object.assign(new TypeError('Session title must contain 1 to 64 printable characters.'), { code: 'SESSION_TITLE_INVALID' });
      }
      const { metadata, metadataPath } = await resolveSessionMetadata(projectName, sessionId);
      const updated = { ...metadata, title: normalized, title_generated: true, title_source: 'user',
        updated_at: normalizeTimestamp(now()).toISOString() };
      await fileSystem.writeJsonAtomically(metadataPath, updated);
      return normalizeSessionMetadata(updated, sessionId, paths.pathApi);
    });
  }

  function deleteSession(projectName, sessionId) {
    return enqueueMetadataMutation(async () => {
      const activeKey = `${String(projectName).toLowerCase()}\0${sessionId}`;
      if (activeSessionRegistry.has(activeKey)) {
        throw Object.assign(new Error('Cannot delete a session while its workflow is active.'), { code: 'SESSION_ACTIVITY_ACTIVE' });
      }
      activeSessionRegistry.add(activeKey);
      let release;
      try {
        const { sessionPath } = await resolveSessionMetadata(projectName, sessionId);
        try { release = await acquireSessionExecutionLock({ projectName, sessionId }); }
        catch (error) {
          if (error?.code === 'WORKFLOW_ALREADY_RUNNING') {
            throw Object.assign(new Error('Cannot delete a session while its workflow is active.'), { code: 'SESSION_ACTIVITY_ACTIVE' });
          }
          throw error;
        }
        if (typeof release !== 'function') throw new TypeError('Session execution lock must return a release function.');
        const project = await resolveExistingProject(projectName);
        const sessionsRoot = paths.resolveSessionRoot(project.path);
        if (!paths.isWithinDirectory(project.path, sessionsRoot) || !paths.isWithinDirectory(sessionsRoot, sessionPath)) {
          throw Object.assign(new RangeError('Session deletion target is outside its sessions directory.'), { code: 'UNSAFE_SESSION_PATH' });
        }
        await fileSystem.removeSessionDirectory(sessionsRoot, sessionPath, { sessionExecutionLockHeld: true });
        return { id: sessionId };
      } finally {
        try { if (typeof release === 'function') await release(); }
        finally { activeSessionRegistry.delete(activeKey); }
      }
    });
  }

  async function resolveSessionSummaryPath(projectName, sessionId) {
    const resolved = await resolveSessionMetadata(projectName, sessionId);
    const summaryPath = paths.resolveSessionFilePath(resolved.sessionPath, 'summary.json');
    if (!paths.isWithinDirectory(resolved.sessionPath, summaryPath)) {
      throw Object.assign(new RangeError('Session summary path is outside its session.'), { code: 'UNSAFE_SESSION_PATH' });
    }
    return summaryPath;
  }

  async function getSessionSummary(projectName, sessionId) {
    const summaryPath = await resolveSessionSummaryPath(projectName, sessionId);
    const info = await fileSystem.inspectPath?.(summaryPath);
    if (info === null) return createEmptySessionSummary();
    if (info && (!info.isFile || info.isSymbolicLink || info.size > 1_048_576)) {
      throw Object.assign(new TypeError('Session summary store is not a bounded regular file.'), { code: 'SESSION_SUMMARY_STORE_INVALID' });
    }
    let value;
    try { value = await fileSystem.readJson(summaryPath); }
    catch (error) { if (error?.code === 'ENOENT') return createEmptySessionSummary(); throw error; }
    return validateSessionSummary(value);
  }

  function mutateSessionSummary(projectName, sessionId, mutate) {
    return enqueueIdleSessionMutation(projectName, sessionId, async () => {
        const summaryPath = await resolveSessionSummaryPath(projectName, sessionId);
        const info = await fileSystem.inspectPath?.(summaryPath);
        if (info && (!info.isFile || info.isSymbolicLink || info.size > 1_048_576)) {
          throw Object.assign(new TypeError('Session summary store is not a bounded regular file.'), { code: 'SESSION_SUMMARY_STORE_INVALID' });
        }
        let current;
        try { current = validateSessionSummary(await fileSystem.readJson(summaryPath)); }
        catch (error) { if (error?.code === 'ENOENT') current = createEmptySessionSummary(); else throw error; }
        const updated = mutate(current, now().toISOString());
        await fileSystem.writeJsonAtomically(summaryPath, updated);
        return validateSessionSummary(updated);
    });
  }

  function setSessionSummary(projectName, sessionId, summary) {
    return mutateSessionSummary(projectName, sessionId, (current, timestamp) => saveSessionSummary(current, summary, timestamp));
  }

  function restorePreviousSessionSummary(projectName, sessionId) {
    return mutateSessionSummary(projectName, sessionId,
      (current, timestamp) => restorePreviousSummaryState(current, timestamp));
  }

  async function getPromptVersionMetadata(projectName, sessionId) {
    const { metadata } = await resolveSessionMetadata(projectName, sessionId);
    return structuredClone(metadata);
  }

  function mutatePromptVersionMetadata(projectName, sessionId, mutate, { workflow = false } = {}) {
    if (typeof mutate !== 'function') throw new TypeError('Prompt version mutation must be a function.');
    const operation = async () => {
        const { metadata, metadataPath } = await resolveSessionMetadata(projectName, sessionId);
        const updated = await mutate(structuredClone(metadata));
        if (!updated || typeof updated !== 'object' || Array.isArray(updated)) throw new TypeError('Prompt version metadata mutation returned an invalid object.');
        await fileSystem.writeJsonAtomically(metadataPath, updated);
        return structuredClone(updated);
    };
    return workflow ? enqueueMetadataMutation(operation) : enqueueIdleSessionMutation(projectName, sessionId, operation);
  }

  function setKnowledgeEvidence(projectName, sessionId, input) {
    if (!input || typeof input !== 'object' || Array.isArray(input)
        || typeof input.knowledge_evidence_query_sha256 !== 'string'
        || !/^[0-9a-f]{64}$/u.test(input.knowledge_evidence_query_sha256)
        || !Array.isArray(input.knowledge_evidence_snapshot) || input.knowledge_evidence_snapshot.length > 8) {
      throw Object.assign(new TypeError('Knowledge evidence snapshot is invalid.'), { code: 'KNOWLEDGE_EVIDENCE_INVALID' });
    }
    const snapshot = structuredClone(input.knowledge_evidence_snapshot);
    if (utf8ByteLength(JSON.stringify(snapshot)) > 32_768) {
      throw Object.assign(new RangeError('Knowledge evidence snapshot exceeds 32 KiB.'), { code: 'KNOWLEDGE_EVIDENCE_INVALID' });
    }
    return enqueueMetadataMutation(async () => {
      const { metadata, metadataPath } = await resolveSessionMetadata(projectName, sessionId);
      const updated = { ...metadata, knowledge_evidence_query_sha256: input.knowledge_evidence_query_sha256,
        knowledge_evidence_snapshot: snapshot };
      await fileSystem.writeJsonAtomically(metadataPath, updated);
      return structuredClone(updated);
    });
  }

  async function getSessionPromptComponents(projectName, sessionId) {
    const { metadata } = await resolveSessionMetadata(projectName, sessionId);
    if (!Object.hasOwn(metadata, 'prompt_components')) return [];
    if (!Array.isArray(metadata.prompt_components)) {
      throw Object.assign(new TypeError('Session prompt components are invalid.'), { code: 'SESSION_PROMPT_COMPONENTS_INVALID' });
    }
    return structuredClone(metadata.prompt_components);
  }

  function setSessionPromptComponents(projectName, sessionId, components, availableRoleIds) {
    const validated = validatePromptComponents(components, availableRoleIds);
    return enqueueIdleSessionMutation(projectName, sessionId, async () => {
      const { metadata, metadataPath } = await resolveSessionMetadata(projectName, sessionId);
      await fileSystem.writeJsonAtomically(metadataPath, { ...metadata, prompt_components: validated });
      return { component_count: validated.length };
    });
  }

  function setSessionTags(projectName, sessionId, input) {
    const tags = normalizeSessionTags(input);
    return mutatePromptVersionMetadata(projectName, sessionId, (metadata) => ({
      ...metadata, tags: [...tags], updated_at: now().toISOString(),
    }));
  }

  function setSessionStatus(projectName, sessionId, value) {
    const status = normalizeSessionStatus(value);
    return mutatePromptVersionMetadata(projectName, sessionId, (metadata) => ({ ...metadata, status }));
  }

  function setSessionPriority(projectName, sessionId, value) {
    const priority = normalizeSessionPriority(value);
    return mutatePromptVersionMetadata(projectName, sessionId, (metadata) => ({ ...metadata, priority }));
  }

  function setSessionFlag(projectName, sessionId, field, value) {
    return Promise.resolve().then(() => normalizeSessionFlag(field, value)).then((normalized) =>
      mutatePromptVersionMetadata(projectName, sessionId, (metadata) => ({ ...metadata, [field]: normalized })));
  }

  function setSessionPinned(projectName, sessionId, value) {
    return setSessionFlag(projectName, sessionId, 'pinned', value);
  }

  function setSessionArchived(projectName, sessionId, value) {
    return setSessionFlag(projectName, sessionId, 'archived', value);
  }

  function setSessionUnread(projectName, sessionId, value) {
    return setSessionFlag(projectName, sessionId, 'unread', value);
  }

  function restoreSessionClassification(projectName, sessionId, change) {
    return mutatePromptVersionMetadata(projectName, sessionId, metadata => {
      const restored = restoreClassification(metadata, change);
      return change.field === 'tags' ? { ...restored, updated_at: now().toISOString() } : restored;
    });
  }

  async function getAgentProfileSelection(projectName, sessionId) {
    const { metadata } = await resolveSessionMetadata(projectName, sessionId);
    return {
      ...(Object.hasOwn(metadata, 'active_agent_profile_id')
        ? { active_agent_profile_id: metadata.active_agent_profile_id } : {}),
      ...(Object.hasOwn(metadata, 'agent_profile_snapshot')
        ? { agent_profile_snapshot: structuredClone(metadata.agent_profile_snapshot) } : {}),
    };
  }

  async function getSessionRagSettings(projectName, sessionId) {
    const { metadata } = await resolveSessionMetadata(projectName, sessionId);
    return structuredClone(metadata.rag_settings ?? null);
  }

  async function getSessionRoleplaySelection(projectName, sessionId) {
    const { metadata } = await resolveSessionMetadata(projectName, sessionId);
    return structuredClone(metadata.roleplay_selection ?? { persona: '', character: '' });
  }

  async function getSessionStructuredState(projectName, sessionId) {
    const { metadata } = await resolveSessionMetadata(projectName, sessionId);
    return structuredClone(metadata.structured_state ?? null);
  }

  async function getSessionGoal(projectName, sessionId) {
    const { metadata } = await resolveSessionMetadata(projectName, sessionId);
    return structuredClone(metadata.session_goal ?? null);
  }

  async function getSessionGoalControl(projectName, sessionId) {
    const { metadata } = await resolveSessionMetadata(projectName, sessionId);
    const goal = structuredClone(metadata.session_goal ?? null);
    return { goal, control: structuredClone(goal?.progress?.goal_control ?? null) };
  }

  function mutateSessionGoalControl(projectName, sessionId, mutate, { workflow = false } = {}) {
    if (typeof mutate !== 'function') throw new TypeError('Session goal control mutation must be a function.');
    const operation = async () => {
      const { metadata, metadataPath } = await resolveSessionMetadata(projectName, sessionId);
      const goal = structuredClone(metadata.session_goal ?? null);
      if (!goal?.goal) throw Object.assign(new Error('A session goal is required.'), { code: 'SESSION_GOAL_REQUIRED' });
      const result = mutate({ goal, control: structuredClone(goal.progress?.goal_control ?? null) });
      if (!result?.control || typeof result.control !== 'object') throw new TypeError('Invalid session goal control mutation.');
      const updated = validateSessionGoalState({ ...goal, progress: { ...(goal.progress ?? {}), goal_control: result.control } });
      await fileSystem.writeJsonAtomically(metadataPath, { ...metadata, session_goal: updated });
      return structuredClone(result.control);
    };
    return workflow ? enqueueMetadataMutation(operation) : enqueueIdleSessionMutation(projectName, sessionId, operation);
  }

  function mutateSessionGoal(projectName, sessionId, mutate, { workflow = false } = {}) {
    if (typeof mutate !== 'function') throw new TypeError('Session goal mutation must be a function.');
    const operation = async () => {
      const { metadata, metadataPath } = await resolveSessionMetadata(projectName, sessionId);
      const result = mutate(structuredClone(metadata.session_goal ?? null));
      if (!result?.state || typeof result.state !== 'object') throw new TypeError('Invalid session goal mutation.');
      await fileSystem.writeJsonAtomically(metadataPath, { ...metadata, session_goal: structuredClone(result.state) });
      return structuredClone(result.state);
    };
    return workflow ? enqueueMetadataMutation(operation) : enqueueIdleSessionMutation(projectName, sessionId, operation);
  }

  function mutateSessionStructuredState(projectName, sessionId, mutate, { workflow = false } = {}) {
    if (typeof mutate !== 'function') throw new TypeError('Structured state mutation must be a function.');
    const operation = async () => {
      const { metadata, metadataPath } = await resolveSessionMetadata(projectName, sessionId);
      const result = mutate(structuredClone(metadata.structured_state ?? null), metadata.structured_state_receipt);
      if (!result?.state || typeof result.state !== 'object') throw new TypeError('Invalid structured state mutation.');
      const updated = { ...metadata, structured_state: structuredClone(result.state) };
      if (result.receipt !== undefined) updated.structured_state_receipt = result.receipt;
      await fileSystem.writeJsonAtomically(metadataPath, updated);
      return structuredClone(result.state);
    };
    return workflow ? enqueueMetadataMutation(operation) : enqueueIdleSessionMutation(projectName, sessionId, operation);
  }

  function setSessionRoleplaySelection(projectName, sessionId, selection, { workflow = false } = {}) {
    const operation = async () => {
      const { metadata, metadataPath } = await resolveSessionMetadata(projectName, sessionId);
      await fileSystem.writeJsonAtomically(metadataPath, { ...metadata, roleplay_selection: structuredClone(selection) });
      return structuredClone(selection);
    };
    return workflow ? enqueueMetadataMutation(operation) : enqueueIdleSessionMutation(projectName, sessionId, operation);
  }

  function setSessionRagSettings(projectName, sessionId, ragSettings) {
    return enqueueIdleSessionMutation(projectName, sessionId, async () => {
      const { metadata, metadataPath } = await resolveSessionMetadata(projectName, sessionId);
      const updated = { ...metadata };
      if (ragSettings == null) delete updated.rag_settings;
      else updated.rag_settings = structuredClone(ragSettings);
      await fileSystem.writeJsonAtomically(metadataPath, updated);
    });
  }

  function setAgentProfileSelection(projectName, sessionId, profile) {
    if (profile !== null && profile !== undefined) validateAgentProfile(profile);
    return enqueueIdleSessionMutation(projectName, sessionId, async () => {
      const { metadata, metadataPath } = await resolveSessionMetadata(projectName, sessionId);
      const updated = profile === undefined
        ? (() => { const inherited = { ...metadata }; delete inherited.active_agent_profile_id; delete inherited.agent_profile_snapshot; return inherited; })()
        : profile === null ? { ...metadata, active_agent_profile_id: '', agent_profile_snapshot: null }
          : { ...metadata, active_agent_profile_id: profile.id, agent_profile_snapshot: validateAgentProfile(profile) };
      await fileSystem.writeJsonAtomically(metadataPath, updated);
      return { active_agent_profile_id: updated.active_agent_profile_id, agent_profile_snapshot: updated.agent_profile_snapshot };
    });
  }

  async function getModelParameterPresetSelection(projectName, sessionId) {
    const { metadata } = await resolveSessionMetadata(projectName, sessionId);
    return readSessionModelParameterPreset(metadata, { validateParameters: validateParameterPreset });
  }

  function setModelParameterPresetSelection(projectName, sessionId, preset) {
    return enqueueIdleSessionMutation(projectName, sessionId, async () => {
        const { metadata, metadataPath } = await resolveSessionMetadata(projectName, sessionId);
        const updated = setSessionModelParameterPreset(metadata, preset, { validateParameters: validateParameterPreset });
        await fileSystem.writeJsonAtomically(metadataPath, updated);
        return preset === null || preset === undefined ? null : structuredClone(updated.parameter_preset_snapshot);
    });
  }

  async function getPromptComponentRoleIds(projectName, scope, sessionId = '') {
    if (!['project', 'session'].includes(scope)) {
      throw Object.assign(new TypeError('Prompt component role lookup scope is invalid.'), { code: 'PROMPT_PRESET_TARGET_INVALID' });
    }
    const roleIds = new Map();
    const systemManaged = new Set(['core', 'router', 'context_compressor', 'session_namer']);
    const addRoles = (roles) => {
      if (!Array.isArray(roles)) return;
      for (const role of roles) {
        const id = role?.id;
        if (typeof id === 'string' && /^[A-Za-z][A-Za-z0-9._-]{0,63}$/u.test(id)
            && !systemManaged.has(id.toLowerCase())) roleIds.set(id.toLowerCase(), id);
      }
    };
    if (Array.isArray(roleContracts.generic_agent?.roles)) addRoles(resolveConfiguredTaskRoles(roleContracts));

    const project = await resolveExistingProject(projectName);
    const sessionsRoot = paths.resolveSessionRoot(project.path);
    if (!paths.isWithinDirectory(project.path, sessionsRoot)) {
      throw Object.assign(new RangeError('Session root is outside its project.'), { code: 'UNSAFE_SESSION_PATH' });
    }
    let sessions;
    if (scope === 'session') {
      const { metadata } = await resolveSessionMetadata(projectName, sessionId);
      sessions = [{ id: sessionId, metadata }];
    } else {
      const entries = await fileSystem.listDirectories(sessionsRoot);
      sessions = entries.filter((entry) => entry.isDirectory && !entry.isSymbolicLink && sessionIdPattern.test(entry.name))
        .map((entry) => ({ id: entry.name }));
    }
    for (const session of sessions) {
      try {
        const metadata = session.metadata ?? (await resolveSessionMetadata(projectName, session.id)).metadata;
        const taskFile = metadata.task_file;
        if (typeof taskFile !== 'string' || paths.pathApi.basename(taskFile) !== taskFile
            || !/^[A-Za-z0-9][A-Za-z0-9._-]*\.task\.json$/u.test(taskFile)) {
          throw Object.assign(new TypeError('Session task file name is invalid.'), { code: 'SESSION_METADATA_INVALID' });
        }
        const taskPath = paths.resolveSessionFilePath(paths.resolveSessionPath(sessionsRoot, session.id), taskFile);
        if (!paths.isWithinDirectory(paths.resolveSessionPath(sessionsRoot, session.id), taskPath)) {
          throw Object.assign(new RangeError('Session task path is unsafe.'), { code: 'UNSAFE_SESSION_PATH' });
        }
        const task = await fileSystem.readJson(taskPath);
        addRoles(task.roles);
      } catch (error) {
        if (scope === 'session') throw error;
      }
    }
    return [...roleIds.values()].sort((left, right) => left < right ? -1 : left > right ? 1 : 0);
  }

  function createSessionBranch(projectName, sourceSessionId, entryIndex, branchId) {
    const operation = createQueue.then(async () => {
      const activeKey = `${String(projectName).toLowerCase()}\0${sourceSessionId}`;
      if (activeSessionRegistry.has(activeKey)) {
        throw Object.assign(new Error('Cannot branch a session while its workflow is active.'), { code: 'SESSION_ACTIVITY_ACTIVE' });
      }
      activeSessionRegistry.add(activeKey);
      let release;
      try {
        await resolveSessionMetadata(projectName, sourceSessionId);
        try { release = await acquireSessionExecutionLock({ projectName, sessionId: sourceSessionId }); }
        catch (error) {
          if (error?.code === 'WORKFLOW_ALREADY_RUNNING') {
            throw Object.assign(new Error('Cannot branch a session while its workflow is active.'), { code: 'SESSION_ACTIVITY_ACTIVE' });
          }
          throw error;
        }
        if (typeof release !== 'function') throw new TypeError('Session execution lock must return a release function.');
        return await withProjectMutationLock(() => createSessionBranchExclusive(projectName, sourceSessionId, entryIndex, branchId));
      } finally {
        try { if (typeof release === 'function') await release(); }
        finally { activeSessionRegistry.delete(activeKey); }
      }
    });
    createQueue = operation.catch(() => undefined);
    return operation;
  }

  return Object.freeze({ listSessions, createSession, createSessionBranch, renameSession, deleteSession,
    getSessionNamingState, setGeneratedSessionTitle,
    getPromptComponents: getSessionPromptComponents, setPromptComponents: setSessionPromptComponents,
    getPromptComponentRoleIds, getAgentProfileSelection, setAgentProfileSelection, getSessionRagSettings, setSessionRagSettings,
    getSessionRoleplaySelection, setSessionRoleplaySelection, getSessionStructuredState, mutateSessionStructuredState,
    getSessionGoal, mutateSessionGoal,
    getSessionGoalControl, mutateSessionGoalControl,
    getSessionSummary, setSessionSummary, restorePreviousSessionSummary,
    getPromptVersionMetadata, mutatePromptVersionMetadata, setKnowledgeEvidence, setSessionTags, setSessionStatus, setSessionPriority,
    setSessionPinned, setSessionArchived, setSessionUnread, restoreSessionClassification,
    getModelParameterPresetSelection, setModelParameterPresetSelection });
}
