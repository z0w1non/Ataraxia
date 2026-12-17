function inputError(message, code = 'SESSION_BRANCH_INPUT_INVALID') {
  return Object.assign(new TypeError(message), { code });
}

function normalizeIdentifier(value) {
  return typeof value === 'string' ? value.trim().toLocaleLowerCase('en-US') : '';
}

function findCycleIds(byId) {
  const cycleIds = new Set();
  const resolved = new Set();
  for (const startId of byId.keys()) {
    if (resolved.has(startId)) continue;
    const path = [];
    const positions = new Map();
    let cursor = startId;
    while (byId.has(cursor) && !resolved.has(cursor)) {
      if (positions.has(cursor)) {
        for (const id of path.slice(positions.get(cursor))) cycleIds.add(id);
        break;
      }
      positions.set(cursor, path.length);
      path.push(cursor);
      cursor = normalizeIdentifier(byId.get(cursor)?.parent_session_id);
    }
    for (const id of path) resolved.add(id);
  }
  return cycleIds;
}

export function getSessionBranchTree(sessions) {
  if (!Array.isArray(sessions)) throw inputError('Session branch tree requires a session array.');
  const byId = new Map();
  for (const session of sessions) {
    const id = normalizeIdentifier(session?.id);
    if (!id) throw inputError('Session branch tree requires valid session IDs.');
    if (byId.has(id)) throw inputError('Session branch tree found a duplicate session ID.', 'SESSION_BRANCH_DUPLICATE_ID');
    byId.set(id, session);
  }
  const cyclic = findCycleIds(byId);
  const children = new Map();
  const roots = [];
  for (const [id, session] of byId) {
    const parent = normalizeIdentifier(session.parent_session_id);
    if (!parent || !byId.has(parent) || cyclic.has(id) || cyclic.has(parent)) roots.push(id);
    else {
      if (!children.has(parent)) children.set(parent, []);
      children.get(parent).push(id);
    }
  }
  const pending = roots.map((id) => ({ id, depth: 0 })).reverse();
  const result = [];
  while (pending.length) {
    const { id, depth } = pending.pop();
    const descendants = children.get(id) ?? [];
    result.push({ ...byId.get(id), branch_depth: depth, branch_child_count: descendants.length });
    for (let index = descendants.length - 1; index >= 0; index -= 1) {
      pending.push({ id: descendants[index], depth: depth + 1 });
    }
  }
  return result;
}

function toNavigationSession(session, depth, currentId) {
  const title = typeof session.title === 'string' ? session.title : '';
  const item = {
    id: session.id,
    title,
    navigation_depth: depth,
    navigation_label: `${'  '.repeat(depth)}${title.trim() ? title : session.id}`,
    is_current: normalizeIdentifier(session.id) === currentId,
  };
  for (const key of ['created_at', 'updated_at', 'pinned', 'archived', 'unread', 'tags', 'status', 'priority',
    'parent_session_id', 'branch_id', 'fork_entry_index']) {
    if (session[key] !== undefined) item[key] = Array.isArray(session[key]) ? [...session[key]] : session[key];
  }
  return item;
}

export function getSessionBranchNavigation(sessions, currentSessionId) {
  if (!Array.isArray(sessions) || typeof currentSessionId !== 'string' || !currentSessionId.trim()) {
    throw inputError('Session branch navigation requires a session array and current session ID.');
  }
  const byId = new Map();
  const items = sessions.filter((session) => session !== null && typeof session === 'object' && !Array.isArray(session));
  for (const session of items) {
    const key = normalizeIdentifier(session.id);
    if (!key) continue;
    if (byId.has(key)) throw inputError('Session branch navigation found a duplicate session ID.', 'SESSION_BRANCH_DUPLICATE_ID');
    byId.set(key, session);
  }

  const currentKey = normalizeIdentifier(currentSessionId);
  if (!currentKey) throw inputError('Current session ID is invalid.');
  if (!byId.has(currentKey)) {
    return { root_id: '', current_id: currentSessionId, can_navigate: false, reason: 'session_not_found', sessions: [] };
  }

  const cycleIds = findCycleIds(byId);

  if (cycleIds.has(currentKey)) {
    const session = byId.get(currentKey);
    const current = toNavigationSession(session, 0, currentKey);
    current.navigation_label = current.title.trim() ? current.title : current.id;
    return { root_id: '', current_id: currentSessionId, can_navigate: false,
      reason: 'cyclic_relationship', sessions: [current] };
  }

  let rootKey = currentKey;
  const ancestry = new Set([currentKey]);
  while (true) {
    const parentKey = normalizeIdentifier(byId.get(rootKey)?.parent_session_id);
    if (!parentKey || !byId.has(parentKey)) break;
    if (ancestry.has(parentKey) || cycleIds.has(parentKey)) {
      const current = toNavigationSession(byId.get(currentKey), 0, currentKey);
      current.navigation_label = current.title.trim() ? current.title : current.id;
      return { root_id: '', current_id: currentSessionId, can_navigate: false,
        reason: 'cyclic_relationship', sessions: [current] };
    }
    ancestry.add(parentKey);
    rootKey = parentKey;
  }

  const children = new Map();
  for (const [key, session] of byId) {
    const parentKey = normalizeIdentifier(session.parent_session_id);
    if (!parentKey || !byId.has(parentKey) || cycleIds.has(key) || cycleIds.has(parentKey)) continue;
    if (!children.has(parentKey)) children.set(parentKey, []);
    children.get(parentKey).push(key);
  }

  const ordered = [];
  const visited = new Set();
  const queue = [{ id: rootKey, depth: 0 }];
  for (let index = 0; index < queue.length; index += 1) {
    const current = queue[index];
    if (visited.has(current.id)) continue;
    visited.add(current.id);
    ordered.push(toNavigationSession(byId.get(current.id), current.depth, currentKey));
    for (const childId of children.get(current.id) ?? []) {
      if (!visited.has(childId)) queue.push({ id: childId, depth: current.depth + 1 });
    }
  }

  if (!visited.has(currentKey)) {
    return { root_id: '', current_id: currentSessionId, can_navigate: false, reason: 'session_not_found', sessions: [] };
  }
  return { root_id: byId.get(rootKey).id, current_id: currentSessionId, can_navigate: ordered.length > 1,
    reason: ordered.length > 1 ? 'available' : 'single_session', sessions: ordered };
}
