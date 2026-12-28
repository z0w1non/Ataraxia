import { randomUUID } from 'node:crypto';
import { createMediaJobQueue } from '../application/media-job-queue.js';
import { createMediaGoalReconciliation } from '../application/media-goal-reconciliation.js';
import { reconcileMediaGoal } from '../domain/media-goal.js';
import { createMediaJobStorage } from '../platform/media-job-storage.js';
import { createMediaGoalStorage } from '../platform/media-goal-storage.js';
import { createMusicPlan } from '../domain/music-plan.js';
import { validateSoundEffectSettings } from '../domain/sound-effect.js';
import { validateMediaOriginSession } from '../domain/media-checkpoint.js';
import { splitSpeechPlan } from '../domain/speech-plan.js';

export function createMixedMediaGoal({ directory, validateImage, generateImage, generateMusic, generateEffect,
  generateSpeech, saveAudio, readImage, readAudio, authorizeOrigin } = {}) {
  if (![validateImage, generateImage, generateMusic, generateEffect, generateSpeech, saveAudio, readImage, readAudio,
    authorizeOrigin].every(p => typeof p === 'function')) throw new TypeError('Mixed media ports are required.');
  const store = createMediaGoalStorage({ directory, namespace: 'mixed' });
  function validateItem(item) {
    if (item.kind === 'image') {
      const request = validateImage(item.request);
      if ((request.count ?? 1) !== 1 || request.postprocess || request.seriesDenoise !== undefined) throw new TypeError('One image is required.');
      return { ...item, request };
    }
    if (item.kind !== 'audio' || !item.request || !['music', 'effect', 'speech'].includes(item.request.type)) throw new TypeError('Invalid mixed media item.');
    const { type, settings, originSession } = item.request;
    if (Object.keys(item.request).some(key => !['type', 'settings', 'originSession'].includes(key))) throw new TypeError('Invalid audio request.');
    if (type === 'music') createMusicPlan(settings);
    if (type === 'effect') validateSoundEffectSettings(settings);
    if (type === 'speech') splitSpeechPlan(settings);
    return { ...item, request: { type, settings, ...(originSession ? { originSession: validateMediaOriginSession(originSession) } : {}) } };
  }
  async function validate(plan, { checkBindings = true } = {}) {
    reconcileMediaGoal(plan, []);
    const normalized = { ...plan, items: plan.items.map(validateItem) };
    for (const item of normalized.items) {
      const origin = item.kind === 'image' ? item.request.originSession : item.request.originSession;
      if (origin && !await authorizeOrigin(origin)) throw new Error('Media origin is not authorized.');
      if (!checkBindings && item.jobId) throw new Error('Unexpected media job binding.');
    }
    return normalized;
  }
  const queue = createMediaJobQueue({ store: createMediaJobStorage({ directory, namespace: 'mixed' }),
    createId: randomUUID, now: () => new Date().toISOString(),
    async execute({ kind, request }, { signal, reportStage }) {
      signal.throwIfAborted(); await reportStage('preparing');
      const item = validateItem({ kind, request });
      const origin = kind === 'image' ? item.request.originSession : item.request.originSession;
      if (origin && !await authorizeOrigin(origin)) throw new Error('Media origin is not authorized.');
      if (kind === 'image') {
        const result = await generateImage(item.request, { signal });
        return { kind: 'image', id: result.id, sha256: result.sha256 };
      }
      const { type, settings } = item.request;
      const output = type === 'music' ? await generateMusic({ music: settings }, { signal })
        : type === 'effect' ? { bytes: await generateEffect(settings, { signal }) }
          : await generateSpeech(settings, { signal });
      signal.throwIfAborted();
      const { prompt = '', ...musicSettings } = type === 'music' ? item.request.settings : {};
      const saved = await saveAudio(output.bytes, { kind: type === 'music' ? 'music' : 'audio', source: type,
        label: 'Goal ' + type, modelId: type === 'speech' ? 'VOICEVOX' : 'Ataraxia',
        prompt: type === 'speech' ? item.request.settings.map(segment => segment.text).join('') : prompt,
        settings: type === 'music' ? musicSettings : type === 'effect' ? item.request.settings :
          { segments: JSON.stringify(item.request.settings.map(({ text, speaker, pauseMs, settings }) => ({ length: text.length, speaker, pauseMs, settings }))) },
        ...(origin ? { originSession: origin } : {}) }, { signal });
      return { kind: 'audio', id: saved.id, sha256: saved.sha256 };
    } });
  const reconcile = createMediaGoalReconciliation({ listJobs: async () => (await queue.list()).map(job => ({ ...job, request: job.request.request })),
    async readArtifact(ref, options) {
      const record = ref.kind === 'image' ? await readImage(ref.id, options) : await readAudio(ref, options);
      const sha256 = record.metadata?.sha256 ?? record.sha256;
      return { kind: ref.kind, id: ref.id, sha256 };
    } });
  let chain = Promise.resolve();
  const serial = operation => { const next = chain.then(operation); chain = next.catch(() => {}); return next; };
  async function save(plan, revision) {
    return serial(async () => {
      const current = await store.read(), normalized = await validate(plan);
      if ((current?.revision ?? 0) !== revision) throw new Error('Media goal revision changed.');
      const old = new Map((current?.plan.items ?? []).filter(i => i.jobId).map(i => [i.id, i]));
      for (const item of normalized.items) {
        const previous = old.get(item.id);
        if (previous) {
          if (JSON.stringify(previous) !== JSON.stringify(item)) throw new Error('Bound media goal item cannot change.');
          old.delete(item.id);
        } else if (item.jobId) throw new Error('Media job binding cannot be supplied.');
      }
      if (old.size) throw new Error('Bound media goal item cannot be removed.');
      return store.save(normalized, revision);
    });
  }
  async function run({ signal, revision } = {}) {
    let completed = 0, expectedRevision = revision;
    for (;;) {
      signal?.throwIfAborted();
      const state = await store.read();
      if (!state || state.revision !== expectedRevision) throw new Error('Media goal revision changed.');
      if (state.plan.mode !== 'active') return { completed, state };
      const checked = await reconcile(state.plan, { signal });
      if (!checked.ready.length) return { completed, state, assessment: checked };
      const id = checked.ready[0], jobId = randomUUID(), next = structuredClone(state.plan);
      const item = next.items.find(i => i.id === id); item.jobId = jobId;
      // 予約を先に保存し、停止や障害の後に重複生成しない。
      const reserved = await serial(() => store.save(next, state.revision));
      expectedRevision = reserved.revision;
      signal?.throwIfAborted();
      await queue.enqueue({ kind: item.kind, request: item.request }, { id: jobId });
      const cancel = () => { void queue.cancel(jobId).catch(() => {}); };
      signal?.addEventListener('abort', cancel, { once: true });
      if (signal?.aborted) cancel();
      let result;
      try { result = await queue.wait(jobId); } finally { signal?.removeEventListener('abort', cancel); }
      if (result.status !== 'completed') return { completed, state: await store.read(), status: result.status };
      completed++;
    }
  }
  async function retry(itemId, revision, { signal } = {}) {
    signal?.throwIfAborted();
    const state = await store.read();
    if (!state || state.revision !== revision || state.plan.mode !== 'active') throw new Error('Media goal is not active.');
    const item = state.plan.items.find(entry => entry.id === itemId);
    const assessment = await reconcile(state.plan, { signal });
    const entry = assessment.entries.find(value => value.id === itemId);
    if (!item?.jobId) throw new Error('Media goal cannot retry.');
    const statuses = new Map(assessment.entries.map(value => [value.id, value.status]));
    if (item.dependsOn.some(id => statuses.get(id) !== 'complete')) {
      throw new Error('Media goal dependency is not verified.');
    }
    // 予約保存後、キュー保存前に停止した場合だけ同じ ID で復旧する。
    const missing = entry?.status === 'unverified' && !(await queue.list()).some(job => job.id === item.jobId);
    if (!missing && (entry?.status !== 'failed' || assessment.remainingBudget < 1)) throw new Error('Media goal cannot retry.');
    signal?.throwIfAborted();
    if (missing) await queue.enqueue({ kind: item.kind, request: item.request }, { id: item.jobId });
    else await queue.retry(item.jobId);
    const cancel = () => { void queue.cancel(item.jobId).catch(() => {}); };
    signal?.addEventListener('abort', cancel, { once: true });
    if (signal?.aborted) cancel();
    try { return await queue.wait(item.jobId); } finally { signal?.removeEventListener('abort', cancel); }
  }
  return Object.freeze({ read: store.read, save, reconcile: async (plan, options) => reconcile(await validate(plan), options),
    run, retry, jobs: () => queue.list(), close: () => queue.close() });
}
