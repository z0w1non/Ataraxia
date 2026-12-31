import { createLlamaCppReleaseAsset } from '../domain/llama-cpp-release.js';

export function createLlamaCppInstallationApplication({ getRelease, readRecord, saveRecord, createRuntime, pathApi, recovery } = {}) {
  if (![getRelease, readRecord, saveRecord, createRuntime, pathApi?.join].every(port => typeof port === 'function')) {
    throw new TypeError('llama.cpp installation ports required.');
  }
  let pending = null;
  const restoreAsset = record => {
    if (!record) return null;
    return createLlamaCppReleaseAsset(record);
  };
  const runtimeFor = asset => createRuntime(id => {
    if (id !== asset.id) throw new TypeError('Unknown llama.cpp asset.');
    return asset;
  });
  const locate = directory => ({ executablePath: pathApi.join(directory, 'llama-server.exe') });
  const inspect = async (build, { signal } = {}) => {
    if (!['cpu', 'vulkan'].includes(build)) throw new TypeError('Unsupported llama.cpp build.');
    signal?.throwIfAborted();
    if (pending) throw Object.assign(new Error('llama.cpp installation is in progress.'), { code: 'BACKEND_OPERATION_PENDING' });
    const record = await readRecord(build);
    if (!record) return null;
    const asset = restoreAsset(record);
    if (asset.id !== `llama-cpp-${build}`) throw new TypeError('llama.cpp installation record does not match the build.');
    const runtime = runtimeFor(asset);
    const installation = await runtime.inspect(asset.id, { signal })
      ?? await runtime.reconcile?.(asset.id, { signal });
    return installation ? { ...locate(installation.directory), releaseTag: asset.version } : null;
  };
  const install = async (build, { signal, expectedIdentity } = {}) => {
    if (!['cpu', 'vulkan'].includes(build)) throw new TypeError('Unsupported llama.cpp build.');
    if (pending) throw Object.assign(new Error('llama.cpp installation is in progress.'), { code: 'BACKEND_OPERATION_PENDING' });
    const operation = (async () => {
      const asset = await getRelease(build, { signal });
      const identity = asset.version + ':' + asset.sha256;
      if (expectedIdentity && expectedIdentity !== identity) throw new Error('llama.cpp release changed.');
      const runtime = runtimeFor(asset);
      const perform = async activeSignal => {
        const resumeId = await runtime.partial?.(asset.id, { signal: activeSignal }) ?? undefined;
        const installation = await runtime.reconcile?.(asset.id, { signal: activeSignal })
          ?? await runtime(asset.id, { signal: activeSignal, resumeId, keepPartial: true });
        activeSignal?.throwIfAborted();
        await saveRecord(build, { tag: asset.version, build, bytes: asset.bytes, sha256: asset.sha256 });
        return { ...locate(installation.directory), releaseTag: asset.version };
      };
      return recovery ? recovery.run({ key: 'llama:' + build, kind: 'llama', identity,
        origin: 'https://github.com', payload: { build } }, perform, { signal }) : perform(signal);
    })();
    pending = operation;
    try { return await operation; } finally { if (pending === operation) pending = null; }
  };
  recovery?.register('llama', record => {
    const build = record.payload?.build;
    if (!['cpu', 'vulkan'].includes(build) || record.key !== 'llama:' + build) throw new Error('Invalid llama.cpp recovery.');
    return install(build, { expectedIdentity: record.identity });
  });
  return Object.freeze({ inspect, install });
}
