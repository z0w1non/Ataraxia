import { matchesSessionSearchText, parseSessionSearchQuery } from '../domain/session-search-query.js';
import { orderRecentSessions } from '../domain/recent-sessions.js';

function metadataMatches(projectName, session, filters) {
  if (filters.project !== undefined && projectName.toLowerCase() !== filters.project.toLowerCase()) return false;
  if (filters.pinned !== undefined && session.pinned !== filters.pinned) return false;
  if (filters.archived !== undefined && session.archived !== filters.archived) return false;
  if (filters.unread !== undefined && session.unread !== filters.unread) return false;
  if (filters.status !== undefined && session.status !== filters.status) return false;
  if (filters.updated_after !== undefined || filters.updated_before !== undefined) {
    const updated = typeof session.updated_at === 'string' ? Date.parse(session.updated_at) : NaN;
    if (!Number.isFinite(updated) || (filters.updated_after !== undefined && updated < filters.updated_after)
        || (filters.updated_before !== undefined && updated >= filters.updated_before)) return false;
  }
  const tags = Array.isArray(session.tags) ? session.tags : [];
  if (filters.tagNone && tags.length !== 0) return false;
  if (filters.tags.length && !filters.tags.every((tag) => tags.some((item) => item.toLowerCase() === tag.toLowerCase()))) return false;
  return true;
}

function hasSearchTerms(query) {
  return query.groups.length > 0;
}

function bodyMatches(conversation, query) {
  const texts = [];
  for (const entry of conversation.entries ?? []) {
    if (typeof entry.body === 'string') texts.push(entry.body);
    for (const candidate of entry.response_candidates ?? []) {
      if (typeof candidate.body === 'string') texts.push(candidate.body);
      if (typeof candidate.text === 'string') texts.push(candidate.text);
      if (typeof candidate.response_text === 'string') texts.push(candidate.response_text);
    }
    for (const role of entry.workflow_result?.state?.history ?? []) {
      if (typeof role.result?.role_text === 'string') texts.push(role.result.role_text);
    }
  }
  return texts.some((text) => matchesSessionSearchText(text, query));
}

export function createSessionSearchApplication({ projectApplication, sessionApplication, conversationApplication, getRecentLimit = () => 10 }) {
  if (typeof projectApplication?.listProjects !== 'function'
      || typeof sessionApplication?.listSessions !== 'function'
      || typeof conversationApplication?.getConversation !== 'function') {
    throw new TypeError('Session search application requires project, session, and conversation ports.');
  }
  if (typeof getRecentLimit !== 'function') throw new TypeError('Recent session limit requires a configuration provider.');
  return Object.freeze({
    async listRecentSessions(maximum = getRecentLimit()) {
      if (!Number.isSafeInteger(maximum) || maximum < 0) throw new RangeError('Recent session limit must be a nonnegative integer.');
      const projects = await projectApplication.listProjects();
      const sessionsByProject = [];
      for (const projectName of projects) {
        const sessions = await sessionApplication.listSessions(projectName);
        sessionsByProject.push(...sessions.filter((session) => session.archived !== true)
          .map((session) => ({ projectName, session })));
      }
      const candidates = (await Promise.all(sessionsByProject.map(async ({ projectName, session }) => {
        let conversation;
        try { conversation = await conversationApplication.getConversation(projectName, session.id); }
        catch { return null; }
        let latestTimestamp = -Infinity;
        for (const entry of Array.isArray(conversation?.entries) ? conversation.entries : []) {
          if (entry?.kind !== 'user_query' || typeof entry.timestamp !== 'string') continue;
          const timestamp = Date.parse(entry.timestamp);
          if (Number.isFinite(timestamp) && timestamp > latestTimestamp) latestTimestamp = timestamp;
        }
        return Number.isFinite(latestTimestamp)
          ? { projectName, session, lastRequestAt: new Date(latestTimestamp).toISOString() } : null;
      }))).filter(Boolean);
      return orderRecentSessions(candidates, maximum);
    },
    async search(rawQuery) {
      const query = parseSessionSearchQuery(rawQuery);
      if (!query.valid) return [];
      const projects = await projectApplication.listProjects();
      const results = [];
      for (const projectName of projects) {
        if (query.filters.project !== undefined
            && projectName.toLowerCase() !== query.filters.project.toLowerCase()) continue;
        const projectMatches = !query.caseSensitive && hasSearchTerms(query)
          && matchesSessionSearchText(projectName.replaceAll('_', ' '), query);
        const sessions = await sessionApplication.listSessions(projectName);
        for (const session of sessions) {
          if (!metadataMatches(projectName, session, query.filters)) continue;
          if (projectMatches) {
            results.push({ projectName, session });
            continue;
          }
          if (!hasSearchTerms(query)) {
            results.push({ projectName, session });
            continue;
          }
          if (!query.caseSensitive) {
            if (matchesSessionSearchText(session.title, query)) {
              results.push({ projectName, session });
              continue;
            }
            if ((session.tags ?? []).some((tag) => matchesSessionSearchText(tag, query))) {
              results.push({ projectName, session });
              continue;
            }
          }
          const conversation = await conversationApplication.getConversation(projectName, session.id);
          if (bodyMatches(conversation, query)) results.push({ projectName, session });
        }
      }
      return results;
    },
  });
}
