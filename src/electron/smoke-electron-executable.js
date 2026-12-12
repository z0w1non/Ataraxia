import { createNodePathAdapter } from '../platform/node-path-adapter.js';

export function selectSmokeElectronExecutable({ packagedAppPath, configuredPath, developmentRuntime,
  pathApi = createNodePathAdapter().pathApi } = {}) {
  if (typeof packagedAppPath === 'string' && packagedAppPath.trim()) return pathApi.resolve(packagedAppPath);
  if (typeof configuredPath === 'string' && configuredPath.trim()) return pathApi.resolve(configuredPath);
  if (typeof developmentRuntime === 'string' && developmentRuntime.trim()) return developmentRuntime;
  throw new TypeError('An Electron runtime must be selected for GUI smoke.');
}

export function selectSmokeElectronAppRoot({ configuredRoot, checkoutRoot, pathApi = createNodePathAdapter().pathApi } = {}) {
  if (typeof configuredRoot === 'string' && configuredRoot.trim()) return pathApi.resolve(configuredRoot);
  if (typeof checkoutRoot === 'string' && checkoutRoot.trim()) return pathApi.resolve(checkoutRoot);
  throw new TypeError('An application root must be selected for GUI smoke.');
}
