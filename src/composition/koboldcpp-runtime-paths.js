export function resolveKoboldCppRuntimePaths({ configurationRoot, settings, assetName, pathApi } = {}) {
  if (typeof configurationRoot !== 'string' || !configurationRoot.trim()
      || typeof assetName !== 'string' || !assetName.trim()
      || !pathApi || typeof pathApi.resolve !== 'function' || typeof pathApi.join !== 'function') {
    throw new TypeError('KoboldCpp runtime path resolution requires a configuration root, asset name, and path adapter.');
  }
  const configured = settings?.paths ?? {};
  const configuredDirectory = typeof configured.install_directory === 'string' && configured.install_directory.trim()
    ? configured.install_directory : 'runtime/koboldcpp';
  const installDirectory = pathApi.resolve(configurationRoot, configuredDirectory);
  const configuredExecutablePath = typeof configured.executable === 'string' && configured.executable.trim()
    ? pathApi.resolve(configurationRoot, configured.executable) : null;
  return Object.freeze({ installDirectory, configuredExecutablePath,
    fallbackExecutablePath: pathApi.join(installDirectory, assetName) });
}

export async function findKoboldCppExecutable({ runtimePaths, inspectPath } = {}) {
  if (!runtimePaths || typeof runtimePaths !== 'object'
      || typeof runtimePaths.fallbackExecutablePath !== 'string'
      || (runtimePaths.configuredExecutablePath !== null
        && typeof runtimePaths.configuredExecutablePath !== 'string')
      || typeof inspectPath !== 'function') {
    throw new TypeError('KoboldCpp executable lookup requires resolved paths and an inspectPath port.');
  }
  const candidates = [...new Set([runtimePaths.configuredExecutablePath, runtimePaths.fallbackExecutablePath].filter(Boolean))];
  for (const candidate of candidates) {
    const info = await inspectPath(candidate);
    if (info?.isFile === true && info.isSymbolicLink !== true && info.isReparsePoint !== true) return candidate;
  }
  return null;
}
