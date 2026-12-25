import { normalizeSessionTags } from '../domain/session-tags.js';
import { normalizeSessionPriority, normalizeSessionStatus } from '../domain/session-classification.js';
import { normalizeSessionFlag } from '../domain/session-flags.js';
import { getSessionBranchNavigation } from '../domain/session-branch-navigation.js';

function toSessionView(session) {
  return {
    id: session.id,
    title: session.title,
    created_at: typeof session.created_at === 'string' ? session.created_at : '',
    updated_at: typeof session.updated_at === 'string' ? session.updated_at : '',
    pinned: session.pinned === true,
    archived: session.archived === true,
    unread: session.unread === true,
    tags: Array.isArray(session.tags) ? [...session.tags] : [],
    status: typeof session.status === 'string' ? session.status : '',
    priority: typeof session.priority === 'string' ? session.priority : '',
    ...(typeof session.parent_session_id === 'string' ? { parent_session_id: session.parent_session_id } : {}),
    ...(typeof session.branch_id === 'string' ? { branch_id: session.branch_id } : {}),
    ...(Number.isSafeInteger(session.fork_entry_index) ? { fork_entry_index: session.fork_entry_index } : {}),
  };
}

export function createSessionApplication(sessionStore, { createBranchId } = {}) {
  if (typeof sessionStore?.listSessions !== 'function'
      || typeof sessionStore?.createSession !== 'function'
      || typeof sessionStore?.createSessionBranch !== 'function'
      || typeof createBranchId !== 'function') {
    throw new TypeError('Session application requires a session store.');
  }

  return Object.freeze({
    async listSessions(projectName) {
      return (await sessionStore.listSessions(projectName)).map(toSessionView);
    },
    async getBranchNavigation(projectName, currentSessionId) {
      const sessions = (await sessionStore.listSessions(projectName)).map(toSessionView);
      return getSessionBranchNavigation(sessions, currentSessionId);
    },
    async createSession(projectName, title = 'New session') {
      return toSessionView(await sessionStore.createSession(projectName, title));
    },
    async createImportedSession(projectName, title, conversation, metadata) {
      return toSessionView(await sessionStore.createSession(projectName, title, {
        conversation,
        ...(metadata !== undefined ? { metadata } : {}),
      }));
    },
    async createSessionBranch(projectName, sourceSessionId, entryIndex) {
      const branchId = `branch-${String(createBranchId()).replaceAll('-', '').toLowerCase()}`;
      return toSessionView(await sessionStore.createSessionBranch(projectName, sourceSessionId, entryIndex, branchId));
    },
    async renameSession(projectName, sessionId, title) {
      if (typeof sessionStore.renameSession !== 'function') throw new TypeError('Session store does not support renaming.');
      return toSessionView(await sessionStore.renameSession(projectName, sessionId, title));
    },
    async deleteSession(projectName, sessionId) {
      if (typeof sessionStore.deleteSession !== 'function') throw new TypeError('Session store does not support deletion.');
      return sessionStore.deleteSession(projectName, sessionId);
    },
    async setTags(projectName, sessionId, input) {
      if (typeof sessionStore.setSessionTags !== 'function') throw new TypeError('Session store does not support tag updates.');
      const tags = normalizeSessionTags(input);
      return toSessionView(await sessionStore.setSessionTags(projectName, sessionId, tags));
    },
    async setStatus(projectName, sessionId, value) {
      if (typeof sessionStore.setSessionStatus !== 'function') throw new TypeError('Session store does not support status updates.');
      const status = normalizeSessionStatus(value);
      return toSessionView(await sessionStore.setSessionStatus(projectName, sessionId, status));
    },
    async setPriority(projectName, sessionId, value) {
      if (typeof sessionStore.setSessionPriority !== 'function') throw new TypeError('Session store does not support priority updates.');
      const priority = normalizeSessionPriority(value);
      return toSessionView(await sessionStore.setSessionPriority(projectName, sessionId, priority));
    },
    async setPinned(projectName, sessionId, value) {
      if (typeof sessionStore.setSessionPinned !== 'function') throw new TypeError('Session store does not support pin updates.');
      return toSessionView(await sessionStore.setSessionPinned(projectName, sessionId, normalizeSessionFlag('pinned', value)));
    },
    async setArchived(projectName, sessionId, value) {
      if (typeof sessionStore.setSessionArchived !== 'function') throw new TypeError('Session store does not support archive updates.');
      return toSessionView(await sessionStore.setSessionArchived(projectName, sessionId, normalizeSessionFlag('archived', value)));
    },
    async setUnread(projectName, sessionId, value) {
      if (typeof sessionStore.setSessionUnread !== 'function') throw new TypeError('Session store does not support unread updates.');
      return toSessionView(await sessionStore.setSessionUnread(projectName, sessionId, normalizeSessionFlag('unread', value)));
    },
    async restoreClassification(projectName, sessionId, change) {
      if (typeof sessionStore.restoreSessionClassification !== 'function') throw new TypeError('Session store does not support classification restoration.');
      return toSessionView(await sessionStore.restoreSessionClassification(projectName, sessionId, change));
    },
    getAgentProfileSelection: (...args) => sessionStore.getAgentProfileSelection(...args),
    setAgentProfileSelection: (...args) => sessionStore.setAgentProfileSelection(...args),
    getSummary: (...args) => sessionStore.getSessionSummary(...args),
    saveSummary: (...args) => sessionStore.setSessionSummary(...args),
    restorePreviousSummary: (...args) => sessionStore.restorePreviousSessionSummary(...args),
  });
}
