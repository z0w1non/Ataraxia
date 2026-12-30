import { validateMediaCheckpoint } from './media-checkpoint.js';
import { validateOpenPosePeople } from './openpose-pose.js';

const placeholder = { id: '12345678-1234-4234-8234-123456789abc', sha256: 'a'.repeat(64) };
const fields = Object.freeze({
  'image.parentId': 'image', 'image.control.imageId': 'image',
  'video.image': 'image', 'video.endImage': 'image', 'video.continueVideo': 'video',
  'video.transform.source': 'video', 'video.lipSync.audio': 'audio',
  'upscale.imageId': 'image', 'background-removal.imageId': 'image', 'video-edit.source': 'video',
  'audio-separation.source': 'audio', 'audio-separation.reference': 'audio', 'audio-separation.interference': 'audio'
});
export const mediaOutputKind = type => ['image', 'upscale', 'background-removal'].includes(type) ? 'image'
  : ['video', 'video-edit', 'composition'].includes(type) ? 'video' : ['music', 'speech', 'effect', 'audio-mix', 'audio-separation'].includes(type) ? 'audio' : null;

function fieldKind(field) {
  if (Object.hasOwn(fields, field)) return fields[field];
  if (/^composition\.scenes\.(?:[0-9]|1[0-5])\.source$/u.test(field)) return 'visual';
  if (/^composition\.audio\.[0-7]\.source$|^audio-mix\.tracks\.[0-7]\.source$/u.test(field)) return 'audio';
  return null;
}
const matches = (kind, expected) => expected === 'visual' ? ['image', 'video'].includes(kind) : kind === expected;

function setReference(settings, type, field, reference) {
  const parts = field.split('.');
  if (parts.shift() !== type) throw new TypeError('Invalid media binding target.');
  const key = parts.pop();
  let target = settings;
  for (const part of parts) {
    if (!target?.[part] || typeof target[part] !== 'object') throw new TypeError('Missing media binding target.');
    target = target[part];
  }
  if (target[key] !== undefined) throw new TypeError('Duplicate media reference.');
  target[key] = ['parentId', 'imageId'].includes(key) ? reference.id : reference;
}

export function resolveConversationMediaItem(item, references, visualReferences = [], poseReference) {
  const request = structuredClone(item.request);
  if (item.pose) {
    if (!poseReference || !request.settings.control || request.settings.control.imageId !== undefined) throw new TypeError('Invalid pose binding.');
    request.settings.control.imageId = poseReference.id;
  }
  for (const binding of item.bindings ?? []) {
    const ref = binding.from !== undefined ? references[binding.from] : visualReferences[binding.visual];
    const checked = validateMediaCheckpoint('reference', ref);
    if (!matches(checked.kind, fieldKind(binding.field))) throw new TypeError('Invalid media binding kind.');
    setReference(request.settings, request.type, binding.field, checked);
  }
  return request;
}

// 参照は提示済み素材か先行生成物に限定し、全項目を副作用前に検証する。
export function validateConversationMediaPlan(plan, { validate, assets = {}, visual = [] }) {
  if (!plan || Object.keys(plan).some(key => key !== 'items') || !Array.isArray(plan.items) || plan.items.length > 16) {
    throw new TypeError('Invalid conversation media plan.');
  }
  const prior = [];
  return plan.items.map((item, index) => {
    if (!item || Object.keys(item).some(key => !['name', 'request', 'bindings', 'pose', 'quality'].includes(key))
        || typeof item.name !== 'string' || !item.name.trim() || item.name.length > 200
        || !mediaOutputKind(item.request?.type) || !Array.isArray(item.bindings ?? [])) throw new TypeError('Invalid media item.');
    const used = new Set();
    if (item.quality !== undefined) {
      const q = item.quality;
      if (!['image', 'speech'].includes(item.request.type) || !q || Object.keys(q).some(key => !['maxAttempts', 'maxElapsedMs', 'maxResourceUnits'].includes(key))
          || !Number.isSafeInteger(q.maxAttempts) || q.maxAttempts < 1 || q.maxAttempts > 4
          || !Number.isSafeInteger(q.maxElapsedMs) || q.maxElapsedMs < 1000 || q.maxElapsedMs > 1200000
          || (q.maxResourceUnits !== undefined && (!Number.isFinite(q.maxResourceUnits) || q.maxResourceUnits <= 0))
          || (item.request.type === 'image' && ((item.request.settings.count ?? 1) !== 1 || item.request.settings.postprocess
            || item.request.settings.seriesDenoise !== undefined))) throw new TypeError('Invalid media quality policy.');
    }
    if (item.pose !== undefined) {
      if (item.request.type !== 'image' || item.request.settings?.control?.id !== 'controlnet-openpose-sdxl'
          || item.request.settings.control.imageId !== undefined || (item.bindings ?? []).some(b => b.field === 'image.control.imageId')) {
        throw new TypeError('Invalid pose request.');
      }
      validateOpenPosePeople(item.pose);
    }
    for (const binding of item.bindings ?? []) {
      if (!binding || Object.keys(binding).some(key => !['field', 'from', 'visual'].includes(key))
          || !fieldKind(binding.field) || !binding.field.startsWith(item.request.type + '.')
          || used.has(binding.field) || (binding.from !== undefined) === (binding.visual !== undefined)) throw new TypeError('Invalid media binding.');
      used.add(binding.field);
      if (binding.from !== undefined && (!Number.isSafeInteger(binding.from) || binding.from < 0 || binding.from >= index
          || !matches(prior[binding.from], fieldKind(binding.field)))) throw new TypeError('Invalid preceding media.');
      if (binding.visual !== undefined && (!Number.isSafeInteger(binding.visual) || binding.visual < 0
          || visual[binding.visual]?.kind === undefined || !matches('image', fieldKind(binding.field)))) throw new TypeError('Invalid visual reference.');
    }
    const placeholderRefs = prior.map(kind => ({ ...placeholder, kind }));
    const checked = resolveConversationMediaItem(item, placeholderRefs, visual.map(() => ({ ...placeholder, kind: 'image' })),
      item.pose ? placeholder : undefined);
    validate(checked);
    const available = new Map((assets.references ?? []).map(ref => [ref.id, ref]));
    const settings = checked.settings;
    const check = (value, kind, field, idOnly = false) => {
      if (value == null) return;
      if (used.has(field) || (item.pose && field === 'image.control.imageId')) return;
      const ref = idOnly ? available.get(value) : value;
      const known = available.get(ref?.id);
      if (!known || known.kind !== kind || (!idOnly && known.sha256 !== ref.sha256)) throw new TypeError('Unknown media reference.');
    };
    if (checked.type === 'image') { check(settings.parentId, 'image', 'image.parentId', true); check(settings.control?.imageId, 'image', 'image.control.imageId', true); }
    if (['upscale', 'background-removal'].includes(checked.type)) check(settings.imageId, 'image', checked.type + '.imageId', true);
    if (checked.type === 'video') {
      check(settings.image, 'image', 'video.image'); check(settings.endImage, 'image', 'video.endImage'); check(settings.continueVideo, 'video', 'video.continueVideo');
      check(settings.transform?.source, 'video', 'video.transform.source'); check(settings.lipSync?.audio, 'audio', 'video.lipSync.audio');
    }
    if (checked.type === 'video-edit') check(settings.source, 'video', 'video-edit.source');
    if (checked.type === 'audio-separation') for (const key of ['source', 'reference', 'interference']) check(settings[key], 'audio', 'audio-separation.' + key);
    if (checked.type === 'audio-mix') settings.tracks.forEach((track, i) => check(track.source, 'audio', 'audio-mix.tracks.' + i + '.source'));
    if (checked.type === 'composition') {
      settings.scenes.forEach((scene, i) => check(scene.source, scene.source.kind, 'composition.scenes.' + i + '.source'));
      (settings.audio ?? []).forEach((track, i) => check(track.source, 'audio', 'composition.audio.' + i + '.source'));
    }
    prior.push(mediaOutputKind(item.request.type));
    return structuredClone({ ...item, name: item.name.trim(), bindings: item.bindings ?? [] });
  });
}
