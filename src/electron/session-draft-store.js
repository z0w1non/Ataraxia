function sessionKey(projectName, sessionId) {
  if (typeof projectName !== 'string' || !projectName.trim()
      || typeof sessionId !== 'string' || !sessionId.trim()) {
    throw new TypeError('Session draft identity is invalid.');
  }
  return JSON.stringify([projectName, sessionId]);
}

export function createSessionDraftStore() {
  const drafts = new Map();
  return Object.freeze({
    get(projectName, sessionId) {
      return drafts.get(sessionKey(projectName, sessionId)) ?? '';
    },
    set(projectName, sessionId, value) {
      if (typeof value !== 'string') throw new TypeError('Session draft must be text.');
      const key = sessionKey(projectName, sessionId);
      if (value) drafts.set(key, value);
      else drafts.delete(key);
    },
    deleteSession(projectName, sessionId) {
      return drafts.delete(sessionKey(projectName, sessionId));
    },
    deleteProject(projectName) {
      if (typeof projectName !== 'string' || !projectName.trim()) throw new TypeError('Project draft identity is invalid.');
      let deleted = 0;
      for (const key of drafts.keys()) {
        if (JSON.parse(key)[0] === projectName) {
          drafts.delete(key);
          deleted += 1;
        }
      }
      return deleted;
    },
  });
}
