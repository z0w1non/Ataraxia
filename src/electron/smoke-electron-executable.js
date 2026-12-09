import path from 'node:path';

export function selectSmokeElectronExecutable({ packagedAppPath, configuredPath, developmentRuntime }) {
  if (typeof packagedAppPath === 'string' && packagedAppPath.trim()) return path.resolve(packagedAppPath);
  if (typeof configuredPath === 'string' && configuredPath.trim()) return path.resolve(configuredPath);
  if (typeof developmentRuntime === 'string' && developmentRuntime.trim()) return developmentRuntime;
  throw new TypeError('An Electron runtime must be selected for GUI smoke.');
}

export function selectSmokeElectronAppRoot({ configuredRoot, checkoutRoot }) {
  if (typeof configuredRoot === 'string' && configuredRoot.trim()) return path.resolve(configuredRoot);
  if (typeof checkoutRoot === 'string' && checkoutRoot.trim()) return path.resolve(checkoutRoot);
  throw new TypeError('An application root must be selected for GUI smoke.');
}
