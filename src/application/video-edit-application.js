import { validateMediaCheckpoint } from '../domain/media-checkpoint.js';

// 素材の参照権限と保存先は構成側の Port が決定する。
export function createVideoEditApplication({ readAuthorized, editVideo, save, release } = {}) {
  if (![readAuthorized, editVideo, save, release].every(port => typeof port === 'function')) {
    throw new TypeError('Video editing ports are required.');
  }
  return async function edit({ source, edit: settings, originSession } = {}, { signal } = {}) {
    const reference = validateMediaCheckpoint('source', source);
    if (reference.kind !== 'video' || !settings || typeof settings !== 'object' || Array.isArray(settings)) {
      throw new TypeError('A video reference and edit settings are required.');
    }
    signal?.throwIfAborted();
    // 非同期処理中の変更やアダプターによる変更を保存記録へ混入させない。
    const editSettings = structuredClone(settings);
    const input = await readAuthorized(reference, { signal });
    signal?.throwIfAborted();
    if (!input || input.sha256 !== reference.sha256 || typeof input.path !== 'string') {
      throw new Error('Video source integrity could not be verified.');
    }
    const result = await editVideo(input.path, structuredClone(editSettings), { signal });
    try {
      signal?.throwIfAborted();
      // 編集中に参照が取り消された場合や内容が変わった場合は公開しない。
      const current = await readAuthorized(reference, { signal });
      if (current?.sha256 !== reference.sha256) throw new Error('Video source changed.');
      signal?.throwIfAborted();
      const saved = validateMediaCheckpoint('result', await save({ file: result.operation.file,
        metadata: result.metadata, parent: reference, edit: editSettings, originSession }, { signal }));
      if (saved.kind !== 'video') throw new Error('Video output reference is invalid.');
      return Array.isArray(result.metadata?.streams) ? { ...saved, streams: result.metadata.streams } : saved;
    } finally { await release(result.operation); }
  };
}
