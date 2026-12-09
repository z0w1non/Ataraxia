import path from 'node:path';

export function resolveUserDataRoot({ platform, localAppData, fallbackUserData }) {
  if (platform === 'win32' && typeof localAppData === 'string' && localAppData.trim()) {
    return path.join(localAppData, 'Ataraxia');
  }
  if (typeof fallbackUserData !== 'string' || !fallbackUserData) {
    throw new TypeError('A user-data fallback path is required.');
  }
  return fallbackUserData;
}
