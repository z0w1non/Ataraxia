import { assessMediaResourcePolicy, isMediaComputeShortage } from '../domain/media-resource-policy.js';

const busy = (reason, assessment) => Object.assign(new Error('Media resources are busy.'), {
  code: 'MEDIA_RESOURCE_BUSY', ...(reason ? { reason } : {}), ...(assessment ? { assessment } : {})
});

// CPU 音声モデルの処理全体で退避枠を保持する。音声側の実行条件は既存の生成処理に委ねる。
export function createCpuMediaModelExecution(coordinator) {
  if (typeof coordinator?.acquireMedia !== 'function') throw new TypeError('Media coordinator is required.');
  return async (execute, { signal, onStage = async () => {} } = {}) => {
    signal?.throwIfAborted();
    const lease = await coordinator.acquireMedia({ capacity: 'available', signal, onStage });
    try {
      signal?.throwIfAborted();
      await onStage('generating');
      return await execute();
    } finally {
      try { if (lease.offloaded && !signal?.aborted) await onStage('restoring'); }
      finally { await lease.release(); }
    }
  };
}
// 所有会話バックエンドだけを包み、退避中は新しい会話生成を拒否する。
export function createMediaResourceCoordinator({ getPolicy, getIntent, confirm, onRestoreFailure = () => {} }) {
  if (![getPolicy, getIntent, confirm, onRestoreFailure].every(port => typeof port === 'function')) throw new TypeError('Resource ports required.');
  let backend, exclusive = false, media = 0, intent = 0, chain = Promise.resolve(), restoration = null, restoreBlocked = false;
  const serial = operation => { const result = chain.then(operation); chain = result.catch(() => {}); return result; };
  function wrapBackend(raw) {
    if (backend || !['getLifecycleStatus', 'beginGeneration', 'start', 'stop', 'restart', 'recover']
      .every(key => typeof raw?.[key] === 'function')) throw new TypeError('A single owned backend is required.');
    backend = raw;
    const facade = { ...raw, beginGeneration() {
      if (exclusive) throw busy();
      return raw.beginGeneration();
    } };
    for (const action of ['start', 'stop', 'restart', 'recover']) {
      facade[action] = (...args) => {
        intent++;
        if (exclusive && action !== 'stop') return Promise.reject(busy());
        // 通常の起動取消は既存サービスへ即時に伝える。
        return exclusive ? serial(() => raw[action](...args)) : raw[action](...args);
      };
    }
    if (typeof raw.shutdown === 'function') facade.shutdown = () => {
      intent++;
      return raw.shutdown();
    };
    return Object.freeze(facade);
  }
  async function restore(epoch, settings) {
    if (intent !== epoch || getIntent() !== settings || backend.getLifecycleStatus().state !== 'stopped') return;
    try { await backend.start(); } catch (error) { onRestoreFailure(error); }
  }
  function observeConversation() {
    const status = backend?.getLifecycleStatus();
    return !status || status.state === 'stopped' ? { state: 'absent', owned: false }
      : { state: status.state === 'waiting' && !status.activeGenerations ? 'idle'
        : status.state === 'generating' || status.activeGenerations ? 'busy' : 'unknown', owned: status.owned === true };
  }
  function mediaLease(offloaded) {
    media++;
    let released = false;
    return Object.freeze({ offloaded, release: ({ restoreAllowed = true } = {}) => serial(async () => {
      if (released) return;
      if (!restoreAllowed) restoreBlocked = true;
      released = true; media--;
      if (!media && restoration) {
        const { epoch, settings } = restoration; restoration = null;
        try {
          if (restoreBlocked) onRestoreFailure(new Error('Media memory release was not confirmed.'));
          else await restore(epoch, settings);
        } finally { exclusive = false; restoreBlocked = false; }
      } else if (!media) restoreBlocked = false;
    }) });
  }
  return Object.freeze({ wrapBackend,
    assertConversationAvailable() { if (exclusive) throw busy(); },
    acquireMedia: ({ capacity, assessment, signal, onStage = async () => {} } = {}) => {
      const requestedIntent = intent;
      return serial(async () => {
      if (intent !== requestedIntent) throw busy();
      signal?.throwIfAborted();
      const conversation = observeConversation();
      // 退避後は容量が確認できた追加メディアだけを許し、最後の解放まで会話を復帰しない。
      if (exclusive) {
        if (restoration && capacity === 'available' && getPolicy() !== 'manual') return mediaLease(false);
        throw busy();
      }
      let policy = getPolicy();
      const offloadObservation = conversation.owned && conversation.state === 'idle' && !media
        && (capacity === 'available' || isMediaComputeShortage(assessment))
        ? { afterOffload: 'available' } : {};
      let decision = assessMediaResourcePolicy(policy, { capacity, conversation,
        ...offloadObservation });
      if (decision.action === 'confirm') {
        if (await confirm({ capacity, conversation }) !== true) throw busy();
        signal?.throwIfAborted();
        const current = observeConversation();
        // 確認中に会話状態や方針が変わった場合は、古い承認で進めない。
        if (intent !== requestedIntent || getPolicy() !== policy
            || current.state !== conversation.state || current.owned !== conversation.owned) throw busy();
        // 手動確認では従来どおり、容量不足時に限って退避を選ぶ。
        policy = 'generation_first';
        decision = assessMediaResourcePolicy(policy, { capacity, conversation: current, ...offloadObservation });
      }
      if (decision.action === 'wait' && ['capacity_insufficient', 'capacity_unknown'].includes(decision.reason)
          && assessment?.status === capacity) {
        throw Object.assign(new Error('Media capacity unavailable.'), { code: 'MEDIA_CAPACITY_UNAVAILABLE', assessment });
      }
      if (decision.action === 'wait') throw busy(decision.reason, assessment);
      if (decision.action === 'offload' && (!backend || media)) throw busy('offload_unavailable', assessment);
      let offloaded = false, epoch, settings;
      if (decision.action === 'offload') {
        exclusive = true; epoch = intent; settings = getIntent();
        try {
          await onStage('offloading');
          signal?.throwIfAborted();
          await backend.stop();
          offloaded = true;
          signal?.throwIfAborted();
          restoration = { epoch, settings };
        } catch (error) {
          // 停止処理が停止後の後片付けで失敗した場合も、所有状態を確認して復帰する。
          try {
            if (offloaded || backend.getLifecycleStatus().state === 'stopped') await restore(epoch, settings);
          } finally { exclusive = false; }
          throw error;
        }
      }
      return mediaLease(offloaded);
      });
    }
  });
}
