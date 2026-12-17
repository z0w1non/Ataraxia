const presetNameLimit = 64;

function invalid(message) { return Object.assign(new TypeError(message), { code: 'MODEL_PARAMETER_PRESET_INVALID' }); }
function clone(value) { return structuredClone(value); }
function normalizeName(value) {
  if (typeof value !== 'string') throw invalid('Model parameter preset name must be text.');
  const name = value.trim();
  if (!name || name.length > presetNameLimit || /[\u0000-\u001f\u007f]/u.test(name)) throw invalid('Model parameter preset name must contain 1 to 64 visible characters.');
  return name;
}
function normalizeId(value, { user = false } = {}) {
  if (typeof value !== 'string' || !value.trim() || value.length > 128 || /[\u0000-\u001f\u007f]/u.test(value)
      || (user && /^builtin:/iu.test(value))) throw invalid('Model parameter preset ID is invalid.');
  return value;
}
function requireObject(value, label) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw invalid(`${label} must be an object.`);
  return clone(value);
}
function normalizeUserData(value, builtIns, validateParameters) {
  const data = value === undefined || value === null
    ? { schema_version: 1, active_preset_id: '', presets: [], overrides: [] } : requireObject(value, 'User model preset data');
  if (data.schema_version !== 1 || !Array.isArray(data.presets) || !Array.isArray(data.overrides)
      || data.presets.length > 256 || data.overrides.length > 256) throw invalid('User model preset data has an unsupported or malformed structure.');
  const users = data.presets.map((item) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) throw invalid('User model preset is malformed.');
    return { id: normalizeId(item.id, { user: true }), name: normalizeName(item.name),
      request_parameters: validateParameters(requireObject(item.request_parameters, 'Preset parameters')) };
  });
  const overrides = data.overrides.map((item) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) throw invalid('Built-in preset override is malformed.');
    const target = builtIns.find((preset) => preset.id === item.id);
    if (!target) throw invalid('Built-in preset override references an unknown ID.');
    const override = { id: target.id };
    if (item.name !== undefined) override.name = normalizeName(item.name);
    if (item.request_parameters !== undefined) override.request_parameters = validateParameters(requireObject(item.request_parameters, 'Preset override parameters'));
    return override;
  });
  return { schema_version: 1, active_preset_id: typeof data.active_preset_id === 'string' ? data.active_preset_id : '', presets: users, overrides };
}

export function migrateLegacyModelParameterPresets({ legacyPresetData, userData, builtIns, validateParameters } = {}) {
  if (!Array.isArray(builtIns) || typeof validateParameters !== 'function') {
    throw invalid('Legacy model parameter preset migration requires built-ins and parameter validation.');
  }
  const normalizedBuiltIns = builtIns.map((preset) => ({
    id: normalizeId(preset?.id), name: normalizeName(preset?.name),
    request_parameters: validateParameters(requireObject(preset?.request_parameters, 'Built-in preset parameters')),
  }));
  const normalized = normalizeUserData(userData, normalizedBuiltIns, validateParameters);
  if (legacyPresetData === undefined || legacyPresetData === null) return { userData: normalized, changed: false };
  if (!legacyPresetData || typeof legacyPresetData !== 'object' || Array.isArray(legacyPresetData)
      || !Array.isArray(legacyPresetData.presets) || legacyPresetData.presets.length > 256
      || (legacyPresetData.active_preset_id !== undefined && typeof legacyPresetData.active_preset_id !== 'string')) {
    throw invalid('Legacy model parameter preset data is malformed.');
  }

  const allBuiltInIds = new Set(normalizedBuiltIns.map(({ id }) => id.toLocaleLowerCase('en-US')));
  const ids = new Set(normalized.presets.map(({ id }) => id.toLocaleLowerCase('en-US')));
  const names = new Set([...normalizedBuiltIns, ...normalized.presets].map(({ name }) => name.toLocaleLowerCase('en-US')));
  let changed = false;
  for (const legacy of legacyPresetData.presets) {
    if (!legacy || typeof legacy !== 'object' || Array.isArray(legacy)) throw invalid('Legacy model preset is malformed.');
    if (legacy.origin === 'builtin' || allBuiltInIds.has(String(legacy.id ?? '').toLocaleLowerCase('en-US'))) continue;
    const id = normalizeId(legacy.id, { user: true });
    const normalizedId = id.toLocaleLowerCase('en-US');
    if (ids.has(normalizedId)) continue;
    let name = normalizeName(legacy.name);
    const baseName = name;
    let suffix = 2;
    while (names.has(name.toLocaleLowerCase('en-US'))) {
      const tail = ` (${suffix++})`;
      name = `${baseName.slice(0, Math.max(0, presetNameLimit - tail.length)).trimEnd()}${tail}`;
    }
    const requestParameters = validateParameters(requireObject(legacy.request_parameters, 'Legacy preset parameters'));
    normalized.presets.push({ id, name, request_parameters: requestParameters });
    ids.add(normalizedId);
    names.add(name.toLocaleLowerCase('en-US'));
    changed = true;
  }

  const activePresetId = legacyPresetData.active_preset_id;
  const activeIdExists = typeof activePresetId === 'string'
    && (ids.has(activePresetId.toLocaleLowerCase('en-US')) || allBuiltInIds.has(activePresetId.toLocaleLowerCase('en-US')));
  if (!normalized.active_preset_id && activeIdExists) {
    normalized.active_preset_id = activePresetId;
    changed = true;
  }
  return { userData: normalized, changed };
}

export function initializeModelParameterPresetCatalog({ settings, builtIns, userData, validateParameters } = {}) {
  if (!settings || typeof settings !== 'object' || Array.isArray(settings) || typeof validateParameters !== 'function'
      || !Array.isArray(builtIns) || !builtIns.length || builtIns.length > 256) throw invalid('Model parameter preset initialization inputs are incomplete.');
  const normalizedBuiltIns = builtIns.map((preset) => {
    if (!preset || typeof preset !== 'object' || Array.isArray(preset)) throw invalid('Built-in model preset is malformed.');
    return { ...clone(preset), id: normalizeId(preset.id), name: normalizeName(preset.name),
      request_parameters: validateParameters(requireObject(preset.request_parameters, 'Built-in preset parameters')),
      origin: 'builtin', source_name: preset.name, source_name_en: preset.name_en,
      source_request_parameters: clone(preset.request_parameters), has_user_override: false };
  });
  const ids = new Set();
  const names = new Set();
  for (const preset of normalizedBuiltIns) {
    if (ids.has(preset.id.toLocaleLowerCase('en-US')) || names.has(preset.name.toLocaleLowerCase('en-US'))) throw invalid('Built-in model preset IDs and names must be unique.');
    ids.add(preset.id.toLocaleLowerCase('en-US')); names.add(preset.name.toLocaleLowerCase('en-US'));
  }
  const normalizedUserData = normalizeUserData(userData, normalizedBuiltIns, validateParameters);
  for (const override of normalizedUserData.overrides) {
    const preset = normalizedBuiltIns.find((entry) => entry.id === override.id);
    if (override.name) {
      preset.name = override.name;
      if (typeof preset.name_en === 'string') preset.name_en = override.name;
    }
    if (override.request_parameters) preset.request_parameters = clone(override.request_parameters);
    preset.has_user_override = true;
  }
  const userPresets = normalizedUserData.presets.map((preset) => ({ ...clone(preset), origin: 'user' }));
  const all = [...normalizedBuiltIns, ...userPresets];
  const allIds = new Set(); const allNames = new Set();
  for (const preset of all) {
    const id = preset.id.toLocaleLowerCase('en-US'); const name = preset.name.toLocaleLowerCase('en-US');
    if (allIds.has(id) || allNames.has(name)) throw invalid('Model parameter preset IDs and names must be unique, case-insensitively.');
    allIds.add(id); allNames.add(name);
  }
  const settingsCopy = clone(settings);
  let activePresetId = normalizedUserData.active_preset_id || settingsCopy.active_parameter_preset_id || '';
  let active = all.find((preset) => preset.id === activePresetId);
  const currentParameters = validateParameters(requireObject(settingsCopy.request_parameters, 'Current model parameters'));
  if (!active) active = all.find((preset) => JSON.stringify(preset.request_parameters) === JSON.stringify(currentParameters));
  if (!active) {
    let id = 'legacy-current'; let suffix = 1;
    while (allIds.has(id.toLocaleLowerCase('en-US'))) id = `legacy-current-${suffix++}`;
    let name = '以前の共有設定'; suffix = 1;
    while (allNames.has(name.toLocaleLowerCase('en-US'))) name = `以前の共有設定 ${suffix++}`;
    const preserved = { id, name, request_parameters: clone(currentParameters), origin: 'user' };
    all.push(preserved); normalizedUserData.presets.push({ id: preserved.id, name: preserved.name, request_parameters: clone(preserved.request_parameters) });
    allIds.add(id.toLocaleLowerCase('en-US')); allNames.add(name.toLocaleLowerCase('en-US'));
    active = preserved;
  }
  activePresetId = active.id;
  if (Object.hasOwn(settingsCopy, 'active_parameter_preset_id')) settingsCopy.active_parameter_preset_id = activePresetId;
  settingsCopy.request_parameters = clone(active.request_parameters);
  normalizedUserData.active_preset_id = activePresetId;
  return { presets: all, userData: normalizedUserData, settings: settingsCopy, activePresetId };
}

export function applyModelParameterPresetOperation(current, operation, { validateParameters, createId } = {}) {
  if (!current || !Array.isArray(current.presets) || !current.userData || typeof validateParameters !== 'function'
      || !operation || typeof operation !== 'object' || Array.isArray(operation)) throw invalid('Model preset operation inputs are incomplete.');
  const state = clone(current); const find = (id) => state.presets.find((preset) => preset.id === id);
  const requirePreset = (id) => find(id) ?? (() => { throw invalid('Model parameter preset was not found.'); })();
  const assertNameAvailable = (name, exceptId = '') => {
    const normalized = normalizeName(name);
    if (state.presets.some((preset) => preset.id !== exceptId && preset.name.toLocaleLowerCase('en-US') === normalized.toLocaleLowerCase('en-US'))) throw invalid('Model parameter preset name is already in use.');
    return normalized;
  };
  switch (operation.type) {
    case 'create': {
      if (operation.id === undefined && typeof createId !== 'function') throw invalid('Model parameter preset ID provider is unavailable.');
      const id = normalizeId(operation.id ?? createId(), { user: true });
      if (state.presets.some((preset) => preset.id.toLocaleLowerCase('en-US') === id.toLocaleLowerCase('en-US'))) throw invalid('Model parameter preset ID is already in use.');
      const name = assertNameAvailable(operation.name);
      const requestParameters = validateParameters(requireObject(operation.requestParameters ?? state.settings.request_parameters, 'New preset parameters'));
      const preset = { id, name, request_parameters: requestParameters, origin: 'user' };
      state.presets.push(preset); state.userData.presets.push({ id, name, request_parameters: clone(requestParameters) });
      if (Object.hasOwn(state.settings, 'active_parameter_preset_id')) state.settings.active_parameter_preset_id = id;
      state.userData.active_preset_id = id;
      state.settings.request_parameters = clone(requestParameters); state.activePresetId = id;
      break;
    }
    case 'save-values': {
      const preset = requirePreset(operation.id);
      if (preset.origin !== 'user') throw invalid('Built-in model parameter presets cannot be overwritten.');
      const changes = requireObject(operation.values, 'Preset parameter updates');
      const parameters = validateParameters({ ...preset.request_parameters, ...changes });
      preset.request_parameters = parameters;
      const stored = state.userData.presets.find((item) => item.id === preset.id); stored.request_parameters = clone(parameters);
      if (state.activePresetId === preset.id) state.settings.request_parameters = clone(parameters);
      break;
    }
    case 'rename': {
      const preset = requirePreset(operation.id); const name = assertNameAvailable(operation.name, preset.id);
      preset.name = name;
      if (preset.origin === 'user') state.userData.presets.find((item) => item.id === preset.id).name = name;
      else {
        const override = state.userData.overrides.find((item) => item.id === preset.id) ?? { id: preset.id };
        override.name = name;
        if (!state.userData.overrides.includes(override)) state.userData.overrides.push(override);
        preset.has_user_override = true;
      }
      break;
    }
    case 'select': {
      const preset = requirePreset(operation.id);
      state.activePresetId = preset.id; state.userData.active_preset_id = preset.id;
      if (Object.hasOwn(state.settings, 'active_parameter_preset_id')) state.settings.active_parameter_preset_id = preset.id;
      state.settings.request_parameters = clone(preset.request_parameters);
      break;
    }
    case 'delete': {
      const preset = requirePreset(operation.id);
      if (preset.origin !== 'user') throw invalid('Built-in model parameter presets cannot be deleted.');
      state.presets = state.presets.filter((item) => item.id !== preset.id);
      state.userData.presets = state.userData.presets.filter((item) => item.id !== preset.id);
      if (state.activePresetId === preset.id) {
        const replacement = state.presets[0]; state.activePresetId = replacement.id;
        if (Object.hasOwn(state.settings, 'active_parameter_preset_id')) state.settings.active_parameter_preset_id = replacement.id;
        state.userData.active_preset_id = replacement.id;
        state.settings.request_parameters = clone(replacement.request_parameters);
      }
      break;
    }
    default: throw invalid('Model parameter preset operation is not supported.');
  }
  return state;
}
