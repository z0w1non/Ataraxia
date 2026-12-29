import { validateMediaOriginSession } from '../domain/media-checkpoint.js';

// 保存元を画面の現在の権限と照合してから副作用を開始する。
export async function authorizeAudioOrigin(value, authorizeOrigin) {
  const origin = validateMediaOriginSession(value);
  if (origin && (typeof authorizeOrigin !== 'function' || !await authorizeOrigin(origin))) {
    throw new Error('Media origin is not authorized.');
  }
  return origin;
}
