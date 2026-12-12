import {
  createRequestConversation,
  appendAssistantReport,
  appendRefinedCandidate,
  appendComparedCandidate,
  setConversationRequestStatus,
  setConversationTurnStatus,
  setConversationCandidateFavorite,
  setConversationCandidateSnapshot,
  setConversationEntryVisibility,
  validateConversation,
} from '../domain/conversation-model.js';

const projectNamePattern = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;
const sessionIdPattern = /^session-[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$/;

export function createConversationStore({ root, fileSystem, paths, now = () => new Date(), createId }) {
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

  async function resolveConversationPath(projectName, sessionId) {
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
    return conversationPath;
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

  function addAssistantReport(projectName, sessionId, requestId, responseText, workflowResult) {
    const result = mutationQueue.then(async () => {
      const conversationPath = await resolveConversationPath(projectName, sessionId);
      const current = await readAt(conversationPath);
      const instant = now();
      const timestamp = instant instanceof Date ? instant.toISOString() : new Date(instant).toISOString();
      const updated = appendAssistantReport(current, requestId, responseText, workflowResult, timestamp, createId);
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

  return Object.freeze({ getConversation, addRequest, updateTurnStatus, updateRequestStatus,
    setCandidateFavorite, setCandidateSnapshot, setEntryVisibility, addAssistantReport, addRefinedCandidate, addComparedCandidate });
}
