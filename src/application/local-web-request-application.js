const idPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu;
const fail = () => { throw Object.assign(new Error('依頼を処理できません。'), { code: 'LOCAL_WEB_REQUEST_INVALID' }); };
const fields = ['project', 'session', 'id', 'issuedAt', 'request'];
function identity(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)
      || Object.keys(input).some((key) => !fields.includes(key))
      || typeof input.project !== 'string' || !input.project || input.project.length > 256
      || typeof input.session !== 'string' || !input.session || input.session.length > 256
      || typeof input.id !== 'string' || !idPattern.test(input.id)) fail();
  return JSON.stringify([input.project, input.session]);
}
function view(entry) {
  return { id: entry.id, status: entry.status, progress: entry.progress };
}

// 実行権限は起動時に注入したPortに限定し、依頼本文から権限やパスを受け取らない。
export function createLocalWebRequestApplication({ now, authorize, run, maxEntries = 256 }) {
  if ([now, authorize, run].some((port) => typeof port !== 'function')
      || !Number.isSafeInteger(maxEntries) || maxEntries < 1) throw new TypeError('依頼実行の構成が不正です。');
  const entries = new Map();
  let closed = false;
  const maxAge = 60_000, retention = 900_000;
  function find(input) {
    const owner = identity(input);
    const entry = entries.get(input.id);
    if (!entry || entry.owner !== owner) fail();
    return entry;
  }
  function prune(time) {
    for (const [id, entry] of entries) {
      if (entry.status !== 'running' && time - entry.finishedAt > retention) entries.delete(id);
    }
  }
  async function submit(input, { isAuthorized = () => true } = {}) {
    if (closed || typeof isAuthorized !== 'function' || !isAuthorized()) fail();
    const owner = identity(input);
    if (typeof input.request !== 'string' || !input.request.trim() || input.request.length > 100_000
        || !Number.isSafeInteger(input.issuedAt)) fail();
    const fresh = () => {
      const age = now() - input.issuedAt;
      if (age < 0 || age > maxAge) fail();
    };
    fresh();
    if (!await authorize({ project: input.project, session: input.session })) fail();
    if (closed || !isAuthorized()) fail();
    fresh();
    prune(now());
    const existing = entries.get(input.id);
    if (existing) {
      if (existing.owner !== owner || existing.request !== input.request || existing.issuedAt !== input.issuedAt) fail();
      return view(existing);
    }
    if (entries.size >= maxEntries) fail();
    const controller = new AbortController();
    const entry = { id: input.id, owner, request: input.request, issuedAt: input.issuedAt,
      status: 'running', progress: null, controller };
    entries.set(input.id, entry);
    const checkAuthorization = () => {
      if (controller.signal.aborted) return false;
      let allowed = false;
      try { allowed = isAuthorized() === true; } catch { /* 確認できない場合は停止する。 */ }
      if (!allowed) controller.abort(new Error('端末の依頼実行権限が失効しました。'));
      return allowed;
    };
    const authorizationTimer = setInterval(checkAuthorization, 1000);
    authorizationTimer.unref?.();
    const onWorkflowProgress = (event) => {
      if (entry.status !== 'running' || !checkAuthorization() || !event || typeof event !== 'object') return;
      const safe = (value) => typeof value === 'string' && /^[a-zA-Z0-9_-]{1,64}$/u.test(value) ? value : undefined;
      entry.progress = { phase: safe(event.phase), role: safe(event.role), status: safe(event.status) };
    };
    let execution;
    try { execution = run({ projectName: input.project, sessionId: input.session, request: input.request,
      signal: controller.signal, onWorkflowProgress }); }
    catch { execution = Promise.reject(); }
    entry.done = Promise.resolve(execution).then((result) => {
      checkAuthorization();
      entry.status = controller.signal.aborted ? 'cancelled' : result?.complete === false ? 'paused' : 'completed';
    }, () => { entry.status = controller.signal.aborted ? 'cancelled' : 'failed'; }).finally(() => {
      clearInterval(authorizationTimer);
      entry.finishedAt = now();
      delete entry.controller;
    });
    return view(entry);
  }
  async function dispose() {
    closed = true;
    for (const entry of entries.values()) if (entry.status === 'running') entry.controller.abort();
    await Promise.all([...entries.values()].map((entry) => entry.done));
    entries.clear();
  }
  return Object.freeze({ submit, dispose, get: (input) => view(find(input)), cancel: (input) => {
    const entry = find(input);
    if (entry.status === 'running') entry.controller.abort(new Error('依頼を取り消しました。'));
    return view(entry);
  } });
}
