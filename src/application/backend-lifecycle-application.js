import { canLaunchBackend, canStartBackend, validateBackendDescriptor, validateBackendInspection }
  from '../domain/backend-lifecycle.js';

const failure = (code) => Object.assign(new Error(code), { code });

// Port: inspect, reserveEndpoint, releaseEndpoint, launch, waitReady, stop, onExit, probe.
// launch は失敗時にプロセスを残さず、stop は渡された所有ハンドルだけを操作する。
// reserveEndpoint は競合しない予約を返し、launch はその予約を引き継ぐ。
export function createBackendLifecycleApplication({ entries, authorize, timeoutMs = 30_000, inspectionTimeoutMs = timeoutMs } = {}) {
  if (!Array.isArray(entries) || typeof authorize !== 'function'
      || !Number.isSafeInteger(timeoutMs) || timeoutMs < 1
      || !Number.isSafeInteger(inspectionTimeoutMs) || inspectionTimeoutMs < 1) throw new TypeError('Invalid backend lifecycle ports.');
  const backends = new Map();
  for (const { descriptor: raw, port, service } of entries) {
    const descriptor = validateBackendDescriptor(raw);
    // 既存の管理サービスがプロセス所有権と起動取消を保持する場合、その実装へ委譲する。
    // サービスと低水準ポートを同時登録して二重にプロセスを管理しない。
    if (service && (!canLaunchBackend(descriptor.mode) || port
        || ['getStatus', 'inspect', 'start', 'stop'].some((name) => typeof service[name] !== 'function'))) {
      throw new TypeError('Invalid delegated backend service.');
    }
    const methods = canLaunchBackend(descriptor.mode)
      ? ['inspect', 'reserveEndpoint', 'releaseEndpoint', 'launch', 'waitReady', 'stop', 'onExit']
      : ['inspect', 'probe'];
    if (backends.has(descriptor.id) || (!service && methods.some((name) => typeof port?.[name] !== 'function'))) {
      throw new TypeError('Invalid or duplicate backend registration.');
    }
    backends.set(descriptor.id, { descriptor, port, service, metadata: {}, condition: null, state: 'stopped', handle: null,
      pending: null, controller: null, unsubscribe: null, generations: 0, generationEpoch: 0, queue: Promise.resolve() });
  }
  const lookup = (id) => {
    const entry = backends.get(id);
    if (!entry) throw failure('BACKEND_UNKNOWN');
    return entry;
  };
  const snapshot = (entry) => {
    const native = entry.service?.getStatus();
    const state = native ? ({ running: 'waiting', starting: 'starting', stopped: entry.state === 'failed' ? 'failed' : 'stopped' })[native.state] : entry.state;
    if (!state) throw failure('BACKEND_INVALID_SERVICE_STATE');
    return { ...entry.descriptor, ...entry.metadata, condition: entry.condition,
      state: ['waiting', 'connected'].includes(state) && entry.generations ? 'generating' : state,
      owned: native ? Number.isSafeInteger(native.pid) && native.pid > 0 : entry.handle !== null,
      activeGenerations: entry.generations };
  };
  const enqueue = (entry, operation) => {
    const result = entry.queue.then(operation);
    entry.queue = result.catch(() => undefined);
    return result;
  };
  const permit = async (entry, action) => {
    if (await authorize({ id: entry.descriptor.id, mode: entry.descriptor.mode, action }) !== true) {
      throw failure('BACKEND_APPROVAL_REQUIRED');
    }
  };
  const resetGenerations = (entry) => { entry.generations = 0; entry.generationEpoch++; };
  // 中断を無視するポートがあっても呼び出し元を無期限に待たせない。
  const bounded = async (operation, controller, externalSignal, limit = timeoutMs) => {
    const signal = externalSignal ? AbortSignal.any([controller.signal, externalSignal]) : controller.signal;
    if (signal.aborted) throw failure('BACKEND_CANCELLED');
    let timer, abort;
    const interrupted = new Promise((_, reject) => {
      abort = () => reject(failure('BACKEND_CANCELLED'));
      signal.addEventListener('abort', abort, { once: true });
      timer = setTimeout(() => { reject(failure('BACKEND_TIMEOUT')); controller.abort(); }, limit);
    });
    try { return await Promise.race([Promise.resolve().then(() => operation(signal)), interrupted]); }
    finally { clearTimeout(timer); signal.removeEventListener('abort', abort); }
  };
  const clearHandle = (entry, handle) => {
    if (entry.handle !== handle) return;
    const unsubscribe = entry.unsubscribe;
    entry.unsubscribe = null;
    entry.handle = null;
    entry.generations = 0;
    entry.generationEpoch++;
    if (typeof unsubscribe === 'function') unsubscribe();
  };
  const inspect = async (entry, externalSignal) => {
    const result = await bounded((signal) => (entry.service ?? entry.port).inspect(entry.descriptor, { signal }),
      new AbortController(), externalSignal, inspectionTimeoutMs);
    const inspected = validateBackendInspection(result);
    entry.condition = inspected.condition;
    entry.metadata = { ...(inspected.version !== undefined ? { version: inspected.version } : {}),
      ...(inspected.storageRef !== undefined ? { storageRef: inspected.storageRef } : {}) };
    return entry.condition;
  };
  const stopOwned = async (entry) => {
    if (!canLaunchBackend(entry.descriptor.mode)) throw failure('BACKEND_NOT_OWNED');
    if (entry.pending) throw failure('BACKEND_OPERATION_PENDING');
    const handle = entry.handle;
    if (!handle) { entry.state = 'stopped'; return snapshot(entry); }
    entry.state = 'stopping';
    const controller = new AbortController();
    // 停止が期限後も進行している間は所有ハンドルを保持し、二重起動を防ぐ。
    const stopping = Promise.resolve().then(() => entry.port.stop(handle, { signal: controller.signal }))
      .then(() => { clearHandle(entry, handle); entry.state = 'stopped'; });
    entry.pending = stopping;
    void stopping.finally(() => { if (entry.pending === stopping) entry.pending = null; }).catch(() => {});
    try { await bounded(() => stopping, controller); }
    catch (error) { entry.state = 'failed'; throw error; }
    return snapshot(entry);
  };
  const startOwned = async (entry, signal) => {
    signal?.throwIfAborted();
    if (!canLaunchBackend(entry.descriptor.mode)) throw failure('BACKEND_NOT_OWNED');
    if (entry.pending) throw failure('BACKEND_OPERATION_PENDING');
    if (entry.handle) {
      if (entry.state === 'waiting' || entry.state === 'generating') return snapshot(entry);
      throw failure('BACKEND_RECOVERY_REQUIRED');
    }
    await permit(entry, 'start');
    if (!canStartBackend(await inspect(entry, signal))) throw failure('BACKEND_NOT_AVAILABLE');
    signal?.throwIfAborted();
    const controller = new AbortController();
    const cancel = () => controller.abort();
    signal?.addEventListener('abort', cancel, { once: true });
    entry.controller = controller;
    entry.state = 'starting';
    let reservation;
    try {
      const reserving = Promise.resolve().then(() => entry.port.reserveEndpoint(entry.descriptor, { signal: controller.signal }))
        .then(async (reserved) => {
          if (!reserved || typeof reserved !== 'object') throw failure('BACKEND_INVALID_RESERVATION');
          if (controller.signal.aborted) {
            await entry.port.releaseEndpoint(reserved);
            throw failure('BACKEND_CANCELLED');
          }
          return reserved;
        });
      entry.pending = reserving;
      void reserving.finally(() => { if (entry.pending === reserving) entry.pending = null; }).catch(() => {});
      reservation = await bounded(() => reserving, controller);
      // launch が中断を無視して遅れて成功した場合も、そのハンドルを回収する。
      const launching = Promise.resolve().then(() => entry.port.launch(entry.descriptor, reservation, { signal: controller.signal }))
        .then(async (handle) => {
          if (!handle || typeof handle !== 'object') throw failure('BACKEND_INVALID_HANDLE');
          entry.handle = handle;
          if (controller.signal.aborted) {
            await entry.port.stop(handle, { signal: new AbortController().signal });
            clearHandle(entry, handle);
            entry.state = 'stopped';
            throw failure('BACKEND_CANCELLED');
          }
          const unsubscribe = entry.port.onExit(handle, () => {
            if (entry.handle !== handle) return;
            clearHandle(entry, handle);
            if (entry.state !== 'stopping') entry.state = 'failed';
            entry.controller?.abort();
          });
          if (entry.handle === handle) entry.unsubscribe = unsubscribe;
          else if (typeof unsubscribe === 'function') unsubscribe();
          return handle;
        }).finally(() => entry.port.releaseEndpoint(reservation));
      entry.pending = launching;
      void launching.finally(() => { if (entry.pending === launching) entry.pending = null; }).catch(() => {});
      const handle = await bounded(() => launching, controller);
      entry.state = 'waiting';
      const ready = await bounded((signal) => entry.port.waitReady(handle, { signal }), controller);
      if (ready === false) throw failure('BACKEND_NOT_READY');
      if (entry.handle !== handle) throw failure('BACKEND_EXITED');
      return snapshot(entry);
    } catch (error) {
      controller.abort();
      entry.state = 'failed';
      if (entry.handle && !entry.pending) {
        try { await stopOwned(entry); } catch { entry.state = 'failed'; }
      }
      throw error;
    } finally {
      signal?.removeEventListener('abort', cancel);
      if (entry.controller === controller) entry.controller = null;
    }
  };
  return Object.freeze({
    status: (id) => snapshot(lookup(id)),
    inspect: (id) => { const entry = lookup(id); return enqueue(entry, async () => {
      await inspect(entry); return snapshot(entry);
    }); },
    start: (id, { signal } = {}) => {
      const entry = lookup(id);
      if (entry.service) return (async () => {
        await permit(entry, 'start');
        try {
          if (entry.service.getStatus().state === 'stopped') resetGenerations(entry);
          const result = await entry.service.start();
          entry.state = 'stopped';
          return result;
        } catch (error) { entry.state = 'failed'; throw error; }
      })();
      return enqueue(entry, () => startOwned(entry, signal));
    },
    stop: async (id) => {
      const entry = lookup(id);
      if (!canLaunchBackend(entry.descriptor.mode)) throw failure('BACKEND_NOT_OWNED');
      await permit(entry, 'stop');
      // stop をキューの後ろに置かず、既存サービスの起動取消を直ちに伝える。
      if (entry.service) {
        const result = await entry.service.stop();
        entry.state = 'stopped'; resetGenerations(entry);
        return result;
      }
      entry.controller?.abort();
      return enqueue(entry, () => stopOwned(entry));
    },
    restart: async (id) => {
      const entry = lookup(id);
      await permit(entry, 'restart');
      if (!canLaunchBackend(entry.descriptor.mode)) throw failure('BACKEND_NOT_OWNED');
      if (entry.service) {
        await permit(entry, 'stop');
        await permit(entry, 'start');
        await entry.service.stop();
        resetGenerations(entry);
        return entry.service.start();
      }
      entry.controller?.abort();
      return enqueue(entry, async () => {
        await stopOwned(entry);
        return startOwned(entry);
      });
    },
    recover: (id) => { const entry = lookup(id); return enqueue(entry, async () => {
      await permit(entry, 'recover');
      if (entry.service) {
        if (entry.service.getStatus().state !== 'stopped') throw failure('BACKEND_RECOVERY_REQUIRED');
        await permit(entry, 'start');
        resetGenerations(entry);
        return entry.service.start();
      }
      if (entry.handle || entry.pending) throw failure('BACKEND_RECOVERY_REQUIRED');
      return startOwned(entry);
    }); },
    connect: (id, { signal } = {}) => { const entry = lookup(id); return enqueue(entry, async () => {
      if (signal !== undefined && !(signal instanceof AbortSignal)) throw new TypeError('Invalid backend cancellation signal.');
      signal?.throwIfAborted();
      if (canLaunchBackend(entry.descriptor.mode)) throw failure('BACKEND_NOT_EXTERNAL');
      await permit(entry, 'connect');
      signal?.throwIfAborted();
      if (!canStartBackend(await inspect(entry, signal))) throw failure('BACKEND_NOT_AVAILABLE');
      const connected = await bounded((signal) => entry.port.probe(entry.descriptor, { signal }), new AbortController(), signal);
      signal?.throwIfAborted();
      if (connected !== true) throw failure('BACKEND_NOT_READY');
      entry.state = 'connected';
      return snapshot(entry);
    }); },
    disconnect: (id) => { const entry = lookup(id); return enqueue(entry, async () => {
      if (canLaunchBackend(entry.descriptor.mode)) throw failure('BACKEND_NOT_EXTERNAL');
      entry.state = 'stopped'; entry.generations = 0; entry.generationEpoch++; return snapshot(entry);
    }); },
    beginGeneration: (id) => {
      const entry = lookup(id);
      if (!['waiting', 'generating', 'connected'].includes(snapshot(entry).state)) throw failure('BACKEND_NOT_READY');
      entry.generations++;
      const epoch = entry.generationEpoch;
      if (entry.state !== 'connected') entry.state = 'generating';
      let released = false;
      return () => {
        if (released) return;
        released = true;
        if (epoch !== entry.generationEpoch) return;
        entry.generations = Math.max(0, entry.generations - 1);
        if (!entry.generations && entry.state === 'generating') entry.state = 'waiting';
      };
    },
  });
}
