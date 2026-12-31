// 許可済み取得だけを記録する。配布物の再照合は各取得アダプターが行う。
export function createAcquisitionRecovery({ read, write, notify = () => {}, now = Date.now, schedule = setTimeout,
  cancelTimer = clearTimeout } = {}) {
  if (![read, write].every(port => typeof port === 'function')) throw new TypeError('Recovery storage is required.');
  let records, loading, writes = Promise.resolve(), stopping = false, timer;
  const handlers = new Map(), active = new Map(), recovering = new Set(), liveStages = new Set(), waiting = [], origins = new Set();
  const load = () => loading ??= (async () => {
    const data = await read();
    if (data && (data.version !== 1 || !Array.isArray(data.records))) throw new Error('Invalid acquisition journal.');
    records = new Map((data?.records ?? []).map(record => {
      if (!record || typeof record.key !== 'string' || typeof record.kind !== 'string'
          || typeof record.identity !== 'string' || typeof record.origin !== 'string') throw new Error('Invalid acquisition record.');
      return [record.key, record];
    }));
  })();
  const persist = () => {
    const snapshot = structuredClone({ version: 1, records: [...records.values()] });
    const operation = writes.then(() => write(snapshot));
    writes = operation.catch(() => {});
    return operation;
  };
  const emit = (key, state) => { try { notify({ key, state }); } catch {} };
  function pump() {
    if (stopping) return;
    for (let i = 0; i < waiting.length && origins.size < 3;) {
      const task = waiting[i];
      if (origins.has(task.origin)) { i++; continue; }
      waiting.splice(i, 1); origins.add(task.origin); task.start();
    }
  }
  function slot(origin, signal, action) {
    return new Promise((resolve, reject) => {
      const task = { origin, start: () => {
        signal.removeEventListener('abort', abort);
        Promise.resolve().then(() => { signal.throwIfAborted(); return action(); }).then(resolve, reject)
          .finally(() => { origins.delete(origin); pump(); });
      } };
      const abort = () => { const index = waiting.indexOf(task); if (index >= 0) waiting.splice(index, 1); reject(signal.reason); };
      if (signal.aborted) return abort();
      signal.addEventListener('abort', abort, { once: true }); waiting.push(task); pump();
    });
  }
  const transient = error => ['ASSET_HTTP_UNAVAILABLE', 'ECONNRESET', 'ETIMEDOUT', 'EAI_AGAIN', 'UND_ERR_CONNECT_TIMEOUT', 'UND_ERR_SOCKET']
    .includes(error?.code ?? error?.cause?.code) || error?.name === 'TimeoutError'
    || (error instanceof TypeError && /fetch failed|network/iu.test(error.message));
  async function run(spec, action, { signal } = {}) {
    await load();
    if (stopping) throw new Error('Acquisition service is stopping.');
    const { key, kind, identity, origin, payload = {} } = spec;
    if (![key, kind, identity, origin].every(value => typeof value === 'string' && value.length > 0)
        || typeof action !== 'function' || active.has(key)) throw new Error('Invalid or active acquisition.');
    const prior = records.get(key);
    if (prior && prior.identity !== identity && prior.state !== 'blocked') {
      throw Object.assign(new Error('Acquisition identity changed.'), { code: 'ACQUISITION_CHANGED' });
    }
    const controller = new AbortController();
    const combined = signal ? AbortSignal.any([signal, controller.signal]) : controller.signal;
    const entry = { controller, promise: null };
    active.set(key, entry);
    records.set(key, { key, kind, identity, origin, payload, state: 'queued',
      attempts: prior?.state === 'blocked' ? 0 : prior?.attempts ?? 0, nextAttempt: 0 });
    const operation = (async () => {
      await persist();
      try {
        const result = await slot(origin, combined, async () => {
          const record = records.get(key); if (!record) throw new Error('Acquisition cancelled.');
          record.state = 'running'; record.attempts++; await persist(); emit(key, prior ? 'resumed' : 'running');
          return action(combined);
        });
        records.delete(key); await persist(); emit(key, 'complete'); return result;
      } catch (error) {
        const record = records.get(key);
        if (record) {
          if (stopping) record.state = 'queued';
          else if (combined.aborted) { records.delete(key); }
          else if (transient(error) && record.attempts < 4) {
            record.state = 'waiting'; record.nextAttempt = now() + Math.min(300000, 5000 * 2 ** (record.attempts - 1));
          } else { record.state = 'blocked'; emit(key, 'blocked'); }
          await persist();
        }
        throw error;
      }
    })();
    entry.promise = operation;
    try { return await operation; } finally {
      active.delete(key); arm();
      if (!stopping && [...records.values()].some(r => r.kind.startsWith('setup-') && !liveStages.has(r.key) && !recovering.has(r.key)
          && r.state === 'queued')) queueMicrotask(() => { void resume().catch(() => {}); });
    }
  }
  function arm() {
    if (timer) cancelTimer(timer);
    if (stopping || !records) return;
    const next = [...records.values()].filter(r => r.state === 'waiting' && !active.has(r.key))
      .reduce((min, r) => Math.min(min, r.nextAttempt), Infinity);
    if (Number.isFinite(next)) { timer = schedule(() => { void resume().catch(() => {}); }, Math.max(0, next - now())); timer?.unref?.(); }
  }
  async function resume() {
    await load(); if (stopping) return;
    const eligible = r => ['queued', 'running', 'waiting'].includes(r.state) && r.nextAttempt <= now()
      && !active.has(r.key) && !recovering.has(r.key) && !liveStages.has(r.key);
    const recover = async record => {
      recovering.add(record.key);
      const handler = handlers.get(record.kind);
      try {
        if (!handler) throw new Error('Unknown acquisition kind.');
        await handler(structuredClone(record));
        if (record.kind.startsWith('setup-') && records.get(record.key) === record) {
          records.delete(record.key); await persist();
        }
      }
      catch (error) {
        if (stopping) return;
        if (!active.has(record.key) && records.get(record.key) === record && record.state !== 'waiting') {
          if (transient(error) && record.attempts < 4) {
            record.attempts++; record.state = 'waiting'; record.nextAttempt = now() + 5000 * 2 ** (record.attempts - 1);
          } else { record.state = 'blocked'; emit(record.key, 'blocked'); }
          await persist();
        }
      } finally { recovering.delete(record.key); }
    };
    await Promise.allSettled([...records.values()].filter(r => eligible(r) && !r.kind.startsWith('setup-')).map(recover));
    await Promise.allSettled([...records.values()].filter(r => eligible(r) && r.kind.startsWith('setup-')).map(async record => {
      const dependency = record.payload?.dependsOn;
      const related = [...records.values()].filter(r => typeof dependency === 'string'
        && (dependency.endsWith('*') ? r.key.startsWith(dependency.slice(0, -1)) : r.key === dependency));
      if (related.some(r => r.state === 'blocked')) {
        record.state = 'blocked'; await persist(); emit(record.key, 'blocked'); return;
      }
      if (related.length) return;
      await recover(record);
    }));
    arm();
  }
  return Object.freeze({ run, resume,
    async stage(specs) {
      await load();
      if (stopping || !Array.isArray(specs) || specs.some(s => !s || !s.kind?.startsWith('setup-')
          || !s.key?.startsWith('setup:') || liveStages.has(s.key)
          || (records.has(s.key) && records.get(s.key).state !== 'blocked'))
          || new Set(specs.map(s => s.key)).size !== specs.length) throw new Error('Invalid or active setup queue.');
      for (const spec of specs) {
        records.set(spec.key, { ...spec, state: 'queued', attempts: 0, nextAttempt: 0 }); liveStages.add(spec.key);
      }
      await persist();
    },
    async finishStage(key) {
      await load(); if (stopping) return;
      liveStages.delete(key); records.delete(key); await persist();
    },
    async releaseStages(keys, cancelled) {
      await load(); if (stopping) return;
      const abort = [];
      for (const key of keys) {
        liveStages.delete(key);
        if (!cancelled) continue;
        const dependency = records.get(key)?.payload?.dependsOn;
        if (typeof dependency === 'string') {
          for (const child of [...records.keys()].filter(candidate =>
            dependency.endsWith('*') ? candidate.startsWith(dependency.slice(0, -1)) : candidate === dependency)) {
            records.delete(child); if (active.has(child)) abort.push(active.get(child).controller);
          }
        }
        records.delete(key);
      }
      await persist();
      for (const controller of abort) controller.abort();
      if (!cancelled) void resume().catch(() => {});
    },
    register(kind, handler) { if (handlers.has(kind)) throw new Error('Duplicate recovery handler.'); handlers.set(kind, handler); },
    async cancel(key) { await load(); if (stopping) return; records.delete(key); await persist(); active.get(key)?.controller.abort(); emit(key, 'cancelled'); },
    async list() { await load(); return structuredClone([...records.values()]); },
    async shutdown() { stopping = true; if (timer) cancelTimer(timer); for (const entry of active.values()) entry.controller.abort();
      await Promise.allSettled([...active.values()].map(entry => entry.promise)); await writes; },
  });
}
