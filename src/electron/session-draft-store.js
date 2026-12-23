function sessionKey(projectName, sessionId) {
  if (typeof projectName !== 'string' || !projectName.trim()
      || typeof sessionId !== 'string' || !sessionId.trim()) {
    throw new TypeError('Session draft identity is invalid.');
  }
  return JSON.stringify([projectName, sessionId]);
}

export function createSessionDraftStore() {
  const drafts = new Map();
  const inputSources = new Map();
  let nextSourceId = 0;

  function updateSources(key, previous, value) {
    const sources = inputSources.get(key);
    if (!sources || previous === value) return;
    let start = 0;
    while (start < previous.length && start < value.length && previous[start] === value[start]) start++;
    let oldEnd = previous.length, newEnd = value.length;
    while (oldEnd > start && newEnd > start && previous[oldEnd - 1] === value[newEnd - 1]) {
      oldEnd--; newEnd--;
    }
    const delta = newEnd - oldEnd;
    const retained = sources.flatMap((source) => {
      let position = source.start;
      if (oldEnd <= source.start) position += delta;
      else if (start < source.end) return [];
      const end = position + source.text.length;
      // 編集された範囲や重複する文面は自動削除の対象にしない。
      if (value.slice(position, end) !== source.text || value.indexOf(source.text) !== value.lastIndexOf(source.text)) return [];
      return [{ ...source, start: position, end }];
    });
    if (retained.length) inputSources.set(key, retained);
    else inputSources.delete(key);
  }

  function set(key, value) {
    if (typeof value !== 'string') throw new TypeError('Session draft must be text.');
    updateSources(key, drafts.get(key) ?? '', value);
    if (value) drafts.set(key, value);
    else { drafts.delete(key); inputSources.delete(key); }
  }

  return Object.freeze({
    get(projectName, sessionId) { return drafts.get(sessionKey(projectName, sessionId)) ?? ''; },
    set(projectName, sessionId, value) { set(sessionKey(projectName, sessionId), value); },
    recordSource(projectName, sessionId, previous, value, kind, start, end) {
      if (!['memory', 'web', 'media'].includes(kind) || !Number.isSafeInteger(start)
          || !Number.isSafeInteger(end) || start < 0 || end <= start || end > value.length) {
        throw new TypeError('Draft input source is invalid.');
      }
      const key = sessionKey(projectName, sessionId);
      set(key, previous);
      set(key, value);
      const text = value.slice(start, end);
      if (value.indexOf(text) !== value.lastIndexOf(text)) return;
      const sources = inputSources.get(key) ?? [];
      inputSources.set(key, [...sources, { id: String(++nextSourceId), kind, start, end, text }]);
    },
    sources(projectName, sessionId) {
      return (inputSources.get(sessionKey(projectName, sessionId)) ?? []).map(({ id, kind, text }) => ({ id, kind, preview: text.trim().slice(0, 80) }));
    },
    removeSource(projectName, sessionId, id, value) {
      const key = sessionKey(projectName, sessionId);
      set(key, value);
      const sources = inputSources.get(key) ?? [];
      const source = sources.find((item) => item.id === id);
      if (!source || value.slice(source.start, source.end) !== source.text) return null;
      inputSources.set(key, sources.filter((item) => item !== source));
      const next = value.slice(0, source.start) + value.slice(source.end);
      set(key, next);
      return next;
    },
    deleteSession(projectName, sessionId) {
      const key = sessionKey(projectName, sessionId);
      inputSources.delete(key);
      return drafts.delete(key);
    },
    deleteProject(projectName) {
      if (typeof projectName !== 'string' || !projectName.trim()) throw new TypeError('Project draft identity is invalid.');
      let deleted = 0;
      for (const key of drafts.keys()) {
        if (JSON.parse(key)[0] === projectName) {
          drafts.delete(key); inputSources.delete(key); deleted++;
        }
      }
      return deleted;
    },
  });
}
