import {
  createRequestConversation,
  appendAssistantReport,
  appendRefinedCandidate,
  appendComparedCandidate,
  setConversationRequestStatus,
  setConversationTurnStatus,
  setConversationCandidateFavorite,
  selectImportedConversationCandidate,
  selectUncapturedConversationCandidate,
  setConversationCandidateSnapshot,
  setConversationEntryVisibility,
  setConversationUserQuery,
  setConversationAnswer,
  deleteConversationEntry,
  deleteInactiveConversationCandidate,
  validateConversation,
} from '../domain/conversation-model.js';
import { createRequestTransaction } from './request-transaction.js';
import { validateGoalRequestIdentity } from '../domain/goal-conversation-contract.js';

const projectNamePattern = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;
const sessionIdPattern = /^session-[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$/;

export function createConversationStore({ root, fileSystem, paths, now, createId, hashText }) {
  if (typeof root !== 'string' || !root
      || typeof fileSystem?.listDirectories !== 'function'
      || typeof fileSystem?.readJson !== 'function'
      || typeof fileSystem?.writeJsonAtomically !== 'function'
      || typeof paths?.resolveProjectPath !== 'function'
      || typeof paths?.resolveSessionRoot !== 'function'
      || typeof paths?.resolveSessionPath !== 'function'
      || typeof paths?.resolveSessionFilePath !== 'function'
      || typeof paths?.isWithinDirectory !== 'function'
      || typeof now !== 'function' || typeof createId !== 'function') {
    throw new TypeError('Conversation store requires filesystem, path, clock, and ID ports.');
  }

  let mutationQueue = Promise.resolve();

  async function resolveSessionDirectory(projectName, sessionId) {
    if (typeof projectName !== 'string' || !projectNamePattern.test(projectName)) {
      throw Object.assign(new TypeError('Invalid project name.'), { code: 'PROJECT_NAME_INVALID' });
    }
    if (typeof sessionId !== 'string' || !sessionIdPattern.test(sessionId)) {
      throw Object.assign(new TypeError('Invalid session ID.'), { code: 'SESSION_ID_INVALID' });
    }
    const projects = await fileSystem.listDirectories(root);
    const project = projects.find((entry) => entry.isDirectory && !entry.isSymbolicLink
      && projectNamePattern.test(entry.name) && entry.name.toLowerCase() === projectName.toLowerCase());
    if (!project) throw Object.assign(new Error('Project does not exist.'), { code: 'PROJECT_NOT_FOUND' });
    const projectPath = paths.resolveProjectPath(root, project.name);
    if (!paths.isWithinDirectory(root, projectPath)) {
      throw Object.assign(new RangeError('Project path is outside the projects directory.'), { code: 'UNSAFE_PROJECT_PATH' });
    }
    const sessionsRoot = paths.resolveSessionRoot(projectPath);
    if (!paths.isWithinDirectory(projectPath, sessionsRoot)) {
      throw Object.assign(new RangeError('Session root is outside its project.'), { code: 'UNSAFE_SESSION_PATH' });
    }
    const sessions = await fileSystem.listDirectories(sessionsRoot);
    const session = sessions.find((entry) => entry.isDirectory && !entry.isSymbolicLink
      && entry.name === sessionId);
    if (!session) throw Object.assign(new Error('Session does not exist.'), { code: 'SESSION_NOT_FOUND' });
    const sessionPath = paths.resolveSessionPath(sessionsRoot, session.name);
    const conversationPath = paths.resolveSessionFilePath(sessionPath, 'conversation.json');
    if (!paths.isWithinDirectory(sessionsRoot, sessionPath)
        || !paths.isWithinDirectory(sessionPath, conversationPath)) {
      throw Object.assign(new RangeError('Conversation path is outside its session.'), { code: 'UNSAFE_CONVERSATION_PATH' });
    }
    return sessionPath;
  }

  async function resolveConversationPath(projectName, sessionId) {
    return paths.resolveSessionFilePath(await resolveSessionDirectory(projectName, sessionId), 'conversation.json');
  }

  async function resolveRequestPaths(projectName, sessionId) {
    const directory = await resolveSessionDirectory(projectName, sessionId);
    const resolveFile = (name) => {
      const path = paths.resolveSessionFilePath(directory, name);
      if (!paths.isWithinDirectory(directory, path)) throw Object.assign(new Error('Unsafe session path.'), { code: 'UNSAFE_SESSION_PATH' });
      return path;
    };
    const metadata = resolveFile('session.json');
    const session = JSON.parse((await fileSystem.readUtf8Text(metadata, 262_144)).replace(/^\uFEFF/u, ''));
    if (session?.artifact_type !== 'session' || session.id !== sessionId || typeof session.task_file !== 'string'
        || !/^[A-Za-z0-9][A-Za-z0-9_.-]{0,159}\.task\.json$/iu.test(session.task_file)
        || (paths.pathApi?.basename && paths.pathApi.basename(session.task_file) !== session.task_file)) {
      throw Object.assign(new Error('Session metadata or task_file is invalid.'), { code: 'SESSION_METADATA_INVALID' });
    }
    return { session, files: { metadata, task: resolveFile(session.task_file), conversation: resolveFile('conversation.json'),
      journal: resolveFile('request-transaction.json') } };
  }

  function conversationHead(conversation) {
    if (typeof hashText !== 'function') throw new TypeError('Goal requests require a conversation hash port.');
    const digest = hashText(JSON.stringify(conversation));
    if (typeof digest !== 'string' || !/^[0-9a-f]{64}$/u.test(digest)) throw new TypeError('Conversation hash must be SHA-256.');
    return digest;
  }

  async function getConversationHead(projectName, sessionId) {
    return conversationHead(await getConversation(projectName, sessionId));
  }

  function submitRequest(projectName, sessionId, body, options = {}, beforeCommit = async () => {}) {
    return submitRequestInternal(projectName, sessionId, body, options, beforeCommit);
  }

  function submitGoalRequest(projectName, sessionId, body, identity, beforeCommit) {
    const goal = validateGoalRequestIdentity(identity);
    if (typeof beforeCommit !== 'function') throw new TypeError('Goal request requires a dispatch authorization hook.');
    return submitRequestInternal(projectName, sessionId, body, { preserveTaskGoal: true }, beforeCommit, goal);
  }

  function submitRequestInternal(projectName, sessionId, body, options, beforeCommit, goal) {
    const result = mutationQueue.then(async () => {
      if (typeof beforeCommit !== 'function') throw new TypeError('Request snapshot hook must be a function.');
      const { session, files } = await resolveRequestPaths(projectName, sessionId);
      const transaction = createRequestTransaction({ fileSystem });
      if (await fileSystem.inspectPath(files.journal)) {
        await transaction.recover({ sessionId, paths: files });
      }
      const task = JSON.parse((await fileSystem.readUtf8Text(files.task, 4_194_304)).replace(/^\uFEFF/u, ''));
      if (task?.name !== sessionId || typeof task.goal !== 'string') {
        throw Object.assign(new Error('Session task is invalid.'), { code: 'SESSION_TASK_INVALID' });
      }
      const conversationInfo = await fileSystem.inspectPath(files.conversation);
      const current = conversationInfo
        ? validateConversation(JSON.parse((await fileSystem.readUtf8Text(files.conversation, 16_777_216)).replace(/^\uFEFF/u, '')))
        : { schema_version: 1, artifact_type: 'conversation', entries: [] };
      if (goal && conversationHead(current) !== goal.expectedHead) {
        throw Object.assign(new Error('Conversation changed before the goal request could be saved.'), { code: 'GOAL_CONVERSATION_STALE' });
      }
      if (goal && current.entries.some((entry) => entry.entry_id === goal.requestId)) {
        throw Object.assign(new Error('Goal request has already been recorded.'), { code: 'GOAL_REQUEST_DUPLICATE' });
      }
      const latest = current.entries.findLast((entry) => entry.kind === 'user_query');
      if (!options.replaceLatest && latest?.turn_status === 'running') {
        throw Object.assign(new Error('A request is already running for this session.'), { code: 'WORKFLOW_ALREADY_RUNNING' });
      }
      const instant = now();
      const timestamp = instant instanceof Date ? instant.toISOString() : new Date(instant).toISOString();
      let legacyIds = current.entries.filter((entry) => !entry.entry_id).length;
      const requestIdProvider = goal ? () => legacyIds-- > 0 ? createId() : goal.requestId : createId;
      const conversation = createRequestConversation(current, body, timestamp, { ...options, createId: requestIdProvider });
      const requestIndex = conversation.entries.findLastIndex((entry) => entry.kind === 'user_query');
      if (goal) {
        conversation.entries[requestIndex].metadata = { request_origin: 'goal', goal_revision: goal.goalRevision };
        validateConversation(conversation);
      }
      await beforeCommit({ requestId: conversation.entries[requestIndex].entry_id, requestIndex });
      const updatedTask = options.preserveTaskGoal ? task : { ...task, goal: body,
        request_media_paths: structuredClone(options.attachments ?? []),
        request_reference_paths: structuredClone(options.referenceAttachments ?? []),
        request_reference_hashes: structuredClone(options.referenceAttachmentHashes ?? {}),
      };
      await transaction.commit({ sessionId, paths: files, updates: { task: updatedTask,
        metadata: { ...session, updated_at: timestamp }, conversation } });
      return conversation;
    });
    mutationQueue = result.catch(() => undefined);
    return result;
  }

  async function recoverRequestTransaction(projectName, sessionId) {
    const { files } = await resolveRequestPaths(projectName, sessionId);
    return createRequestTransaction({ fileSystem }).recover({ sessionId, paths: files });
  }

  async function readAt(path) {
    try {
      return validateConversation(await fileSystem.readJson(path));
    } catch (error) {
      if (error?.code === 'ENOENT') return { schema_version: 1, artifact_type: 'conversation', entries: [] };
      throw error;
    }
  }

  async function getConversation(projectName, sessionId) {
    return readAt(await resolveConversationPath(projectName, sessionId));
  }

  function restoreConversation(projectName, sessionId, conversation) {
    const result = mutationQueue.then(async () => {
      const conversationPath = await resolveConversationPath(projectName, sessionId);
      const restored = validateConversation(conversation);
      await fileSystem.writeJsonAtomically(conversationPath, restored);
      return restored;
    });
    mutationQueue = result.catch(() => undefined);
    return result;
  }

  function addRequest(projectName, sessionId, body, options = {}) {
    const result = mutationQueue.then(async () => {
      const conversationPath = await resolveConversationPath(projectName, sessionId);
      const current = await readAt(conversationPath);
      const instant = now();
      const timestamp = instant instanceof Date ? instant.toISOString() : new Date(instant).toISOString();
      const updated = createRequestConversation(current, body, timestamp, { ...options, createId });
      await fileSystem.writeJsonAtomically(conversationPath, updated);
      return updated;
    });
    mutationQueue = result.catch(() => undefined);
    return result;
  }

  function updateTurnStatus(projectName, sessionId, entryIndex, status, options = {}) {
    const result = mutationQueue.then(async () => {
      const conversationPath = await resolveConversationPath(projectName, sessionId);
      const current = await readAt(conversationPath);
      const updated = setConversationTurnStatus(current, entryIndex, status, options);
      await fileSystem.writeJsonAtomically(conversationPath, updated);
      return updated;
    });
    mutationQueue = result.catch(() => undefined);
    return result;
  }

  function updateRequestStatus(projectName, sessionId, requestId, status, options = {}) {
    const result = mutationQueue.then(async () => {
      const conversationPath = await resolveConversationPath(projectName, sessionId);
      const current = await readAt(conversationPath);
      const updated = setConversationRequestStatus(current, requestId, status, options);
      await fileSystem.writeJsonAtomically(conversationPath, updated);
      return updated;
    });
    mutationQueue = result.catch(() => undefined);
    return result;
  }

  function setCandidateFavorite(projectName, sessionId, requestId, candidateId, isFavorite) {
    const result = mutationQueue.then(async () => {
      const conversationPath = await resolveConversationPath(projectName, sessionId);
      const current = await readAt(conversationPath);
      const updated = setConversationCandidateFavorite(current, requestId, candidateId, isFavorite);
      await fileSystem.writeJsonAtomically(conversationPath, updated);
      return updated;
    });
    mutationQueue = result.catch(() => undefined);
    return result;
  }

  function setCandidateSnapshot(projectName, sessionId, requestId, candidateId, manifestName, snapshotRevision) {
    const result = mutationQueue.then(async () => {
      const conversationPath = await resolveConversationPath(projectName, sessionId);
      const current = await readAt(conversationPath);
      const updated = setConversationCandidateSnapshot(current, requestId, candidateId, manifestName, snapshotRevision);
      await fileSystem.writeJsonAtomically(conversationPath, updated);
      return updated;
    });
    mutationQueue = result.catch(() => undefined);
    return result;
  }

  function selectImportedCandidate(projectName, sessionId, entryIndex, entryId, expectedBody, candidateId) {
    const result = mutationQueue.then(async () => {
      const conversationPath = await resolveConversationPath(projectName, sessionId);
      const current = await readAt(conversationPath);
      const updated = selectImportedConversationCandidate(current, entryIndex, entryId, expectedBody, candidateId);
      await fileSystem.writeJsonAtomically(conversationPath, updated);
      return updated;
    });
    mutationQueue = result.catch(() => undefined);
    return result;
  }

  function selectUncapturedCandidate(projectName, sessionId, entryIndex, requestId, candidateId) {
    const result = mutationQueue.then(async () => {
      const path = await resolveConversationPath(projectName, sessionId);
      const updated = selectUncapturedConversationCandidate(await readAt(path), entryIndex, requestId, candidateId);
      await fileSystem.writeJsonAtomically(path, updated);
      return updated;
    });
    mutationQueue = result.catch(() => undefined);
    return result;
  }

  function setEntryVisibility(projectName, sessionId, entryIndex, expectedKind, expectedBody, includedInContext) {
    const result = mutationQueue.then(async () => {
      const conversationPath = await resolveConversationPath(projectName, sessionId);
      const current = await readAt(conversationPath);
      const updated = setConversationEntryVisibility(current, entryIndex, expectedKind, expectedBody, includedInContext);
      await fileSystem.writeJsonAtomically(conversationPath, updated);
      return updated;
    });
    mutationQueue = result.catch(() => undefined);
    return result;
  }

  function setUserQuery(projectName, sessionId, entryIndex, expectedBody, body) {
    const result = mutationQueue.then(async () => {
      const conversationPath = await resolveConversationPath(projectName, sessionId);
      const current = await readAt(conversationPath);
      const updated = setConversationUserQuery(current, entryIndex, expectedBody, body);
      await fileSystem.writeJsonAtomically(conversationPath, updated);
      return updated;
    });
    mutationQueue = result.catch(() => undefined);
    return result;
  }

  function changeConversationEntry(projectName, sessionId, operation, ...args) {
    const result = mutationQueue.then(async () => {
      const conversationPath = await resolveConversationPath(projectName, sessionId);
      const updated = operation(await readAt(conversationPath), ...args);
      await fileSystem.writeJsonAtomically(conversationPath, updated);
      return updated;
    });
    mutationQueue = result.catch(() => undefined);
    return result;
  }

  function setAnswer(projectName, sessionId, ...args) {
    return changeConversationEntry(projectName, sessionId, setConversationAnswer, ...args);
  }

  function deleteEntry(projectName, sessionId, ...args) {
    return changeConversationEntry(projectName, sessionId, deleteConversationEntry, ...args);
  }

  function deleteInactiveCandidate(projectName, sessionId, ...args) {
    return changeConversationEntry(projectName, sessionId, deleteInactiveConversationCandidate, ...args);
  }

  function addAssistantReport(projectName, sessionId, requestId, responseText, workflowResult, generationMetadata) {
    const result = mutationQueue.then(async () => {
      const conversationPath = await resolveConversationPath(projectName, sessionId);
      const current = await readAt(conversationPath);
      const instant = now();
      const timestamp = instant instanceof Date ? instant.toISOString() : new Date(instant).toISOString();
      const updated = appendAssistantReport(current, requestId, responseText, workflowResult, timestamp, createId, generationMetadata);
      await fileSystem.writeJsonAtomically(conversationPath, updated);
      return updated;
    });
    mutationQueue = result.catch(() => undefined);
    return result;
  }

  function addRefinedCandidate(projectName, sessionId, requestId, sourceCandidateId, responseText, generationMetadata) {
    const result = mutationQueue.then(async () => {
      const conversationPath = await resolveConversationPath(projectName, sessionId);
      const current = await readAt(conversationPath);
      const instant = now();
      const timestamp = instant instanceof Date ? instant.toISOString() : new Date(instant).toISOString();
      const updated = appendRefinedCandidate(current, requestId, sourceCandidateId, responseText,
        generationMetadata, timestamp, createId);
      await fileSystem.writeJsonAtomically(conversationPath, updated);
      return updated;
    });
    mutationQueue = result.catch(() => undefined);
    return result;
  }

  function addComparedCandidate(projectName, sessionId, requestId, sourceCandidateId, responseText, generationMetadata,
    candidateId, snapshotReference) {
    const result = mutationQueue.then(async () => {
      const conversationPath = await resolveConversationPath(projectName, sessionId);
      const current = await readAt(conversationPath);
      const instant = now();
      const timestamp = instant instanceof Date ? instant.toISOString() : new Date(instant).toISOString();
      const updated = appendComparedCandidate(current, requestId, sourceCandidateId, responseText,
        generationMetadata, timestamp, createId, candidateId, snapshotReference);
      await fileSystem.writeJsonAtomically(conversationPath, updated);
      return updated;
    });
    mutationQueue = result.catch(() => undefined);
    return result;
  }

  return Object.freeze({ getConversation, getConversationHead, restoreConversation, addRequest, submitRequest, submitGoalRequest, recoverRequestTransaction, updateTurnStatus, updateRequestStatus,
    setCandidateFavorite, setCandidateSnapshot, selectImportedCandidate, selectUncapturedCandidate, setEntryVisibility, setUserQuery, setAnswer, deleteEntry, deleteInactiveCandidate, addAssistantReport, addRefinedCandidate, addComparedCandidate });
}
