import { randomUUID } from 'node:crypto';
import { createMediaJobQueue } from '../application/media-job-queue.js';
import { createMediaJobStorage } from '../platform/media-job-storage.js';

// 動画の実行記録は画像と分離し、再起動時は明示再試行まで停止する。
export function createQueuedVideoGeneration({ directory, execute, authorize, verify, onCompleted,
  store = createMediaJobStorage({ directory, namespace: 'video' }) } = {}) {
  if (![execute, authorize, verify].every(port => typeof port === 'function')) throw new TypeError('Video queue ports are required.');
  const queue = createMediaJobQueue({ store, concurrency: 4, createId: randomUUID, onCompleted, now: () => new Date().toISOString(),
    async execute(request, context) {
      await authorize(request, { signal: context.signal });
      context.signal.throwIfAborted();
      if (context.checkpoints.video) {
        const ref = context.checkpoints.video;
        await verify(ref, { signal: context.signal });
        return ref;
      }
      let progress = 0;
      const reportStage = async (stage, percent) => {
        await context.reportStage(stage);
        // ComfyUI のノードごとの進捗はリセットされるため、ジョブ進捗は後退させない。
        if (stage === 'generating' && Number.isFinite(percent)) {
          const next = Math.max(0, Math.min(94, Math.floor(percent * 0.94)));
          if (next > progress) { progress = next; await context.reportProgress(progress); }
        }
      };
      await reportStage('preparing');
      const result = await execute(request, { ...context, reportStage, authorized: true });
      await context.checkpoint('video', { kind: 'video', id: result.id, sha256: result.sha256 });
      await context.reportProgress(95);
      return result;
    } });
  async function wait(job, signal) {
    const cancel = () => { void queue.cancel(job.id).catch(() => {}); };
    if (signal?.aborted) cancel();
    else signal?.addEventListener('abort', cancel, { once: true });
    try {
      const result = await queue.wait(job.id);
      if (result.status !== 'completed') throw Object.assign(new Error('Video job did not complete.'), {
        code: result.error ?? 'MEDIA_JOB_' + result.status.toUpperCase() });
      return result.result;
    } finally { signal?.removeEventListener('abort', cancel); }
  }
  return Object.freeze({
    enqueue: request => queue.enqueue(request),
    retryQueued: id => queue.retry(id),
    cancel: id => queue.cancel(id),
    async generate(request, { signal } = {}) {
      signal?.throwIfAborted();
      return wait(await queue.enqueue(request), signal);
    },
    async retry(id, { signal } = {}) {
      signal?.throwIfAborted();
      return wait(await queue.retry(id), signal);
    },
    jobs: () => queue.list(),
    close: () => queue.close()
  });
}
