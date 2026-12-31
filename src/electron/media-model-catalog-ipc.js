import { validateMediaModel, catalogRegistrationCapabilities } from '../domain/media-model-catalog.js';

const channels = ['list', 'files', 'register', 'unregister', 'select', 'copy', 'move', 'removeLocation', 'benchmark', 'setImageComponents'];
const text = value => typeof value === 'string' && value.trim().length > 0 && value.length <= 160
  && !/[\x00-\x1f\x7f]/u.test(value);

export function registerMediaModelCatalogIpc({ ipcMain, getMainWindow, catalog, chooseFile, inspectFile, confirmRemove, createId,
  confirmFileAction, createDestination, searchFiles, getBenchmarkContext = async () => null, benchmark, confirmBenchmark }) {
  if (![getMainWindow, chooseFile, inspectFile, confirmRemove, createId, catalog?.list, catalog?.register,
    catalog?.unregister, catalog?.select, catalog?.copyLocation, catalog?.moveLocation, catalog?.removeLocation, confirmFileAction,
    createDestination].every(port => typeof port === 'function')) throw new TypeError('Media catalog IPC ports are required.');
  let busy = false;
  function trusted(event) {
    const window = getMainWindow();
    if (!window || event?.sender?.id !== window.webContents.id || event?.senderFrame?.parent !== null
        || event.senderFrame.url !== window.webContents.getURL()) throw new Error('Untrusted media sender.');
    return window;
  }
  const summary = model => ({ id: model.id, label: model.label ?? model.id, version: model.version,
    sha256: model.sha256, bytes: model.bytes, license: model.license, capabilities: model.capabilities, imageComponents: model.imageComponents, ram_bytes: model.ram_bytes,
    vram_bytes: model.vram_bytes, measurements: model.measurements ?? [], last_used: model.last_used ?? null,
    curated: Boolean(model.source_asset_id), sourceAssetId: model.source_asset_id ?? null,
    locations: model.locations?.map((location, index) => ({ index, owned: location.owned })) ?? [] });
  ipcMain.handle('ataraxia:media-models:list', async event => {
    trusted(event);
    return (await catalog.list()).map(summary);
  });
  ipcMain.handle('ataraxia:media-models:files', async event => {
    trusted(event);
    if (!searchFiles) return [];
    return searchFiles.list();
  });
  ipcMain.handle('ataraxia:media-models:select', async (event, input) => {
    trusted(event);
    if (!input || !['fastest', 'speed', 'balanced', 'quality', 'highest', 'custom'].includes(input.mode)
        || !['ram_bytes', 'vram_bytes'].every(key => Number.isSafeInteger(input[key]) && input[key] >= 0)
        || (input.mode === 'custom' && (typeof input.modelId !== 'string' || !/^[a-z][a-z0-9-]{0,63}$/u.test(input.modelId)))) {
      throw new TypeError('Invalid model selection.');
    }
    const context = input.mode === 'custom' ? null : await getBenchmarkContext().catch(() => null);
    const result = await catalog.select({ mode: input.mode, ram_bytes: input.ram_bytes, vram_bytes: input.vram_bytes,
      ...(context ? { measurement_context: context } : {}),
      ...(input.mode === 'custom' ? { modelId: input.modelId } : {}),
      capability: 'image', platform: 'win32', backends: ['comfyui-nvidia'] });
    return { reason: result.reason, requiresAcquisition: result.requiresAcquisition ?? false,
      model: result.model ? summary(result.model) : null };
  });
  ipcMain.handle('ataraxia:media-models:benchmark', async (event, id) => {
    const window = trusted(event);
    if (busy || !benchmark || !confirmBenchmark || typeof id !== 'string' || !/^[a-z][a-z0-9-]{0,63}$/u.test(id)) {
      throw new TypeError('Invalid media benchmark.');
    }
    busy = true;
    try {
      const model = (await catalog.list()).find(item => item.id === id && item.capabilities.includes('image'));
      if (!model || !await confirmBenchmark(window, model)) return { cancelled: true };
      return { cancelled: false, ...await benchmark(id, { signal: AbortSignal.timeout(1200000) }) };
    } finally { busy = false; }
  });
  for (const action of ['copy', 'move', 'removeLocation']) ipcMain.handle('ataraxia:media-models:' + action, async (event, input) => {
    const window = trusted(event);
    if (busy) throw new Error('Media catalog is busy.');
    if (!input || typeof input.id !== 'string' || !/^[a-z][a-z0-9-]{0,63}$/u.test(input.id)
        || !Number.isSafeInteger(input.index) || input.index < 0) throw new TypeError('Invalid model location.');
    busy = true;
    try {
      const model = (await catalog.list()).find(item => item.id === input.id);
      const location = model?.locations[input.index];
      if (!location) throw new Error('Unknown model location.');
      if (action === 'move' && !location.owned) throw new Error('External model files cannot be moved.');
      const deleteFile = (action === 'removeLocation' || action === 'move') && location.owned;
      if (!await confirmFileAction(window, { action, label: model.label, deleteFile })) return { cancelled: true };
      const destination = action === 'removeLocation' ? null : await createDestination(window, model);
      if (action !== 'removeLocation' && !destination) return { cancelled: true };
      if (action === 'copy') await catalog.copyLocation(model.id, location.ref, destination);
      else if (action === 'move') return { cancelled: false, ...await catalog.moveLocation(model.id, location.ref, destination) };
      else await catalog.removeLocation(model.id, location.ref, { deleteFile });
      return { cancelled: false };
    } finally { busy = false; }
  });
  ipcMain.handle('ataraxia:media-models:register', async (event, input) => {
    const window = trusted(event);
    if (busy) throw new Error('Media catalog is busy.');
    const kind = input?.kind ?? 'image';
    const capabilities = catalogRegistrationCapabilities(kind);
    if (!input || !text(input.label)
        || !['version', 'license'].every(key => input[key] == null || text(input[key]))
        || !['ram_bytes', 'vram_bytes'].every(key => input[key] == null || Number.isSafeInteger(input[key]) && input[key] >= 0)) {
      throw new TypeError('Invalid media model metadata.');
    }
    const metadata = validateMediaModel({ id: 'model-' + createId(), label: input.label.trim(), version: input.version?.trim() || null,
      license: input.license?.trim() || null, ram_bytes: input.ram_bytes ?? null, vram_bytes: input.vram_bytes ?? null,
      backend: 'comfyui-nvidia', capabilities,
      platforms: ['win32'], sha256: '0'.repeat(64), bytes: 1, locations: [] });
    busy = true;
    try {
      const file = input.fileId === undefined ? await chooseFile(window) : await searchFiles?.resolve(input.fileId);
      if (!file) return { cancelled: true };
      const inspectionKind = { lora: 'lora', 'video-lora': 'lora', controlnet: 'controlnet', upscale: 'upscale' }[kind];
      await inspectFile(file, inspectionKind ? { kind: inspectionKind } : undefined);
      const result = await catalog.register(metadata, file);
      return { cancelled: false, id: result.id, duplicate: result.duplicate };
    } finally { busy = false; }
  });
  ipcMain.handle('ataraxia:media-models:setImageComponents', async (event, id, components) => {
    trusted(event);
    if (busy || typeof id !== 'string' || !/^[a-z][a-z0-9-]{0,63}$/u.test(id)) throw new Error('Invalid configuration request.');
    busy = true;
    try { await catalog.setImageComponents(id, components); return { saved: true }; }
    finally { busy = false; }
  });
  ipcMain.handle('ataraxia:media-models:unregister', async (event, id) => {
    const window = trusted(event);
    if (busy) throw new Error('Media catalog is busy.');
    if (typeof id !== 'string' || !/^[a-z][a-z0-9-]{0,63}$/u.test(id)) throw new TypeError('Invalid model ID.');
    busy = true;
    try {
      const model = (await catalog.list()).find(item => item.id === id);
      if (!model) throw new Error('Model is unknown.');
      if (!await confirmRemove(window, summary(model))) return { cancelled: true };
      await catalog.unregister(id);
      return { cancelled: false };
    } finally { busy = false; }
  });
  return () => { for (const channel of channels) ipcMain.removeHandler('ataraxia:media-models:' + channel); };
}
