import { createBackendLifecycleApplication } from '../application/backend-lifecycle-application.js';
import { createComfyUiProcessPort } from '../platform/comfyui-process-port.js';
import { createComfyUiWorkspace } from '../platform/comfyui-workspace.js';
import { createComfyImageHttpPort } from '../platform/comfy-image-http-port.js';

export function createComfyUiRuntime({ installer, workspace, authorize, processPorts = {} } = {}) {
  if (typeof installer?.inspect !== 'function' || typeof authorize !== 'function') throw new TypeError('ComfyUI runtime ports are required.');
  const port = createComfyUiProcessPort({ ...processPorts,
    inspectInstallation: options => installer.inspect('comfyui-nvidia', options),
    prepareWorkspace: createComfyUiWorkspace(workspace) });
  // 展開済み Python 環境の全ファイル照合は起動待機と別の期限で行う。
  const lifecycle = createBackendLifecycleApplication({ authorize, timeoutMs: 180000, inspectionTimeoutMs: 600000, entries: [{
    descriptor: { id: 'comfyui-nvidia', mode: 'managed', capabilities: ['image'], version: null, storageRef: 'comfyui-nvidia' }, port
  }] });
  const http = createComfyImageHttpPort({ ensure: async () => port.getConnection(),
    verifyConnection: connection => port.verifyConnection(connection) });
  return Object.freeze({
    lifecycle,
    unload: connection => http.unload(connection),
    async ensure({ signal } = {}) {
      signal?.throwIfAborted();
      await lifecycle.start('comfyui-nvidia', { signal });
      signal?.throwIfAborted();
      const connection = port.getConnection();
      if (!connection || !await port.verifyConnection(connection, { signal })) throw new Error('ComfyUI listener is unavailable.');
      return connection;
    },
    verifyConnection: connection => port.verifyConnection(connection)
  });
}

// 手動起動と生成は同じ所有バックエンドを共有する。生成中の停止は拒否する。
export function createManagedComfyService({ createRuntime, selectGpu, getMemoryMode = () => 'automatic' } = {}) {
  if (![createRuntime, selectGpu, getMemoryMode].every(port => typeof port === 'function')) throw new TypeError('Backend management ports are required.');
  let runtime = null, gpu = null, mode = null, manual = false, leases = 0, unloadPending = false, queue = Promise.resolve(), closing;
  let shutdown = new AbortController();
  const enqueue = operation => {
    const result = queue.then(operation);
    queue = result.catch(() => {});
    return result;
  };
  const status = () => ({ state: leases ? 'generating' : runtime?.lifecycle.status('comfyui-nvidia').state ?? 'stopped',
    manual, activeGenerations: leases, gpu });
  async function ensure(id, signal) {
    signal = signal ? AbortSignal.any([signal, shutdown.signal]) : shutdown.signal;
    signal?.throwIfAborted();
    if (!/^GPU-[A-Za-z0-9-]+$/u.test(id ?? '')) throw new TypeError('A verified GPU is required.');
    const requestedMode = getMemoryMode();
    if (!['automatic', 'low_memory'].includes(requestedMode)) throw new TypeError('Invalid memory mode.');
    if (runtime && gpu !== id) throw Object.assign(new Error('Backend GPU is in use.'), { code: 'MEDIA_BACKEND_BUSY' });
    if (runtime && mode !== requestedMode) throw Object.assign(new Error('Restart the managed backend to apply the memory mode.'), { code: 'MEDIA_BACKEND_MODE_CHANGED' });
    if (!runtime) { runtime = createRuntime(id, requestedMode); gpu = id; mode = requestedMode; }
    try { return await runtime.ensure({ signal }); }
    catch (error) {
      if (!leases && !manual) { await runtime.lifecycle.stop('comfyui-nvidia'); runtime = null; gpu = null; mode = null; }
      throw error;
    }
  }
  async function stop() {
    if (leases) throw Object.assign(new Error('Backend has active generations.'), { code: 'MEDIA_BACKEND_BUSY' });
    if (runtime) await runtime.lifecycle.stop('comfyui-nvidia');
    runtime = null; gpu = null; mode = null; manual = false;
    return status();
  }
  async function start() {
    if (runtime) { await ensure(gpu); manual = true; return status(); }
    const id = await selectGpu();
    await ensure(id);
    manual = true;
    return status();
  }
  return Object.freeze({
    status,
    start: () => enqueue(start),
    stop: () => enqueue(stop),
    restart: () => enqueue(async () => { await stop(); return start(); }),
    acquire: (id, { signal, unloadAfter = false } = {}) => enqueue(async () => {
      const connection = await ensure(id, signal);
      leases++;
      unloadPending ||= unloadAfter;
      const owner = runtime;
      let released = false;
      return Object.freeze({ connection, verifyConnection: value => owner.verifyConnection(value),
        release: () => enqueue(async () => {
          if (released) return;
          released = true;
          if (shutdown.signal.aborted || runtime !== owner) return;
          leases--;
          if (!leases) {
            const unload = unloadPending; unloadPending = false;
            if (!manual) await stop();
            else if (unload) await owner.unload(connection);
          }
        }) });
    }),
    close: () => {
      if (!closing) {
        shutdown.abort();
        closing = enqueue(async () => {
          if (runtime) await runtime.lifecycle.stop('comfyui-nvidia');
          runtime = null; gpu = null; mode = null; manual = false; leases = 0;
          return status();
        });
        void closing.then(() => { shutdown = new AbortController(); closing = undefined; }, () => { closing = undefined; });
      }
      return closing;
    }
  });
}

// GPU ごとに所有バックエンドを分け、手動操作は全体の実行状態と照合する。
export function createManagedComfyDeviceService({ createRuntime, selectGpu, getMemoryMode = () => 'automatic' } = {}) {
  if (![createRuntime, selectGpu, getMemoryMode].every(port => typeof port === 'function')) throw new TypeError('Backend management ports are required.');
  const services = new Map();
  let manualGpu = null, pending = 0, chain = Promise.resolve(), closing;
  const shutdown = new AbortController();
  const serial = operation => {
    const result = chain.then(operation);
    chain = result.catch(() => {});
    return result;
  };
  function service(id) {
    shutdown.signal.throwIfAborted();
    if (typeof id !== 'string' || !/^GPU-[A-Za-z0-9-]+$/u.test(id)) throw new TypeError('A verified GPU is required.');
    if (!services.has(id)) services.set(id, createManagedComfyService({
      createRuntime, selectGpu: async () => id, getMemoryMode
    }));
    return services.get(id);
  }
  function status() {
    const states = [...services.values()].map(item => item.status());
    const activeGenerations = states.reduce((sum, item) => sum + item.activeGenerations, 0);
    const running = states.find(item => item.state !== 'stopped');
    return { state: activeGenerations ? 'generating' : pending ? 'starting' : running?.state ?? 'stopped',
      manual: manualGpu !== null, activeGenerations, gpu: manualGpu ?? running?.gpu ?? null };
  }
  async function stop() {
    if (pending || status().activeGenerations) throw Object.assign(new Error('Backend has active generations.'), { code: 'MEDIA_BACKEND_BUSY' });
    for (const item of services.values()) await item.stop();
    manualGpu = null;
    return status();
  }
  async function start() {
    if (manualGpu) return status();
    const id = await selectGpu();
    await service(id).start();
    shutdown.signal.throwIfAborted();
    manualGpu = id;
    return status();
  }
  return Object.freeze({ status, start: () => serial(start), stop: () => serial(stop),
    restart: () => serial(async () => { await stop(); return start(); }),
    async acquire(id, options = {}) {
      // 全体ロックは受付だけに使い、各GPUの起動と解放は個別の直列化に委ねる。
      const target = await serial(() => { const item = service(id); pending++; return item; });
      try {
        const lease = await target.acquire(id, options);
        return Object.freeze({ connection: lease.connection, verifyConnection: lease.verifyConnection,
          release: () => lease.release() });
      } finally { await serial(() => { pending--; }); }
    }, close: () => {
      if (!closing) {
        shutdown.abort();
        closing = Promise.allSettled([...services.values()].map(item => item.close())).then(results => {
          const failures = results.filter(result => result.status === 'rejected').map(result => result.reason);
          if (failures.length) throw new AggregateError(failures, 'Managed backend shutdown failed.');
          manualGpu = null;
          return status();
        });
      }
      return closing;
    } });
}
