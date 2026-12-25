import { isKoboldCppReleaseAssetName } from '../domain/koboldcpp-release.js';

// 読み取り専用。導入、修復、外部接続はここでは行わない。
export function createKoboldCppManagedInstallationInspector({ readManifest, resolveExecutable, hashFile } = {}) {
  if (![readManifest, resolveExecutable, hashFile].every(port => typeof port === 'function')) {
    throw new TypeError('Managed installation inspection ports are required.');
  }
  const result = condition => ({ condition, installation: null });
  return async function inspect({ signal } = {}) {
    signal?.throwIfAborted();
    let manifest;
    try { manifest = await readManifest({ signal }); }
    catch (error) {
      signal?.throwIfAborted();
      if (error?.code === 'ENOENT') return result('uninstalled');
      if (error instanceof SyntaxError || error?.code === 'UNSAFE_FILE') return result('corrupt');
      throw error;
    }
    signal?.throwIfAborted();
    if (manifest == null) return result('uninstalled');
    if (!isKoboldCppReleaseAssetName(manifest.assetName)
        || typeof manifest.releaseTag !== 'string' || !manifest.releaseTag.trim()
        || manifest.releaseTag.length > 160 || /[\r\n\0]/u.test(manifest.releaseTag)
        || typeof manifest.sha256 !== 'string' || !/^[a-f\d]{64}$/iu.test(manifest.sha256)) return result('corrupt');
    let executablePath, actualHash;
    try {
      executablePath = await resolveExecutable(manifest.assetName, { signal });
      signal?.throwIfAborted();
      if (!executablePath) return result('repair_required');
      if (typeof executablePath !== 'string') throw new TypeError('Invalid executable path.');
      actualHash = await hashFile(executablePath, { signal });
    } catch (error) {
      signal?.throwIfAborted();
      if (error?.code === 'ENOENT') return result('repair_required');
      if (error?.code === 'UNSAFE_FILE') return result('corrupt');
      throw error;
    }
    signal?.throwIfAborted();
    if (typeof actualHash !== 'string' || actualHash.toLowerCase() !== manifest.sha256.toLowerCase()) return result('corrupt');
    return { condition: 'available', installation: { releaseTag: manifest.releaseTag, assetName: manifest.assetName,
      sha256: manifest.sha256.toLowerCase(), executablePath } };
  };
}
