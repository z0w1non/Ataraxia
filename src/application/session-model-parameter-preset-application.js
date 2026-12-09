export function createSessionModelParameterPresetApplication({ sessionStore, modelParameterPresetApplication,
  validateParameters } = {}) {
  if (typeof sessionStore?.getModelParameterPresetSelection !== 'function'
      || typeof sessionStore?.setModelParameterPresetSelection !== 'function'
      || typeof modelParameterPresetApplication?.getCatalog !== 'function'
      || typeof validateParameters !== 'function') {
    throw new TypeError('Session model parameter preset application requires session, catalog, and validation ports.');
  }

  async function getSelection(projectName, sessionId) {
    const snapshot = await sessionStore.getModelParameterPresetSelection(projectName, sessionId);
    const catalog = modelParameterPresetApplication.getCatalog();
    const presets = [{ id: '@default', name: '共有プリセットを継承', origin: 'default' },
      ...catalog.presets.map((preset) => structuredClone(preset))];
    if (snapshot && !presets.some(({ id }) => id === snapshot.id)) {
      presets.push({ ...structuredClone(snapshot), origin: 'session-snapshot' });
    }
    return { presets, selected_id: snapshot?.id ?? '@default', snapshot: snapshot ? structuredClone(snapshot) : null };
  }

  async function setSelection(projectName, sessionId, presetId) {
    if (presetId === '@default') return sessionStore.setModelParameterPresetSelection(projectName, sessionId, null);
    if (typeof presetId !== 'string' || !presetId) throw new TypeError('Session preset ID is invalid.');
    const preset = modelParameterPresetApplication.getCatalog().presets.find(({ id }) => id === presetId);
    if (!preset) throw Object.assign(new Error('Model parameter preset was not found.'), { code: 'MODEL_PARAMETER_PRESET_NOT_FOUND' });
    const snapshot = { id: preset.id, name: preset.name, request_parameters: validateParameters(preset.request_parameters) };
    return sessionStore.setModelParameterPresetSelection(projectName, sessionId, snapshot);
  }

  return Object.freeze({ getSelection, setSelection,
    getSnapshot: (projectName, sessionId) => sessionStore.getModelParameterPresetSelection(projectName, sessionId) });
}
