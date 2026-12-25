import { applyModelParameterPresetOperation, initializeModelParameterPresetCatalog,
  migrateLegacyModelParameterPresets } from '../domain/model-parameter-presets.js';
import { convertExternalModelParameterPresets, validateReviewedExternalModelPresets } from '../domain/external-model-parameter-presets.js';

export function createModelParameterPresetApplication({ settings, builtIns, userData, legacyPresetData, validateParameters,
  saveUserData, saveSettings, createId, createReviewId, hashText } = {}) {
  if (!settings || !Array.isArray(builtIns) || typeof validateParameters !== 'function'
      || typeof saveUserData !== 'function' || typeof saveSettings !== 'function' || typeof createId !== 'function') {
    throw new TypeError('Model parameter preset application ports are incomplete.');
  }
  if (typeof hashText !== 'function') throw new TypeError('Model parameter preset application requires a SHA-256 port.');
  const legacyMigration = migrateLegacyModelParameterPresets({ legacyPresetData, userData, builtIns, validateParameters });
  let state = initializeModelParameterPresetCatalog({ settings, builtIns,
    userData: legacyMigration.userData, validateParameters });
  const initialization = legacyMigration.changed
    ? Promise.resolve().then(() => saveUserData(structuredClone(state.userData)))
    : Promise.resolve();
  let queue = Promise.resolve();
  const pendingImports = new Map();

  function getCatalog() {
    return structuredClone({ presets: state.presets, active_preset_id: state.activePresetId,
      request_parameters: state.settings.request_parameters });
  }
  function commit(operation) {
    const pending = queue.then(async () => {
      await initialization;
      const previous = state;
      const next = applyModelParameterPresetOperation(previous, operation, { validateParameters, createId });
      await saveUserData(structuredClone(next.userData));
      try {
        await saveSettings(structuredClone(next.settings));
      } catch (error) {
        try { await saveUserData(structuredClone(previous.userData)); }
        catch (rollbackError) {
          throw Object.assign(new Error('Model preset settings save failed and user-data compensation also failed.', { cause: error }), {
            code: 'MODEL_PRESET_PARTIAL_COMMIT', rollbackError,
          });
        }
        throw error;
      }
      state = next;
      return getCatalog();
    });
    queue = pending.catch(() => undefined);
    return pending;
  }
  function prepareImport(source) {
    const converted = convertExternalModelParameterPresets(source, { validateParameters, hashText });
    return prepareConvertedImport(converted);
  }

  function prepareLibraryImport(entries) {
    if (!Array.isArray(entries) || entries.length > 512) throw new TypeError('Invalid library model presets.');
    const presets = [];
    let builtInCount = 0;
    for (const entry of entries) {
      if (!entry || typeof entry !== 'object' || Array.isArray(entry) || !['user', 'builtin'].includes(entry.origin)) {
        throw new TypeError('Invalid library model preset origin.');
      }
      if (entry.origin === 'builtin') { builtInCount++; continue; }
      if (typeof entry.id !== 'string' || !entry.id.trim() || entry.id.length > 128 || /^builtin:/iu.test(entry.id)
          || /[\u0000-\u001f\u007f]/u.test(entry.id) || typeof entry.name !== 'string' || !entry.name.trim()
          || entry.name.length > 64 || /[\u0000-\u001f\u007f]/u.test(entry.name)
          || !entry.request_parameters || typeof entry.request_parameters !== 'object' || Array.isArray(entry.request_parameters)) {
        throw new TypeError('Invalid library model preset.');
      }
      const parameters = validateParameters(entry.request_parameters);
      if (!Object.keys(parameters).length) throw new TypeError('Library model preset has no parameters.');
      presets.push({ id: entry.id, name: entry.name.trim(), request_parameters: parameters });
    }
    const result = prepareConvertedImport({ presets, ignored_fields: [] });
    return { ...result, builtin_skipped_count: builtInCount };
  }

  function prepareConvertedImport(converted) {
    const ids = new Set(state.presets.map((preset) => preset.id.toLocaleLowerCase('en-US')));
    const names = new Set(state.presets.map((preset) => preset.name.toLocaleLowerCase('en-US')));
    let skippedCount = 0;
    const presets = [];
    for (const sourcePreset of converted.presets) {
      const id = sourcePreset.id.toLocaleLowerCase('en-US');
      if (ids.has(id)) { skippedCount += 1; continue; }
      ids.add(id);
      let name = sourcePreset.name;
      let suffix = 2;
      while (names.has(name.toLocaleLowerCase('en-US'))) {
        const tail = ` (${suffix++})`;
        name = `${sourcePreset.name.slice(0, Math.max(0, 64 - tail.length)).trimEnd()}${tail}`;
      }
      names.add(name.toLocaleLowerCase('en-US'));
      presets.push({ ...structuredClone(sourcePreset), name });
    }
    if (!presets.length) return { status: 'empty', presets: [], skipped_count: skippedCount, ignored_fields: converted.ignored_fields };
    if (state.userData.presets.length + presets.length > 256) throw new RangeError('The user model preset limit would be exceeded.');
    if (pendingImports.size >= 16) throw new RangeError('Too many external model preset reviews are pending.');
    if (typeof createReviewId !== 'function') throw new TypeError('External model preset review ID provider is unavailable.');
    const reviewId = createReviewId();
    if (typeof reviewId !== 'string' || !reviewId.trim() || pendingImports.has(reviewId)) throw new TypeError('External model preset review ID is invalid.');
    pendingImports.set(reviewId, { presets: structuredClone(presets), skippedCount, ignoredFields: converted.ignored_fields });
    return { status: 'review', review_id: reviewId, presets: structuredClone(presets),
      skipped_count: skippedCount, ignored_fields: [...converted.ignored_fields] };
  }
  function saveReviewedImport(reviewId, reviewed) {
    const pending = queue.then(async () => {
      const prepared = pendingImports.get(reviewId);
      if (!prepared) throw Object.assign(new Error('External model preset review has expired.'), { code: 'MODEL_PRESET_REVIEW_EXPIRED' });
      const accepted = validateReviewedExternalModelPresets(reviewed, prepared.presets, state.presets, { validateParameters });
      if (!accepted.length) {
        pendingImports.delete(reviewId);
        return { status: 'empty', imported_count: 0, skipped_count: prepared.skippedCount + prepared.presets.length,
          ignored_fields: [...prepared.ignoredFields], catalog: getCatalog() };
      }
      if (state.userData.presets.length + accepted.length > 256) throw new RangeError('The user model preset limit would be exceeded.');
      const previous = state;
      const next = structuredClone(state);
      for (const preset of accepted) {
        const userPreset = { id: preset.id, name: preset.name, request_parameters: structuredClone(preset.request_parameters) };
        next.userData.presets.push(userPreset);
        next.presets.push({ ...structuredClone(userPreset), origin: 'user' });
      }
      await saveUserData(structuredClone(next.userData));
      state = next;
      pendingImports.delete(reviewId);
      return { status: 'saved', imported_count: accepted.length,
        skipped_count: prepared.skippedCount + (prepared.presets.length - accepted.length),
        ignored_fields: [...prepared.ignoredFields], catalog: getCatalog() };
    });
    queue = pending.catch(() => undefined);
    return pending;
  }
  return Object.freeze({ getCatalog, ready: () => initialization,
    select: (id) => commit({ type: 'select', id }),
    create: (name, requestParameters) => commit({ type: 'create', name,
      ...(requestParameters === undefined ? {} : { requestParameters }) }),
    saveValues: (id, values) => commit({ type: 'save-values', id, values }),
    rename: (id, name) => commit({ type: 'rename', id, name }),
    delete: (id) => commit({ type: 'delete', id }),
    prepareImport, prepareLibraryImport,
    saveReviewedImport,
    cancelImport: (reviewId) => ({ status: pendingImports.delete(reviewId) ? 'cancelled' : 'expired' }),
  });
}
