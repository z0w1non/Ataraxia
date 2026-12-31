import { resolveCatalogStorageKind } from './model-storage-layout.js';

const idPattern = /^[a-z][a-z0-9-]{0,63}$/u;
const token = value => typeof value === 'string' && idPattern.test(value);
const bytes = value => Number.isSafeInteger(value) && value >= 0;
const score = value => Number.isFinite(value) && value >= 0 && value <= 100;
const optionalText = value => value == null || (typeof value === 'string' && value.trim().length > 0 && value.length <= 160
  && !/[\x00-\x1f\x7f]/u.test(value));
const optionalBytes = value => value == null || bytes(value);
const hash = value => typeof value === 'string' && /^[a-f0-9]{64}$/u.test(value);
export function validateImageComponents(value) {
  if (!value || !Array.isArray(value.encoderIds) || ![1, 2].includes(value.encoderIds.length)
      || !value.encoderIds.every(token) || new Set(value.encoderIds).size !== value.encoderIds.length || !token(value.vaeId)
      || !(value.encoderIds.length === 1 ? ['stable_diffusion'] : ['sdxl', 'sd3', 'flux']).includes(value.clipType)) {
    throw new TypeError('Invalid image diffusion components.');
  }
  return { encoderIds: [...value.encoderIds], vaeId: value.vaeId, clipType: value.clipType };
}
export function isImageModelReady(model) {
  return Boolean(model?.capabilities?.includes('image')
    && (!model.capabilities.includes('image-diffusion') || model.imageComponents));
}
function validMeasurement(value) {
  return value && token(value.benchmark_id) && hash(value.environment_sha256) && hash(value.settings_sha256)
    && token(value.capability) && Number.isFinite(value.duration_ms) && value.duration_ms > 0
    && typeof value.measured_at === 'string' && Number.isFinite(Date.parse(value.measured_at))
    && (value.quality == null ? value.evaluator_id == null : score(value.quality) && token(value.evaluator_id));
}
const sameContext = (a, b) => a.benchmark_id === b.benchmark_id && a.environment_sha256 === b.environment_sha256
  && a.settings_sha256 === b.settings_sha256 && a.capability === b.capability;

// 未指定の容量はファイルサイズから保守的に見積もる。実行時の容量検査は引き続き必要。
export function mediaModelMemoryRequirements(model) {
  const auxiliary = model.capabilities.every(kind => !['image', 'wan-high', 'wan-low', 'video-checkpoint', 'video-diffusion'].includes(kind));
  const floor = auxiliary ? 1024 ** 3 : 8 * 1024 ** 3;
  const estimate = Math.min(Number.MAX_SAFE_INTEGER, Math.max(floor, model.bytes * 2));
  return { ram_bytes: model.ram_bytes ?? (auxiliary ? estimate : Math.min(Number.MAX_SAFE_INTEGER, estimate * 2)),
    vram_bytes: model.vram_bytes ?? estimate, memory_estimated: model.ram_bytes == null || model.vram_bytes == null };
}
const list = value => Array.isArray(value) && value.length > 0 && value.every(token) && new Set(value).size === value.length;
const registrationCapabilities = Object.freeze({
  image: ['image'], 'image-diffusion': ['image', 'image-diffusion'], 'video-checkpoint': ['video-checkpoint'],
  lora: ['image-lora'], 'video-lora': ['video-lora'], controlnet: ['image-controlnet'], upscale: ['image-upscale'],
  detector: ['image-face-detailer'], 'background-removal': ['background-removal'],
  'media-encoder': ['media-encoder'], 'media-vae': ['media-vae'],
  'wan-high': ['wan-high'], 'wan-low': ['wan-low'], 'wan-encoder': ['media-encoder', 'wan-encoder'], 'wan-vae': ['media-vae', 'wan-vae'],
});
export function catalogRegistrationCapabilities(kind) {
  if (!Object.hasOwn(registrationCapabilities, kind)) throw new TypeError('Invalid media model kind.');
  return [...registrationCapabilities[kind]];
}
export const mediaSelectionModes = Object.freeze(['fastest', 'speed', 'balanced', 'quality', 'highest', 'custom']);

export function validateMediaModel(model) {
  if (!model || !token(model.id) || !token(model.backend) || !list(model.capabilities) || !list(model.platforms)
      || (model.label !== undefined && (typeof model.label !== 'string' || !model.label.trim() || model.label.length > 160))
      || !optionalText(model.version)
      || !/^[a-f0-9]{64}$/u.test(model.sha256) || !bytes(model.bytes) || model.bytes < 1
      || !optionalBytes(model.ram_bytes) || !optionalBytes(model.vram_bytes)
      || !optionalText(model.license) || (model.measurements !== undefined && (!Array.isArray(model.measurements)
        || model.measurements.length > 100 || !model.measurements.every(validMeasurement))) || !Array.isArray(model.locations)
      || model.locations.some(item => !item || typeof item.ref !== 'string' || !item.ref || typeof item.owned !== 'boolean')
      || new Set(model.locations.map(item => item.ref)).size !== model.locations.length
      || (model.last_used !== undefined && (typeof model.last_used !== 'string'
        || !Number.isFinite(Date.parse(model.last_used))))) throw new TypeError('Invalid media model.');
  if (model.imageComponents !== undefined) {
    if (!model.capabilities.includes('image-diffusion')) throw new TypeError('Unexpected image components.');
    validateImageComponents(model.imageComponents);
  }
  return structuredClone(model);
}
// 明示指定が不適合の場合は別モデルへ黙って切り替えない。
export function selectMediaModel(models, request) {
  if (!Array.isArray(models) || !request || !mediaSelectionModes.includes(request.mode)
      || !token(request.capability) || !token(request.platform) || !Array.isArray(request.backends)
      || request.backends.some(id => !token(id)) || !bytes(request.ram_bytes) || !bytes(request.vram_bytes)) {
    throw new TypeError('Invalid media model selection.');
  }
  const catalog = models.map(validateMediaModel);
  if (new Set(catalog.map(model => model.id)).size !== catalog.length) throw new TypeError('Duplicate model ID.');
  const candidates = catalog.filter(model => model.capabilities.includes(request.capability)
    && (request.capability !== 'image' || isImageModelReady(model))
    && model.platforms.includes(request.platform) && request.backends.includes(model.backend)
    && mediaModelMemoryRequirements(model).ram_bytes <= request.ram_bytes
    && mediaModelMemoryRequirements(model).vram_bytes <= request.vram_bytes);
  const forRuntime = model => ({ ...model, ...mediaModelMemoryRequirements(model) });
  if (request.modelId !== undefined || request.mode === 'custom') {
    if (!token(request.modelId)) throw new TypeError('An explicit model ID is required.');
    const model = candidates.find(item => item.id === request.modelId);
    return model ? { model: forRuntime(model), reason: 'explicit', requiresAcquisition: model.locations.length === 0 }
      : { model: null, reason: 'explicit_unavailable' };
  }
  const context = request.measurement_context;
  const measurement = model => context && context.capability === request.capability
    ? model.measurements?.filter(item => sameContext(item, context)).at(-1) : undefined;
  const qualityMode = ['quality', 'highest', 'balanced'].includes(request.mode);
  const speedMode = ['fastest', 'speed', 'balanced'].includes(request.mode);
  const comparable = candidates.filter(model => {
    const item = measurement(model);
    return item && (!qualityMode || (score(item.quality) && item.evaluator_id === context.evaluator_id))
      && (!speedMode || item.duration_ms > 0);
  });
  const rank = model => {
    const item = measurement(model);
    if (!item) return 0;
    const speed = 1 / item.duration_ms;
    if (request.mode === 'fastest' || request.mode === 'speed') return speed;
    if (request.mode === 'highest' || request.mode === 'quality') return item.quality;
    // バランスは同条件の候補内で速度を正規化して比較する。
    const fastest = Math.min(...comparable.map(candidate => measurement(candidate).duration_ms));
    return item.quality / 100 + fastest / item.duration_ms;
  };
  const measured = new Set(comparable);
  candidates.sort((a, b) => Number(measured.has(b)) - Number(measured.has(a))
    || (measured.has(a) && measured.has(b) ? rank(b) - rank(a) : 0)
    || Number(Boolean(b.locations.length)) - Number(Boolean(a.locations.length))
    || a.bytes - b.bytes || a.id.localeCompare(b.id, 'en'));
  return candidates.length ? { model: forRuntime(candidates[0]), reason: comparable.length ? request.mode : 'unmeasured_fallback',
    requiresAcquisition: candidates[0].locations.length === 0 } : { model: null, reason: 'no_compatible_model' };
}

export function registerMediaModel(models, candidate) {
  const validated = validateMediaModel(candidate);
  const catalog = models.map(validateMediaModel);
  const sameId = catalog.find(item => item.id === validated.id);
  const sameHash = catalog.find(item => item.sha256 === validated.sha256);
  if (sameId && sameId.sha256 !== validated.sha256) throw new Error('Model ID is already assigned.');
  if (sameId && sameHash && sameId.id !== sameHash.id) throw new Error('Conflicting model identity.');
  if (sameHash) {
    const sameCapabilities = JSON.stringify(sameHash.capabilities) === JSON.stringify(validated.capabilities);
    let sameStructure = sameCapabilities;
    if (!sameCapabilities) {
      try { sameStructure = resolveCatalogStorageKind(sameHash.capabilities) === resolveCatalogStorageKind(validated.capabilities); }
      catch { sameStructure = false; }
    }
    if (sameHash.backend !== validated.backend || (sameHash.version && validated.version && sameHash.version !== validated.version)
        || sameHash.bytes !== validated.bytes || !sameStructure) {
      throw new Error('Conflicting model metadata.');
    }
    sameHash.capabilities = [...new Set([...sameHash.capabilities, ...validated.capabilities])];
    const refs = new Set(sameHash.locations.map(item => item.ref));
    sameHash.locations.push(...validated.locations.filter(item => !refs.has(item.ref)));
    return { models: catalog, id: sameHash.id, duplicate: true };
  }
  catalog.push(validated);
  return { models: catalog, id: validated.id, duplicate: false };
}
