import { validateMediaCheckpoint, validateMediaOriginSession } from './media-checkpoint.js';

export function validateAudioGalleryMetadata(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)
      || Object.keys(value).some(key => !['kind', 'label', 'source', 'modelId', 'version', 'prompt', 'settings', 'parents', 'originSession'].includes(key))
      || !['audio', 'music'].includes(value.kind) || !['imported', 'speech', 'effect', 'mix', 'music'].includes(value.source)) {
    throw new TypeError('Invalid audio gallery metadata.');
  }
  const text = (input, limit) => typeof input === 'string' && input.length <= limit
    && !/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/u.test(input);
  if (!text(value.label, 200) || !value.label.trim() || !text(value.modelId ?? '', 128)
      || !text(value.version ?? '', 128) || !text(value.prompt ?? '', 20000)) throw new TypeError('Invalid audio gallery text.');
  const settings = value.settings ?? {};
  if (!settings || typeof settings !== 'object' || Array.isArray(settings)
      || Object.keys(settings).length > 32 || Object.entries(settings).some(([key, item]) =>
        !/^[a-zA-Z][a-zA-Z0-9_]{0,63}$/u.test(key) || !(typeof item === 'boolean'
          || (typeof item === 'number' && Number.isFinite(item)) || text(item, 16000)))) throw new TypeError('Invalid audio gallery settings.');
  if (!Array.isArray(value.parents ?? []) || (value.parents?.length ?? 0) > 8) throw new TypeError('Invalid audio gallery parents.');
  const parents = (value.parents ?? []).map(parent => {
    const ref = validateMediaCheckpoint('parent', parent);
    if (ref.kind !== 'audio') throw new TypeError('Invalid audio gallery parent.');
    return ref;
  });
  const originSession = validateMediaOriginSession(value.originSession);
  return { kind: value.kind, label: value.label.trim(), source: value.source, modelId: value.modelId ?? '',
    version: value.version ?? '', prompt: value.prompt ?? '', settings: { ...settings }, parents,
    ...(originSession ? { originSession } : {}) };
}
