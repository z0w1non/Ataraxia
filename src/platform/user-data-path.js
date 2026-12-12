import { createNodePathAdapter } from './node-path-adapter.js';

export function resolveUserDataRoot({ platform, localAppData, fallbackUserData }) {
  if (!['win32', 'darwin', 'linux'].includes(platform)) {
    throw Object.assign(new Error('User data paths are not supported on this platform.'), { code: 'PLATFORM_UNSUPPORTED' });
  }
  const paths = createNodePathAdapter({ platform }).pathApi;
  if (platform === 'win32' && typeof localAppData === 'string' && localAppData.trim()
      && paths.isAbsolute(localAppData)) {
    return paths.join(localAppData, 'Ataraxia');
  }
  if (typeof fallbackUserData !== 'string' || !fallbackUserData || !paths.isAbsolute(fallbackUserData)) {
    throw new TypeError('An absolute user-data fallback path is required.');
  }
  return fallbackUserData;
}
