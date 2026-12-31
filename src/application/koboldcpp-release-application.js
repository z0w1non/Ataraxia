import { resolveKoboldCppReleaseAsset } from '../domain/koboldcpp-release.js';

export function createKoboldCppReleaseApplication({ getLatestRelease, downloadAndVerify, saveInstallation, inspectLocalAsset, onStatusChanged,
  recovery, resumeContext } = {}) {
  for (const [name, port] of Object.entries({ getLatestRelease, downloadAndVerify, saveInstallation })) {
    if (typeof port !== 'function') throw new TypeError(`KoboldCpp release application requires ${name}.`);
  }
  if (onStatusChanged !== undefined && typeof onStatusChanged !== 'function') {
    throw new TypeError('KoboldCpp release status listener must be a function.');
  }
  let installing = false;
  let status = Object.freeze({ state: 'idle', phase: null, reason: null });
  const publish = (state, phase = null, reason = null) => {
    status = Object.freeze({ state, phase, reason });
    // 状態の通知は取得や保存の成否を変えない。
    try { Promise.resolve(onStatusChanged?.(status)).catch(() => {}); } catch { /* Observer only. */ }
  };
  const installLatest = async ({ platform, arch, build, destinationDirectory, signal, expectedIdentity } = {}) => {
      if (installing) throw new Error('A KoboldCpp installation is already in progress.');
      if (typeof destinationDirectory !== 'string' || !destinationDirectory.trim()) throw new TypeError('KoboldCpp installation directory is required.');
      installing = true;
      try {
        signal?.throwIfAborted();
        publish('acquiring', 'release_metadata');
        const release = await getLatestRelease({ signal });
        signal?.throwIfAborted();
        const asset = resolveKoboldCppReleaseAsset(release, { platform, arch, build });
        const identity = JSON.stringify([asset.tagName, asset.name, asset.sha256, asset.url, destinationDirectory]);
        if (expectedIdentity && identity !== expectedIdentity) throw new Error('KoboldCpp release or destination changed.');
        const bytes = release.assets.find(item => item.name === asset.name)?.size;
        const perform = async activeSignal => {
        // このポートは取得・検証・実行ファイルの配置をまとめて行う。
        publish('acquiring', 'download_verify_install');
        // 公式メタデータと一致する配置済み実行物は取得せずに台帳へ登録する。
        const localHash = await inspectLocalAsset?.(asset, destinationDirectory, { signal: activeSignal });
        const actualHash = localHash === asset.sha256 ? localHash
          : await downloadAndVerify(Number.isSafeInteger(bytes) && bytes > 0 ? { ...asset, bytes } : asset, destinationDirectory, { signal: activeSignal });
        activeSignal?.throwIfAborted();
        publish('verifying', 'validate_checksum');
        if (typeof actualHash !== 'string' || !/^[a-f\d]{64}$/iu.test(actualHash)
            || actualHash.toLowerCase() !== asset.sha256) throw new Error('Downloaded KoboldCpp binary did not match the published SHA-256 checksum.');
        const result = Object.freeze({ releaseTag: asset.tagName, assetName: asset.name, sha256: actualHash.toLowerCase() });
        signal?.throwIfAborted();
        // 実行ファイルの配置は完了済みで、ここでは導入記録を保存する。
        publish('installing', 'save_manifest');
        await saveInstallation(result);
        publish('available');
        return result;
        };
        return recovery ? await recovery.run({ key: 'koboldcpp:' + build, kind: 'koboldcpp', identity,
          origin: 'https://github.com', payload: { build } }, perform, { signal }) : await perform(signal);
      } catch (error) {
        publish('failed', null, signal?.aborted ? 'cancelled' : 'installation_failed');
        throw error;
      } finally { installing = false; }
    };
  recovery?.register('koboldcpp', record => {
    const build = record.payload?.build;
    if (!['auto', 'cuda', 'nocuda', 'oldpc'].includes(build) || record.key !== 'koboldcpp:' + build || !resumeContext) {
      throw new Error('Invalid KoboldCpp recovery.');
    }
    return installLatest({ ...resumeContext(), build, expectedIdentity: record.identity });
  });
  return Object.freeze({ getStatus: () => status, installLatest });
}
