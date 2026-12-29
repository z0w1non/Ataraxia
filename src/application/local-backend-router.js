// 会話用に所有するプロセスは一つに限定し、媒体処理の退避も同じ所有者へ委譲する。
export function createLocalBackendRouter({ backends, getPreferred } = {}) {
  if (!backends || typeof getPreferred !== 'function' || !Object.keys(backends).length) throw new TypeError('Backend ports required.');
  let owner = null, starting = null, stopping = null;
  const get = id => {
    if (!Object.hasOwn(backends, id)) throw new TypeError('Unknown local backend.');
    return backends[id];
  };
  const current = () => owner ?? getPreferred();
  const pending = () => Object.assign(new Error('Another local backend is running.'), { code: 'BACKEND_OPERATION_PENDING' });
  const start = async id => {
    const backend = get(id);
    if (stopping || (starting && starting.id !== id)) throw pending();
    if (starting) return starting.promise;
    if (owner && owner !== id && get(owner).getStatus().state !== 'stopped') {
      throw pending();
    }
    owner = id;
    let operation;
    try {
      operation = Promise.resolve(backend.start());
      starting = { id, promise: operation };
      return await operation;
    }
    finally {
      if (starting?.promise === operation) starting = null;
      if (!stopping && owner === id && backend.getStatus().state === 'stopped') owner = null;
    }
  };
  const stop = async id => {
    const backend = get(id);
    if (stopping) {
      if (stopping.id !== id) throw pending();
      return stopping.promise;
    }
    if (starting && starting.id !== id) throw pending();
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
  const raw = Object.freeze({
    getLifecycleStatus: () => get(current()).getLifecycleStatus(),
    getOwnedEndpoint: () => get(current()).getOwnedEndpoint(),
    beginGeneration: () => get(current()).beginGeneration(),
    start: (id = current()) => start(id), stop: (id = current()) => stop(id),
    restart: async () => { const id = current(); await stop(id); return start(id); },
    recover: () => get(current()).recover(),
  });
  return Object.freeze({ raw, forBackend: (guarded, id) => Object.freeze({ ...guarded,
    getStatus: () => get(id).getStatus(),
    start: () => guarded.start(id), stop: () => guarded.stop(id),
    getOwnedEndpoint: () => get(id).getOwnedEndpoint(),
  }), start, stop });
}
