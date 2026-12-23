import { findWorkspaceReferenceChunks, getWorkspaceReferenceLimits } from '../domain/workspace-reference-retrieval.js';

const validIdentity = ({ projectName, sessionId } = {}) => typeof projectName === 'string'
  && /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/u.test(projectName) && typeof sessionId === 'string'
  && /^session-[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$/u.test(sessionId);
const keyOf = ({ projectName, sessionId }) => JSON.stringify([projectName.toLowerCase(), sessionId]);

export function createWorkspaceIndexManagement({ getTask, resolveWorkspace, readFiles, getSettings, index, hashText } = {}) {
  if ([getTask, resolveWorkspace, readFiles, getSettings, hashText, index?.getStatus, index?.rebuild, index?.getChunks]
    .some((port) => typeof port !== 'function')) throw new TypeError('Workspace index management requires validated ports.');
  const active = new Map();
  const searches = new Set();
  const suspendedProjects = new Map();
  const suspendedSessions = new Map();
  function validate(identity) {
    if (!validIdentity(identity)) throw new TypeError('A valid project and session are required.');
  }
  function assertAvailable(identity) {
    validate(identity);
    if (suspendedProjects.has(identity.projectName.toLowerCase()) || suspendedSessions.has(keyOf(identity))) {
      throw Object.assign(new Error('Project is being changed.'), { code: 'PROJECT_BUSY' });
    }
  }
  async function prepare(identity, signal) {
    validate(identity);
    const { projectName, sessionId } = identity;
    const settings = await getSettings(projectName, sessionId);
    signal?.throwIfAborted();
    if (settings?.reference_enabled === false) return null;
    const limits = getWorkspaceReferenceLimits(settings ?? {});
    const task = await getTask(projectName, sessionId);
    signal?.throwIfAborted();
    const root = await resolveWorkspace({ projectName, sessionId, task });
    signal?.throwIfAborted();
    const sources = await readFiles(root, { maxFileBytes: limits.maximumFileBytes, maxTotalBytes: limits.maximumTotalBytes,
      maxFiles: limits.maximumFiles, ignoredDirectories: settings?.ignored_directories ?? ['.git', '.svn'], snapshotFiles: [] });
    signal?.throwIfAborted();
    return { request: { projectName, sessionId, workspaceId: hashText(root), files: sources.files,
      maximumChunkCharacters: limits.maximumChunkCharacters }, limits };
  }
  async function getStatus(identity) {
    assertAvailable(identity);
    if (active.has(keyOf(identity))) return { state: 'building', files: 0, chunks: 0 };
    const controller = new AbortController();
    let finish;
    const done = new Promise((resolve) => { finish = resolve; });
    const entry = { controller, done, key: keyOf(identity), projectName: identity.projectName };
    searches.add(entry);
    try {
      const prepared = await prepare(identity, controller.signal);
      controller.signal.throwIfAborted();
      const result = prepared ? await index.getStatus(prepared.request) : { state: 'disabled', files: 0, chunks: 0 };
      controller.signal.throwIfAborted();
      return result;
    } finally { searches.delete(entry); finish(); }
  }
  async function rebuild(identity) {
    assertAvailable(identity);
    const key = keyOf(identity);
    if (active.has(key)) throw new Error('Workspace index is already building.');
    const controller = new AbortController();
    let finish;
    const done = new Promise((resolve) => { finish = resolve; });
    active.set(key, { controller, done, projectName: identity.projectName });
    try {
      const prepared = await prepare(identity, controller.signal);
      if (!prepared) throw new Error('Workspace reference search is disabled.');
      await index.rebuild(prepared.request, { signal: controller.signal });
      controller.signal.throwIfAborted();
      const status = await index.getStatus(prepared.request);
      controller.signal.throwIfAborted();
      return status;
    } finally { if (active.get(key)?.controller === controller) active.delete(key); finish(); }
  }
  function cancel(identity) {
    validate(identity);
    active.get(keyOf(identity))?.controller.abort();
  }
  function cancelProject(projectName) {
    if (typeof projectName !== 'string') return;
    for (const entry of active.values()) {
      if (entry.projectName.toLowerCase() === projectName.toLowerCase()) entry.controller.abort();
    }
  }
  async function stop(identity) {
    validate(identity);
    const entry = active.get(keyOf(identity));
    const entries = [...searches].filter((search) => search.key === keyOf(identity));
    if (entry) entries.push(entry);
    for (const item of entries) item.controller.abort();
    await Promise.all(entries.map((item) => item.done));
  }
  async function stopProject(projectName) {
    if (typeof projectName !== 'string') return;
    const entries = [...active.values(), ...searches].filter((entry) => entry.projectName.toLowerCase() === projectName.toLowerCase());
    for (const entry of entries) entry.controller.abort();
    await Promise.all(entries.map((entry) => entry.done));
  }
  async function withProjectSuspended(projectName, operation) {
    const key = projectName.toLowerCase();
    suspendedProjects.set(key, (suspendedProjects.get(key) ?? 0) + 1);
    try {
      await stopProject(projectName);
      return await operation();
    } finally {
      const count = suspendedProjects.get(key) - 1;
      if (count) suspendedProjects.set(key, count);
      else suspendedProjects.delete(key);
    }
  }
  async function withSessionSuspended(identity, operation) {
    const key = keyOf(identity);
    suspendedSessions.set(key, (suspendedSessions.get(key) ?? 0) + 1);
    try { await stop(identity); return await operation(); }
    finally {
      const count = suspendedSessions.get(key) - 1;
      if (count) suspendedSessions.set(key, count);
      else suspendedSessions.delete(key);
    }
  }
  async function search(identity) {
    assertAvailable(identity);
    if (typeof identity.query !== 'string' || !identity.query.trim() || identity.query.length > 4096) {
      throw new TypeError('A bounded search query is required.');
    }
    const controller = new AbortController();
    let finish;
    const done = new Promise((resolve) => { finish = resolve; });
    const entry = { controller, done, key: keyOf(identity), projectName: identity.projectName };
    searches.add(entry);
    try {
      const prepared = await prepare(identity, controller.signal);
      if (!prepared) return [];
      const indexedChunks = await index.getChunks(prepared.request, { signal: controller.signal });
      controller.signal.throwIfAborted();
      return findWorkspaceReferenceChunks(prepared.request.files, identity.query, { hashText, indexedChunks,
        maximumResults: prepared.limits.maximumResults, maximumBytes: prepared.limits.maximumContextBytes,
        maximumChunkCharacters: prepared.limits.maximumChunkCharacters });
    } finally { searches.delete(entry); finish(); }
  }
  async function dispose() {
    const entries = [...active.values(), ...searches];
    for (const { controller } of entries) controller.abort();
    await Promise.all(entries.map((entry) => entry.done));
  }
  return Object.freeze({ getStatus, rebuild, cancel, cancelProject, stop, stopProject, withProjectSuspended, withSessionSuspended, search, dispose });
}
