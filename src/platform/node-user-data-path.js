import { createNodePathAdapter } from './node-path-adapter.js';

export function resolveNodeUserDataRoot({ platform, env = {}, homeDirectory } = {}) {
  if (typeof platform !== 'string' || typeof homeDirectory !== 'string' || !homeDirectory) {
    throw new TypeError('User data path resolution requires a platform and home directory.');
  }
  if (!['win32', 'darwin', 'linux'].includes(platform)) {
    throw Object.assign(new Error('User data paths are not supported on this platform.'), { code: 'PLATFORM_UNSUPPORTED' });
  }
  const paths = createNodePathAdapter({ platform }).pathApi;
  if (platform === 'win32') {
    const localAppData = typeof env.LOCALAPPDATA === 'string' && env.LOCALAPPDATA.trim()
      && paths.isAbsolute(env.LOCALAPPDATA)
      ? env.LOCALAPPDATA : paths.join(homeDirectory, 'AppData', 'Local');
    return paths.join(localAppData, 'Ataraxia');
  }
  if (platform === 'darwin') return paths.join(homeDirectory, 'Library', 'Application Support', 'Ataraxia');
  if (platform === 'linux') {
    const configRoot = typeof env.XDG_CONFIG_HOME === 'string' && env.XDG_CONFIG_HOME.trim()
      && paths.isAbsolute(env.XDG_CONFIG_HOME)
      ? env.XDG_CONFIG_HOME : paths.join(homeDirectory, '.config');
    return paths.join(configRoot, 'Ataraxia');
  }
  throw Object.assign(new Error('User data paths are not supported on this platform.'), { code: 'PLATFORM_UNSUPPORTED' });
}
