// 会話用に所有するプロセスは一つに限定し、メディア処理の退避も同じ所有者へ委譲する。
export function createLocalBackendRouter({ backends, getPreferred } = {}) {
  if (!backends || typeof getPreferred !== 'function' || !Object.keys(backends).length) throw new TypeError('Backend ports required.');
  let owner = null, starting = null, stopping = null, shutdownPromise = null, closing = false;
  const get = id => {
    if (!Object.hasOwn(backends, id)) throw new TypeError('Unknown local backend.');
    return backends[id];
  };
  const current = () => owner ?? getPreferred();
  const pending = () => Object.assign(new Error('Another local backend is running.'), { code: 'BACKEND_OPERATION_PENDING' });
  const start = async (id, method = 'start') => {
    const backend = get(id);
    if (closing || stopping || (starting && starting.id !== id)) throw pending();
    if (starting) return starting.promise;
    if (owner && owner !== id && get(owner).getStatus().state !== 'stopped') {
      throw pending();
    }
    owner = id;
    let operation;
    try {
      operation = Promise.resolve(backend[method]());
      starting = { id, promise: operation };
      return await operation;
    }
    finally {
      if (starting?.promise === operation) starting = null;
      if (!stopping && owner === id && backend.getStatus().state === 'stopped') owner = null;
    }
  };
  const stop = async id => {
    if (id == null) return;
    const backend = get(id);
    // 他の所有者の起動・停止中でも、未所有のバックエンドの停止は何もしない。
    if (owner !== id && starting?.id !== id && stopping?.id !== id) return;
    if (stopping) {
      if (stopping.id !== id) throw pending();
      return stopping.promise;
    }
    if (starting && starting.id !== id) throw pending();
    // 所有していないバックエンドの停止で、実行中の所有者を妨げない。
    if (owner !== id && !starting) return;
    const previousStart = starting?.promise;
    let stopOperation;
    try { stopOperation = Promise.resolve(backend.stop()); }
    catch (error) { stopOperation = Promise.reject(error); }
    const operation = (async () => {
      let stopped = false;
      try { const result = await stopOperation; stopped = true; return result; }
      finally {
        // 起動取消が完了するまで別の所有プロセスを起動しない。
        if (previousStart) await Promise.allSettled([previousStart]);
        if (stopped && previousStart && backend.getStatus().state !== 'stopped') await backend.stop();
        if (owner === id && backend.getStatus().state === 'stopped') owner = null;
      }
    })();
    stopping = { id, promise: operation };
    try { return await operation; }
    finally { if (stopping?.promise === operation) stopping = null; }
  };
  const shutdown = () => {
    if (shutdownPromise) return shutdownPromise;
    closing = true;
    shutdownPromise = (async () => {
      // 既存の停止を共有し、起動中なら取消を先に伝える。
      let failure;
      if (stopping) {
        try { await stop(stopping.id); } catch (error) { failure = error; }
      }
      try {
        if (starting) await stop(starting.id);
        else if (owner) await stop(owner);
      } catch (error) {
        if (failure) throw new AggregateError([failure, error], 'Local backend shutdown failed.');
        throw error;
      }
      if (failure) throw failure;
    })();
    return shutdownPromise;
  };
  const raw = Object.freeze({
    getLifecycleStatus: () => current() == null ? { state: 'stopped', owned: false, activeGenerations: 0 } : get(current()).getLifecycleStatus(),
    getOwnedEndpoint: () => current() == null ? null : get(current()).getOwnedEndpoint(),
    getOwnedModelIdentity: () => current() == null ? null : get(current()).getOwnedModelIdentity?.() ?? null,
    beginGeneration: () => get(current()).beginGeneration(),
    start: (id = current()) => start(id), stop: (id = current()) => stop(id),
    restart: async () => { const id = current(); await stop(id); return start(id); },
    recover: () => start(current(), 'recover'), shutdown,
  });
  return Object.freeze({ raw, forBackend: (guarded, id) => Object.freeze({ ...guarded,
    getStatus: () => get(id).getStatus(),
    start: () => getPreferred() === id ? guarded.start(id) : Promise.reject(Object.assign(new Error('Select the matching connection profile first.'), { code: 'BACKEND_NOT_SELECTED' })),
    stop: () => guarded.stop(id),
    getOwnedEndpoint: () => get(id).getOwnedEndpoint(),
  }), start, stop });
}
