import { createHash } from 'node:crypto';
import { createNodePathAdapter } from '../platform/node-path-adapter.js';

const configSwitches = new Set(['--config', '--config-path', '--ataraxia-config', '-configpath']);

function pathApi(platform) {
  return createNodePathAdapter({ platform }).pathApi;
}

export function resolveElectronConfigPath({ argv = [], userDataRoot, executablePath, packaged = false,
  platform = process.platform, cwd = process.cwd() } = {}) {
  if (!Array.isArray(argv) || typeof userDataRoot !== 'string' || !userDataRoot.trim()
      || typeof cwd !== 'string' || !cwd.trim()) {
    throw new TypeError('Electron config path resolution requires arguments, a user-data root, and a working directory.');
  }
  const pathModule = pathApi(platform);
  const candidates = [];
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    if (typeof argument !== 'string') continue;
    const equalsIndex = argument.indexOf('=');
    const switchName = (equalsIndex >= 0 ? argument.slice(0, equalsIndex) : argument).toLowerCase();
    if (!configSwitches.has(switchName)) continue;
    const value = equalsIndex >= 0 ? argument.slice(equalsIndex + 1) : argv[++index];
    if (typeof value !== 'string' || !value.trim() || value.startsWith('--')) {
      throw new TypeError('Electron config path switch requires a path.');
    }
    candidates.push(value.trim());
  }
  if (candidates.length > 1) throw new TypeError('Specify only one config path.');
  const selected = candidates[0] ?? pathModule.join(userDataRoot, 'config.json');
  return pathModule.resolve(cwd, selected);
}

export function resolveElectronInstanceLockPath({ configPath, userDataRoot, platform = process.platform } = {}) {
  if (typeof configPath !== 'string' || !configPath.trim() || typeof userDataRoot !== 'string' || !userDataRoot.trim()) {
    throw new TypeError('Electron instance identity requires an absolute config path and a user-data root.');
  }
  const pathModule = pathApi(platform);
  if (!pathModule.isAbsolute(userDataRoot)) {
    throw new TypeError('Electron instance identity requires an absolute config path and a user-data root.');
  }
  const canonicalConfigPath = pathModule.resolve(configPath);
  const identity = platform === 'win32' ? canonicalConfigPath.toUpperCase() : canonicalConfigPath;
  const digest = createHash('sha256').update(identity, 'utf8').digest('hex');
  return pathModule.join(userDataRoot, '.instances', digest);
}

export function resolveElectronConfiguredPath(root, configured, fallbackName, platform = process.platform) {
  if (typeof root !== 'string' || !root.trim() || typeof fallbackName !== 'string' || !fallbackName.trim()) {
    throw new TypeError('Configured path resolution requires a root and fallback name.');
  }
  const pathModule = pathApi(platform);
  const value = typeof configured === 'string' && configured.trim() ? configured : fallbackName;
  const absoluteRoot = pathModule.resolve(root);
  const configuredAbsolute = pathModule.isAbsolute(value);
  const result = configuredAbsolute ? pathModule.resolve(value) : pathModule.resolve(absoluteRoot, value);
  const relative = pathModule.relative(absoluteRoot, result);
  if (!configuredAbsolute && (pathModule.isAbsolute(relative) || relative === '..' || relative.startsWith(`..${pathModule.sep}`))) {
    throw new RangeError('Configured path must stay under its configuration directory.');
  }
  return result;
}
