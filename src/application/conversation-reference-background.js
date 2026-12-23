import { buildConversationReferenceSource, rankConversationReferences } from '../domain/conversation-reference-index.js';

const validIdentity = ({ projectName, sessionId } = {}) => typeof projectName === 'string'
  && /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/u.test(projectName) && typeof sessionId === 'string'
  && /^session-[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$/u.test(sessionId);
const keyOf = ({ projectName, sessionId }) => JSON.stringify([projectName.toLowerCase(), sessionId]);
const validVector = (vector) => Array.isArray(vector) && vector.length > 0 && vector.length <= 4096
  && vector.every((value) => typeof value === 'number' && Number.isFinite(value))
  && Number.isFinite(Math.hypot(...vector)) && Math.hypot(...vector) > 0;
const consistentVectors = (chunks) => Array.isArray(chunks) && chunks.every((chunk) =>
  validVector(chunk?.vector) && chunk.vector.length === chunks[0]?.vector?.length);

export function createConversationReferenceBackground({ getConversation, getSettings, store, hashText,
  getEmbeddingProfile = async () => null, embed, onStatus = () => {} } = {}) {
  if ([getConversation, getSettings, hashText, getEmbeddingProfile, onStatus, store?.read, store?.write]
    .some((port) => typeof port !== 'function') || (embed !== undefined && typeof embed !== 'function')) {
    throw new TypeError('Conversation indexing requires storage, settings, conversation and hash ports.');
  }
  const pending = new Map();
  const forced = new Set();
  const states = new Map();
  const suspendedProjects = new Map();
  const suspendedSessions = new Map();
  const readers = new Set();
  function withConversationRead(identity, operation) {
    if (suspendedProjects.has(identity.projectName.toLowerCase()) || suspendedSessions.has(keyOf(identity))) {
      return Promise.reject(Object.assign(new Error('Project or session is being changed.'), { code: 'PROJECT_BUSY' }));
    }
    const entry = { identity };
    const done = Promise.resolve().then(operation);
    entry.done = done;
    readers.add(entry);
    return done.finally(() => readers.delete(entry));
  }
  async function drainReaders(predicate) {
    await Promise.allSettled([...readers].filter((entry) => predicate(entry.identity)).map((entry) => entry.done));
  }
  let active = null;
  let worker = null;
  let disposed = false;
  function status(identity, state) {
    const event = { ...identity, state };
    states.set(keyOf(identity), event);
    if (states.size > 256) states.delete(states.keys().next().value);
    try { onStatus(event); } catch { /* 診断失敗で索引計算を停止しない。 */ }
  }
  async function profileIdentity(profile) {
    if (!profile?.embedding_model_id) return null;
    return hashText(JSON.stringify([profile.host, profile.port, profile.embedding_path, profile.embedding_model_id]));
  }
  function matches(index, source, profileHash) {
    return index?.version === 1 && index.fingerprint === source.fingerprint && index.profile_hash === profileHash
      && Array.isArray(index.chunks) && index.chunks.length === source.chunks.length
      && (profileHash === null || consistentVectors(index.chunks))
      && index.chunks.every((chunk, i) => chunk && ['entry_index', 'entry_id', 'kind', 'part', 'text']
        .every((field) => chunk[field] === source.chunks[i][field])
        && (profileHash === null ? chunk.vector === undefined : validVector(chunk.vector)));
  }
  async function build(identity, signal, force) {
    const settings = await getSettings(identity.projectName, identity.sessionId);
    signal.throwIfAborted();
    if (settings?.reference_enabled === false) { status(identity, 'disabled'); return; }
    const conversation = await getConversation(identity.projectName, identity.sessionId);
    signal.throwIfAborted();
    if (!conversation) { status(identity, 'cancelled'); return; }
    const source = buildConversationReferenceSource(conversation, hashText);
    const profile = await getEmbeddingProfile();
    const profileHash = await profileIdentity(profile);
    signal.throwIfAborted();
    const previous = await store.read(identity);
    signal.throwIfAborted();
    const unchanged = !force && matches(previous, source, profileHash);
    const chunks = source.chunks.map((chunk) => ({ ...chunk }));
    if (!unchanged && profileHash && chunks.length) {
      if (typeof embed !== 'function') throw new Error('Conversation embedding port is unavailable.');
      const cached = new Map(!force && previous?.version === 1 && previous.profile_hash === profileHash && consistentVectors(previous.chunks)
        ? previous.chunks.filter((chunk) => typeof chunk?.text === 'string' && validVector(chunk.vector))
          .map((chunk) => [chunk.text, chunk.vector]) : []);
      const missing = [...new Set(chunks.filter((chunk) => !cached.has(chunk.text)).map((chunk) => chunk.text))];
      async function embedTexts(texts) {
        const vectors = await embed(texts, profile, { signal });
        signal.throwIfAborted();
        if (!Array.isArray(vectors) || vectors.length !== texts.length || vectors.some((vector) => !validVector(vector))
            || vectors.some((vector) => vector.length !== vectors[0].length)) throw new TypeError('Invalid conversation embeddings.');
        texts.forEach((text, i) => cached.set(text, vectors[i]));
        return vectors[0].length;
      }
      if (missing.length) {
        const cachedDimension = cached.values().next().value?.length;
        const dimension = await embedTexts(missing);
        // 同じ接続先でもモデルの実体が変わった場合は旧ベクトルを再利用しない。
        if (cachedDimension !== undefined && dimension !== cachedDimension) {
          cached.clear();
          await embedTexts([...new Set(chunks.map((chunk) => chunk.text))]);
        }
      }
      for (const chunk of chunks) chunk.vector = cached.get(chunk.text);
      if (chunks.some((chunk) => !validVector(chunk.vector) || chunk.vector.length !== chunks[0].vector.length)) {
        throw new TypeError('Conversation embeddings do not share one dimension.');
      }
    }
    const latest = await getConversation(identity.projectName, identity.sessionId);
    const latestSettings = await getSettings(identity.projectName, identity.sessionId);
    const latestProfile = await getEmbeddingProfile();
    signal.throwIfAborted();
    if (!latest) { status(identity, 'cancelled'); return; }
    if (latestSettings?.reference_enabled === false) { status(identity, 'disabled'); return; }
    const latestProfileHash = await profileIdentity(latestProfile);
    signal.throwIfAborted();
    if (latestProfileHash !== profileHash
        || buildConversationReferenceSource(latest, hashText).fingerprint !== source.fingerprint) {
      pending.set(keyOf(identity), identity);
      if (force) forced.add(keyOf(identity));
      status(identity, 'queued');
      return;
    }
    signal.throwIfAborted();
    if (!unchanged) await store.write(identity, { version: 1, fingerprint: source.fingerprint, profile_hash: profileHash, chunks }, { signal });
    signal.throwIfAborted();
    status(identity, 'complete');
  }
  async function drain() {
    while (!disposed && pending.size) {
      const [key, identity] = pending.entries().next().value;
      pending.delete(key);
      const force = forced.delete(key);
      const controller = new AbortController();
      let finish;
      const done = new Promise((resolve) => { finish = resolve; });
      active = { key, controller, identity, done, force };
      status(identity, 'running');
      try { await build(identity, controller.signal, force); }
      catch { if (!controller.signal.aborted) status(identity, 'failed'); }
      finally { active = null; finish(); }
    }
  }
  function start() {
    if (!worker && !disposed) {
      worker = Promise.resolve().then(drain).finally(() => {
        worker = null;
        if (pending.size && !disposed) start();
      });
    }
  }
  function schedule(identity, { force = false } = {}) {
    if (!validIdentity(identity)) throw new TypeError('Invalid conversation index identity.');
    if (disposed || suspendedProjects.has(identity.projectName.toLowerCase()) || suspendedSessions.has(keyOf(identity))) return;
    const key = keyOf(identity);
    if (force || (active?.key === key && active.force)) forced.add(key);
    if (active?.key === key) active.controller.abort();
    pending.set(key, { projectName: identity.projectName, sessionId: identity.sessionId });
    status(identity, 'queued');
    start();
  }
  function cancel(identity) {
    if (!validIdentity(identity)) throw new TypeError('Invalid conversation index identity.');
    const key = keyOf(identity);
    pending.delete(key);
    forced.delete(key);
    if (active?.key === key) active.controller.abort();
    status(identity, 'cancelled');
  }
  function ensure(identity) {
    if (!validIdentity(identity) || disposed) return;
    const key = keyOf(identity);
    if (!pending.has(key) && active?.key !== key && states.get(key)?.state !== 'complete') schedule(identity);
  }
  // プロファイル変更時に既知の索引を再計算する。削除等で取消済みの対象は復活させない。
  function refreshAll() {
    if (disposed) return;
    const identities = new Map();
    for (const state of states.values()) {
      if (['complete', 'running', 'queued'].includes(state.state)) identities.set(keyOf(state), state);
    }
    for (const identity of pending.values()) identities.set(keyOf(identity), identity);
    if (active && states.get(active.key)?.state !== 'cancelled') identities.set(active.key, active.identity);
    for (const identity of identities.values()) schedule(identity);
  }
  function cancelProject(projectName) {
    if (typeof projectName !== 'string') return;
    const name = projectName.toLowerCase();
    const identities = [...pending.values(), ...(active ? [active.identity] : [])]
      .filter((identity) => identity?.projectName?.toLowerCase() === name);
    for (const identity of identities) cancel(identity);
  }
  async function stop(identity) {
    const done = active?.key === keyOf(identity) ? active.done : null;
    cancel(identity);
    if (done) await done;
  }
  async function stopProject(projectName) {
    const done = active?.identity.projectName.toLowerCase() === String(projectName).toLowerCase() ? active.done : null;
    cancelProject(projectName);
    if (done) await done;
  }
  async function withProjectSuspended(projectName, operation) {
    const key = projectName.toLowerCase();
    suspendedProjects.set(key, (suspendedProjects.get(key) ?? 0) + 1);
    try {
      await stopProject(projectName);
      await drainReaders((identity) => identity.projectName.toLowerCase() === key);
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
    try { await stop(identity); await drainReaders((reader) => keyOf(reader) === key); return await operation(); }
    finally {
      const count = suspendedSessions.get(key) - 1;
      if (count) suspendedSessions.set(key, count);
      else suspendedSessions.delete(key);
    }
  }
  async function getEvidence({ projectName, sessionId, query } = {}) {
    const identity = { projectName, sessionId };
    if (!validIdentity(identity) || typeof query !== 'string' || !query.trim() || query.length > 1_048_576) return [];
    const settings = await getSettings(projectName, sessionId);
    if (settings?.reference_enabled === false) return [];
    const conversation = await getConversation(projectName, sessionId);
    if (!conversation) return [];
    const source = buildConversationReferenceSource(conversation, hashText);
    const profile = await getEmbeddingProfile();
    const profileHash = await profileIdentity(profile);
    const unavailable = (reason) => {
      try { onStatus({ ...identity, state: 'semantic_unavailable', reason }); } catch { /* 診断は検索を停止しない。 */ }
      return [];
    };
    if (settings.reference_semantic_required && (!profileHash || !embed)) return unavailable('profile_missing');
    const index = await store.read(identity);
    if (!matches(index, source, profileHash)) {
      if (!pending.has(keyOf(identity)) && active?.key !== keyOf(identity)) schedule(identity);
      if (settings.reference_semantic_required) return unavailable('index_pending');
      // 送信を索引計算待ちにせず、現行の許可済み会話だけで語彙検索する。
      const latest = await getConversation(projectName, sessionId);
      const latestSettings = await getSettings(projectName, sessionId);
      if (!latest || latestSettings?.reference_enabled === false || disposed) return [];
      if (latestSettings?.reference_semantic_required) return unavailable('index_pending');
      const latestSource = buildConversationReferenceSource(latest, hashText);
      const latestQuery = latestSource.chunks.findLast((chunk) => chunk.kind === 'user_query');
      const excludeIndex = latestQuery && latest.entries[latestQuery.entry_index]?.body?.trim() === query.trim()
        ? latestQuery.entry_index : -1;
      return rankConversationReferences(latestSource.chunks.filter((chunk) => chunk.entry_index !== excludeIndex), query, {
        maximumResults: latestSettings?.reference_max_results ?? 6,
        minimumSimilarity: latestSettings?.reference_min_similarity ?? 0.35,
      }).map(({ entry_index, entry_id, kind, part, text }) => ({ entry_index, entry_id, kind, part, text }));
    }
    let queryVector;
    if (profileHash && embed && index.chunks.length) {
      try { [queryVector] = await embed([query.slice(0, 16_384)], profile, {}); }
      catch (error) {
        if (error?.code !== 'WORKSPACE_EMBEDDING_UNAVAILABLE') throw error;
        if (settings.reference_semantic_required) return unavailable('embedding_failed');
      }
      if (queryVector && !validVector(queryVector)) throw new TypeError('Invalid conversation query embedding.');
    }
    const latest = await getConversation(projectName, sessionId);
    const latestSettings = await getSettings(projectName, sessionId);
    if (!latest || latestSettings?.reference_enabled === false) return [];
    if (latestSettings?.reference_semantic_required && !queryVector) return unavailable('embedding_missing');
    if (await profileIdentity(await getEmbeddingProfile()) !== profileHash
        || buildConversationReferenceSource(latest, hashText).fingerprint !== source.fingerprint) {
      if (!pending.has(keyOf(identity)) && active?.key !== keyOf(identity)) schedule(identity);
      return [];
    }
    if (queryVector && index.chunks.length && queryVector.length !== index.chunks[0].vector.length) {
      const key = keyOf(identity);
      if (pending.has(key)) forced.add(key);
      else if (!(active?.key === key && active.force)) schedule(identity, { force: true });
      return latestSettings?.reference_semantic_required ? unavailable('index_pending') : [];
    }
    const latestQuery = source.chunks.findLast((chunk) => chunk.kind === 'user_query');
    const excludeIndex = latestQuery && conversation.entries[latestQuery.entry_index]?.body?.trim() === query.trim()
      ? latestQuery.entry_index : -1;
    return rankConversationReferences(index.chunks.filter((chunk) =>
      chunk.entry_index !== excludeIndex), query, {
      queryVector, maximumResults: latestSettings?.reference_max_results ?? 6,
      minimumSimilarity: latestSettings?.reference_min_similarity ?? 0.35,
      semanticRequired: latestSettings?.reference_semantic_required ?? false,
    }).map(({ entry_index, entry_id, kind, part, text }) => ({ entry_index, entry_id, kind, part, text }));
  }
  async function whenIdle() { while (worker) await worker; }
  async function dispose() {
    disposed = true;
    for (const identity of [...pending.values(), ...(active ? [active.identity] : [])]) cancel(identity);
    pending.clear();
    active?.controller.abort();
    await whenIdle();
  }
  return Object.freeze({ schedule, ensure, refreshAll, cancel, cancelProject, stop, stopProject, withProjectSuspended, withSessionSuspended, withConversationRead, getEvidence, whenIdle, dispose,
    getStatus: (identity) => validIdentity(identity) ? states.get(keyOf(identity)) ?? null : null });
}

export function observeReferenceIndexLifetime(store, getBackground, getWorkspaceIndex = () => null) {
  const observed = { ...store };
  for (const name of ['deleteSession', 'deleteProject', 'renameProject']) {
    if (typeof store[name] !== 'function') continue;
    observed[name] = async (...args) => {
      const background = getBackground();
      const workspace = getWorkspaceIndex();
      if (name === 'deleteSession') {
        const identity = { projectName: args[0], sessionId: args[1] };
        if (background?.withSessionSuspended) {
          return background.withSessionSuspended(identity, async () => {
            if (workspace?.withSessionSuspended) return workspace.withSessionSuspended(identity, () => store[name](...args));
            await workspace?.stop(identity);
            return store[name](...args);
          });
        }
        await workspace?.stop(identity);
        await background?.stop(identity);
      } else {
        if (background?.withProjectSuspended) {
          return background.withProjectSuspended(args[0], async () => {
            if (workspace?.withProjectSuspended) {
              return workspace.withProjectSuspended(args[0], () => store[name](...args));
            }
            await workspace?.stopProject(args[0]);
            return store[name](...args);
          });
        }
        await workspace?.stopProject(args[0]);
        await background?.stopProject(args[0]);
      }
      return store[name](...args);
    };
  }
  return Object.freeze(observed);
}

export function observeConversationReferenceChanges(store, getBackground) {
  if (!store || typeof getBackground !== 'function') throw new TypeError('Conversation observation requires a store and background port.');
  const observed = { ...store };
  const mutations = ['restoreConversation', 'addRequest', 'submitRequest', 'updateTurnStatus', 'updateRequestStatus',
    'setCandidateFavorite', 'setCandidateSnapshot', 'selectImportedCandidate', 'setEntryVisibility', 'setUserQuery', 'setAnswer', 'deleteEntry',
    'addAssistantReport', 'addRefinedCandidate', 'addComparedCandidate'];
  for (const name of ['getConversation', ...mutations]) {
    if (typeof store[name] !== 'function') continue;
    observed[name] = async (projectName, sessionId, ...args) => {
      const background = getBackground();
      const read = () => store[name](projectName, sessionId, ...args);
      const result = name === 'getConversation' && background?.withConversationRead
        ? await background.withConversationRead({ projectName, sessionId }, read) : await read();
      if (name === 'getConversation') background?.ensure({ projectName, sessionId });
      else background?.schedule({ projectName, sessionId });
      return result;
    };
  }
  return Object.freeze(observed);
}
