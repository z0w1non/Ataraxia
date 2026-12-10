import path from 'node:path';

export function resolveNodeUserDataRoot({ platform, env = {}, homeDirectory } = {}) {
  if (typeof platform !== 'string' || typeof homeDirectory !== 'string' || !homeDirectory) {
    throw new TypeError('User data path resolution requires a platform and home directory.');
  }
  if (platform === 'win32') {
    const localAppData = typeof env.LOCALAPPDATA === 'string' && env.LOCALAPPDATA.trim()
      ? env.LOCALAPPDATA : path.win32.join(homeDirectory, 'AppData', 'Local');
    return path.win32.join(localAppData, 'Ataraxia');
  }
  if (platform === 'darwin') return path.posix.join(homeDirectory, 'Library', 'Application Support', 'Ataraxia');
  if (platform === 'linux') {
    const configRoot = typeof env.XDG_CONFIG_HOME === 'string' && env.XDG_CONFIG_HOME.trim()
      ? env.XDG_CONFIG_HOME : path.posix.join(homeDirectory, '.config');
    return path.posix.join(configRoot, 'Ataraxia');
  }
  throw Object.assign(new Error('User data paths are not supported on this platform.'), { code: 'PLATFORM_UNSUPPORTED' });
}
