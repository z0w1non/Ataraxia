const idPattern = /^[a-z][a-z0-9-]{0,63}$/u;
const token = value => typeof value === 'string' && idPattern.test(value);
const bytes = value => Number.isSafeInteger(value) && value >= 0;
const score = value => Number.isFinite(value) && value >= 0 && value <= 100;
const list = value => Array.isArray(value) && value.length > 0 && value.every(token) && new Set(value).size === value.length;
export const mediaSelectionModes = Object.freeze(['fastest', 'speed', 'balanced', 'quality', 'highest', 'custom']);

export function validateMediaModel(model) {
  if (!model || !token(model.id) || !token(model.backend) || !list(model.capabilities) || !list(model.platforms)
      || (model.label !== undefined && (typeof model.label !== 'string' || !model.label.trim() || model.label.length > 160))
      || typeof model.version !== 'string' || !model.version || model.version.length > 160
      || !/^[a-f0-9]{64}$/u.test(model.sha256) || !bytes(model.bytes) || model.bytes < 1
      || !bytes(model.ram_bytes) || !bytes(model.vram_bytes) || !score(model.quality) || !score(model.speed)
      || typeof model.license !== 'string' || !model.license || !Array.isArray(model.locations)
      || model.locations.some(item => !item || typeof item.ref !== 'string' || !item.ref || typeof item.owned !== 'boolean')
      || new Set(model.locations.map(item => item.ref)).size !== model.locations.length
      || (model.last_used !== undefined && (typeof model.last_used !== 'string'
        || !Number.isFinite(Date.parse(model.last_used))))) throw new TypeError('Invalid media model.');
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
    && model.platforms.includes(request.platform) && request.backends.includes(model.backend)
    && model.ram_bytes <= request.ram_bytes && model.vram_bytes <= request.vram_bytes);
  if (request.modelId !== undefined || request.mode === 'custom') {
    if (!token(request.modelId)) throw new TypeError('An explicit model ID is required.');
    const model = candidates.find(item => item.id === request.modelId);
    return model ? { model, reason: 'explicit', requiresAcquisition: model.locations.length === 0 }
      : { model: null, reason: 'explicit_unavailable' };
  }
  const weight = { fastest: 0, speed: 0.25, balanced: 0.5, quality: 0.75, highest: 1 }[request.mode];
  const rank = model => model.quality * weight + model.speed * (1 - weight);
  candidates.sort((a, b) => rank(b) - rank(a) || Number(Boolean(b.locations.length)) - Number(Boolean(a.locations.length))
    || a.bytes - b.bytes || a.id.localeCompare(b.id, 'en'));
  return candidates.length ? { model: candidates[0], reason: request.mode, score: rank(candidates[0]),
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
    if (sameHash.backend !== validated.backend || sameHash.version !== validated.version
        || sameHash.bytes !== validated.bytes || JSON.stringify(sameHash.capabilities) !== JSON.stringify(validated.capabilities)) {
      throw new Error('Conflicting model metadata.');
    }
    const refs = new Set(sameHash.locations.map(item => item.ref));
    sameHash.locations.push(...validated.locations.filter(item => !refs.has(item.ref)));
    return { models: catalog, id: sameHash.id, duplicate: true };
  }
  catalog.push(validated);
  return { models: catalog, id: validated.id, duplicate: false };
}
