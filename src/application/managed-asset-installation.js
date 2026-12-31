// 配布元・版・ハッシュは信頼済みカタログだけから取得する。
export function createManagedAssetInstallation({ resolveAsset, authorize, executePhase, storage } = {}) {
  if (![resolveAsset, authorize, executePhase].every(port => typeof port === 'function')
      || ['inspect', 'plan', 'open', 'download', 'verify', 'extract', 'activate', 'discard'].some(key => typeof storage?.[key] !== 'function')) {
    throw new TypeError('Managed asset installation ports are required.');
  }
  const busy = new Set();
  const phase = async (name, asset, plan, operation, signal) => executePhase({
    phase: name, asset, plan, operation
  }, { signal });
  const reconcileAsset = (asset, signal, statusOnly = false) => storage.reconcile?.(asset, { signal, statusOnly, executeExtraction: async operation => {
    const plan = structuredClone(await storage.plan(asset, { signal }));
    return phase('extraction', asset, plan, operation, signal);
  } }) ?? null;
  async function install(id, { signal, resumeId, keepPartial = false, repair = false, onProgress } = {}) {
    if (typeof id !== 'string' || !/^[a-z][a-z0-9-]{0,63}$/u.test(id)) throw new TypeError('Invalid asset ID.');
    if (busy.has(id)) throw Object.assign(new Error('Asset installation is already active.'), { code: 'ASSET_BUSY' });
    busy.add(id);
    let stage, activated = false, preserve = false, acquiring = true;
    const report = (phase, bytes, total) => { if (typeof onProgress === 'function') onProgress({ phase, bytes, total }); };
    try {
      signal?.throwIfAborted();
      const asset = structuredClone(await resolveAsset(id));
      if (!asset || asset.id !== id || typeof asset.version !== 'string' || !asset.version
          || !/^[a-f0-9]{64}$/u.test(asset.sha256) || !Number.isSafeInteger(asset.bytes) || asset.bytes < 1
          || !Number.isSafeInteger(asset.expandedBytes) || asset.expandedBytes < 1
          || !['file', 'zip', '7z', 'zip-inventory'].includes(asset.format) || !Array.isArray(asset.platforms)
          || !asset.platforms.length || typeof asset.license !== 'string' || !asset.license) {
        throw new TypeError('Invalid trusted asset descriptor.');
      }
      const installed = await storage.inspect(asset, { signal });
      signal?.throwIfAborted();
      if (installed && !repair) return installed;
      if (!repair && typeof storage.reconcile === 'function') {
        const recovered = await reconcileAsset(asset, signal);
        if (recovered) return recovered;
      }
      const permission = await authorize(asset, { signal });
      signal?.throwIfAborted();
      if (permission !== true) throw Object.assign(new Error('Asset approval required.'), { code: 'ASSET_APPROVAL_REQUIRED' });
      const plan = structuredClone(await storage.plan(asset, { signal }));
      await phase('acquisition', asset, plan, async () => {
        stage = await storage.open(asset, plan, { signal, resumeId });
        report('acquisition', 0, asset.bytes);
        await storage.download(stage, asset, { signal, onProgress: bytes => report('acquisition', bytes, asset.bytes) });
      }, signal);
      signal?.throwIfAborted();
      report('verification');
      await storage.verify(stage, asset, { signal });
      acquiring = false;
      report('extraction');
      await phase('extraction', asset, plan, () => storage.extract(stage, asset, { signal }), signal);
      signal?.throwIfAborted();
      report('verification');
      await storage.verify(stage, asset, { signal, extracted: true });
      signal?.throwIfAborted();
      // 切替は検証済みステージだけを受け取り、旧版を保持する。
      const result = await storage.activate(stage, asset, { signal });
      activated = true;
      report('complete');
      return result;
    } catch (error) {
      // 再開を指定した場合だけ、所有を確認した未取得部分を残す。
      preserve = Boolean(keepPartial && stage && (acquiring || signal?.aborted) && error?.code !== 'ASSET_INTEGRITY_FAILED');
      if (preserve) error.resumeId = stage.id;
      throw error;
    } finally {
      try { if (stage) await storage.discard(stage, { activated, preserve }); }
      finally { busy.delete(id); }
    }
  }
  install.inspect = async (id, { signal, reportIntegrity = false, statusOnly = false } = {}) => {
    if (typeof id !== 'string' || !/^[a-z][a-z0-9-]{0,63}$/u.test(id)) throw new TypeError('Invalid asset ID.');
    signal?.throwIfAborted();
    const asset = await resolveAsset(id);
    if (asset?.id !== id) throw new TypeError('Invalid trusted asset descriptor.');
    signal?.throwIfAborted();
    return storage.inspect(asset, { signal, reportIntegrity, statusOnly });
  };
  // 明示的な導入確認時だけ、手動配置から管理台帳を再構築する。取得は行わない。
  install.reconcile = async (id, { signal, statusOnly = false } = {}) => {
    if (typeof storage.reconcile !== 'function') return install.inspect(id, { signal });
    if (typeof id !== 'string' || !/^[a-z][a-z0-9-]{0,63}$/u.test(id)) throw new TypeError('Invalid asset ID.');
    if (busy.has(id)) throw Object.assign(new Error('Asset installation is already active.'), { code: 'ASSET_BUSY' });
    busy.add(id);
    try {
      signal?.throwIfAborted();
      const asset = structuredClone(await resolveAsset(id));
      if (asset?.id !== id) throw new TypeError('Invalid trusted asset descriptor.');
      return await reconcileAsset(asset, signal, statusOnly);
    } finally { busy.delete(id); }
  };
  install.partial = async (id, { signal } = {}) => {
    if (typeof storage.partial !== 'function') return null;
    if (typeof id !== 'string' || !/^[a-z][a-z0-9-]{0,63}$/u.test(id)) throw new TypeError('Invalid asset ID.');
    signal?.throwIfAborted();
    const asset = await resolveAsset(id);
    if (asset?.id !== id) throw new TypeError('Invalid trusted asset descriptor.');
    return storage.partial(asset, { signal });
  };
  return Object.freeze(install);
}

// 実行直前に容量を再評価する。計画と操作は信頼済み Application が生成する。
export function createMediaCapacityGate({ checkCapacity } = {}) {
  if (typeof checkCapacity !== 'function') throw new TypeError('Capacity port is required.');
  return async ({ phase, plan, operation }, { signal } = {}) => {
    if (!['acquisition', 'extraction', 'generation'].includes(phase) || typeof operation !== 'function') {
      throw new TypeError('Invalid asset phase.');
    }
    signal?.throwIfAborted();
    const assessment = await checkCapacity({ phase, paths: plan.paths, requirements: plan.requirements[phase] }, { signal });
    signal?.throwIfAborted();
    if (assessment.status !== 'available') throw Object.assign(new Error('Asset capacity unavailable.'), {
      code: 'MEDIA_CAPACITY_UNAVAILABLE', assessment
    });
    return operation();
  };
}
export const createManagedAssetCapacityGate = createMediaCapacityGate;
