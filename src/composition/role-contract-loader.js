export async function loadRoleContracts({ fileSystem, pathApi, configurationRoot, repositoryRoot, configuredPath } = {}) {
  if (typeof fileSystem?.readJson !== 'function' || typeof pathApi?.join !== 'function'
      || typeof pathApi?.resolve !== 'function' || typeof pathApi?.isAbsolute !== 'function'
      || typeof configurationRoot !== 'string' || !configurationRoot.trim()
      || typeof repositoryRoot !== 'string' || !repositoryRoot.trim()) {
    throw new TypeError('Role contract loading requires filesystem and path dependencies with both roots.');
  }
  const bundledPath = pathApi.join(repositoryRoot, 'configs', 'role-contracts.json');
  const selectedPath = typeof configuredPath === 'string' && configuredPath.trim()
    ? pathApi.isAbsolute(configuredPath) ? pathApi.resolve(configuredPath) : pathApi.resolve(configurationRoot, configuredPath)
    : pathApi.join(configurationRoot, 'role-contracts.json');
  try { return await fileSystem.readJson(selectedPath); }
  catch (error) {
    if (error?.code !== 'ENOENT' || selectedPath === bundledPath) throw error;
    return fileSystem.readJson(bundledPath);
  }
}
