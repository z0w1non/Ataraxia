import { resolveKoboldCppReleaseAsset } from '../domain/koboldcpp-release.js';

export function createKoboldCppReleaseApplication({ getLatestRelease, downloadAndVerify, saveInstallation } = {}) {
  for (const [name, port] of Object.entries({ getLatestRelease, downloadAndVerify, saveInstallation })) {
    if (typeof port !== 'function') throw new TypeError(`KoboldCpp release application requires ${name}.`);
  }
  let installing = false;
  return Object.freeze({
    async installLatest({ platform, arch, build, destinationDirectory, signal } = {}) {
      if (installing) throw new Error('A KoboldCpp installation is already in progress.');
      if (typeof destinationDirectory !== 'string' || !destinationDirectory.trim()) throw new TypeError('KoboldCpp installation directory is required.');
      installing = true;
      try {
        signal?.throwIfAborted();
        const release = await getLatestRelease({ signal });
        signal?.throwIfAborted();
        const asset = resolveKoboldCppReleaseAsset(release, { platform, arch, build });
        const actualHash = await downloadAndVerify(asset, destinationDirectory, { signal });
        signal?.throwIfAborted();
        if (typeof actualHash !== 'string' || !/^[a-f\d]{64}$/iu.test(actualHash)
            || actualHash.toLowerCase() !== asset.sha256) throw new Error('Downloaded KoboldCpp binary did not match the published SHA-256 checksum.');
        const result = Object.freeze({ releaseTag: asset.tagName, assetName: asset.name, sha256: actualHash.toLowerCase() });
        signal?.throwIfAborted();
        await saveInstallation(result);
        return result;
      } finally { installing = false; }
    },
  });
}
