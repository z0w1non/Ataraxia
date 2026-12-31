import { validateMediaCheckpoint } from '../domain/media-checkpoint.js';
import { validateMediaJobStage } from '../domain/media-job-stage.js';
import { mediaCapacityFailureReason } from '../domain/media-capacity.js';

// 実行と永続化は Port に委ね、再起動時に未完了ジョブを自動再開しない。
export function createMediaJobQueue({ store, execute, createId, now, concurrency = 1, onCompleted = () => {} } = {}) {
  if (![store?.read, store?.save, execute, createId, now].every(port => typeof port === 'function')
      || !Number.isSafeInteger(concurrency) || concurrency < 1 || concurrency > 4) throw new TypeError('Media job ports are required.');
  const active = new Map(), tasks = new Map(), waiters = new Map();
  let state, chain = Promise.resolve(), initialized, closed = false, scheduled = false;
  const clone = value => structuredClone(value);
  const serial = operation => {
    const result = chain.then(operation);
    chain = result.catch(() => {});
    return result;
  };
  async function persist(next) {
    const revision = await store.save(next.jobs, state.revision);
    state = { revision, jobs: next.jobs };
  }
  function initialize() {
    if (!initialized) initialized = serial(async () => {
      state = await store.read();
      const next = clone(state);
      let changed = false;
      for (const job of next.jobs) {
        if (['queued', 'running', 'cancelling'].includes(job.status)) {
          job.status = 'interrupted'; job.updated = now(); changed = true;
        }
      }
      if (changed) await persist(next);
    });
    return initialized;
  }
  function settle(job) {
    const waiting = waiters.get(job.id);
    if (!waiting) return;
    waiters.delete(job.id);
    for (const { resolve } of waiting) resolve(clone(job));
  }
  function schedule() {
    if (scheduled || closed) return;
    scheduled = true;
    queueMicrotask(() => {
      scheduled = false;
      void pump().catch(failQueue);
    });
  }
  function failQueue(error) {
    closed = true;
    for (const controller of active.values()) controller.abort();
    for (const waiting of waiters.values()) for (const { reject } of waiting) reject(error);
    waiters.clear();
  }
  async function pump() {
    await initialize();
    await serial(async () => {
      while (!closed && active.size < concurrency) {
        const job = state.jobs.filter(item => item.status === 'queued')
          .sort((a, b) => b.priority - a.priority || a.sequence - b.sequence)[0];
        if (!job) break;
        const next = clone(state), running = next.jobs.find(item => item.id === job.id);
        running.status = 'running'; running.updated = now(); running.started = running.updated; running.attempt++;
        await persist(next);
        const controller = new AbortController();
        // 保存待ちの間に終了した場合も、実行を開始せず中断として確定する。
        if (closed) controller.abort();
        active.set(job.id, controller);
        const task = run(clone(running), controller);
        tasks.set(job.id, task);
        void task.catch(failQueue).finally(() => tasks.delete(job.id));
      }
    });
  }
  async function run(job, controller) {
    let result, failure, failureReason;
    const update = operation => serial(async () => {
      controller.signal.throwIfAborted();
      const next = clone(state), record = next.jobs.find(item => item.id === job.id);
      if (record?.status !== 'running') throw new Error('Media job is not running.');
      operation(record); record.updated = now(); await persist(next);
    });
    const checkpoint = (name, reference) => {
      const validated = validateMediaCheckpoint(name, reference);
      return update(record => {
        record.checkpoints ??= {};
        if (Object.hasOwn(record.checkpoints, name)
            && JSON.stringify(record.checkpoints[name]) !== JSON.stringify(validated)) throw new Error('Checkpoint already exists.');
        if (!Object.hasOwn(record.checkpoints, name) && Object.keys(record.checkpoints).length >= 64) throw new Error('Too many checkpoints.');
        record.checkpoints[name] = validated;
      });
    };
    const reportProgress = percent => {
      if (!Number.isSafeInteger(percent) || percent < 0 || percent > 100) throw new TypeError('Invalid media progress.');
      return update(record => {
        if (percent < (record.progress ?? 0)) throw new Error('Media progress cannot go backwards.');
        record.progress = percent;
      });
    };
    const reportStage = stage => {
      const validated = validateMediaJobStage(stage);
      return update(record => { record.stage = validated; });
    };
    try {
      controller.signal.throwIfAborted();
      result = await execute(job.request, { signal: controller.signal, jobId: job.id,
        checkpoints: clone(job.checkpoints ?? {}), checkpoint, reportProgress, reportStage });
      controller.signal.throwIfAborted();
    }
    catch (error) {
      failure = error?.code === 'MEDIA_RESOURCE_BUSY' && error.reason === 'conversation_priority'
        ? 'MEDIA_CONVERSATION_PRIORITY' : typeof error?.code === 'string' ? error.code : 'MEDIA_JOB_FAILED';
      if (failure === 'MEDIA_CAPACITY_UNAVAILABLE') failureReason = mediaCapacityFailureReason(error.assessment);
    }
    try {
      await serial(async () => {
        const next = clone(state), record = next.jobs.find(item => item.id === job.id);
        record.status = controller.signal.aborted
          ? (closed && record.status !== 'cancelling' ? 'interrupted' : 'cancelled')
          : failure ? 'failed' : 'completed';
        record.updated = now();
        if (record.status === 'completed') { record.result = result; record.progress = 100; }
        if (record.status === 'failed') {
          record.error = failure;
          if (failureReason) record.failureReason = failureReason;
        }
        await persist(next);
        settle(record);
        if (record.status === 'completed') {
          try { onCompleted(); } catch { /* 通知の失敗で保存結果を変更しない。 */ }
        }
      });
    } finally { active.delete(job.id); schedule(); }
  }
  async function change(id, action) {
    await initialize();
    return serial(async () => {
      const next = clone(state), job = next.jobs.find(item => item.id === id);
      if (!job) throw new Error('Unknown media job.');
      await action(job);
      job.updated = now();
      await persist(next);
      if (['cancelled', 'interrupted'].includes(job.status)) settle(job);
      return clone(job);
    });
  }
  return Object.freeze({
    async enqueue(request, { priority = 0, id: reservedId } = {}) {
      await initialize();
      if (closed || state.jobs.length >= 10000 || !Number.isSafeInteger(priority) || priority < -100 || priority > 100
          || !request || typeof request !== 'object' || JSON.stringify(request).length > 64000) throw new TypeError('Invalid media job.');
      const job = await serial(async () => {
        if (closed) throw new Error('Media queue is closed.');
        if (state.jobs.length >= 10000) throw new TypeError('Invalid media job.');
        const next = clone(state), id = reservedId ?? createId();
        if (typeof id !== 'string' || !/^[a-zA-Z0-9-]{1,80}$/u.test(id) || next.jobs.some(item => item.id === id)) throw new Error('Invalid media job ID.');
        const time = now();
        const entry = { id, request: clone(request), priority, sequence: Math.max(-1, ...next.jobs.map(item => item.sequence)) + 1,
          status: 'queued', attempt: 0, created: time, updated: time };
        next.jobs.push(entry); await persist(next); return clone(entry);
      });
      schedule(); return job;
    },
    async list() { await initialize(); return serial(() => clone(state.jobs)); },
    async wait(id) {
      await initialize();
      let promise;
      await serial(() => {
        const job = state.jobs.find(item => item.id === id);
        if (!job) throw new Error('Unknown media job.');
        if (!['queued', 'running', 'cancelling'].includes(job.status)) { promise = Promise.resolve(clone(job)); return; }
        promise = new Promise((resolve, reject) => { const list = waiters.get(id) ?? []; list.push({ resolve, reject }); waiters.set(id, list); });
      });
      return promise;
    },
    async cancel(id) {
      return change(id, job => {
        if (job.status === 'queued' || job.status === 'interrupted') job.status = 'cancelled';
        else if (job.status === 'running') { job.status = 'cancelling'; active.get(id)?.abort(); }
      });
    },
    async retry(id) {
      if (closed) throw new Error('Media queue is closed.');
      const job = await change(id, entry => {
        if (closed) throw new Error('Media queue is closed.');
        if (!['failed', 'cancelled', 'interrupted'].includes(entry.status)) throw new Error('Media job cannot be retried.');
        entry.status = 'queued'; delete entry.error; delete entry.failureReason; delete entry.result; delete entry.progress; delete entry.started; delete entry.stage;
      });
      schedule(); return job;
    },
    async close() {
      closed = true;
      for (const controller of active.values()) controller.abort();
      await initialize();
      await serial(async () => {
        const next = clone(state);
        const pending = next.jobs.filter(job => job.status === 'queued');
        if (!pending.length) return;
        for (const job of pending) { job.status = 'interrupted'; job.updated = now(); }
        await persist(next);
        pending.forEach(settle);
      });
      await Promise.allSettled([...tasks.values()]);
    }
  });
}
