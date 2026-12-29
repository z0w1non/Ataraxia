import { validateMediaComposition } from '../domain/media-composition.js';
import { validateMediaCheckpoint, validateMediaOriginSession } from '../domain/media-checkpoint.js';

// 全素材の参照権限と指紋を確認してから変換を開始する。
export function createMediaCompositionApplication({ readAuthorized, compose, save, release } = {}) {
  if (![readAuthorized, compose, save, release].every(port => typeof port === 'function')) throw new TypeError('Composition ports are required.');
  return async function render(settings, { signal, originSession, authorizeOrigin = async () => false } = {}) {
    const plan = validateMediaComposition(settings);
    const origin = validateMediaOriginSession(originSession);
    const checkOrigin = async () => {
      signal?.throwIfAborted();
      if (origin && !await authorizeOrigin(origin)) throw new Error('Composition origin is not authorized.');
    };
    await checkOrigin();
    const { duration: _duration, ...normalized } = plan;
    const inputs = [];
    for (const { source } of [...plan.scenes, ...plan.audio]) {
      signal?.throwIfAborted();
      const input = await readAuthorized(source, { signal });
      if (input?.sha256 !== source.sha256) throw new Error('Composition source integrity failed.');
      inputs.push(input);
    }
    signal?.throwIfAborted();
    const result = await compose(normalized, inputs, { signal });
    try {
      signal?.throwIfAborted();
      // 変換中に取り消された素材から成果物を公開しない。
      for (const { source } of [...plan.scenes, ...plan.audio]) {
        const current = await readAuthorized(source, { signal });
        if (current?.sha256 !== source.sha256) throw new Error('Composition source changed.');
      }
      await checkOrigin();
      const output = validateMediaCheckpoint('output', await save({ file: result.operation.file, metadata: result.metadata,
        edit: { composition: normalized }, originSession: origin }, { signal }));
      if (output.kind !== 'video') throw new Error('Invalid composition output.');
      return output;
    } finally { await release(result.operation); }
  };
}
