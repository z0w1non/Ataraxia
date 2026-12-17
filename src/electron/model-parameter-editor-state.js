function parameterSnapshot(value) {
  if (Array.isArray(value)) return value.map(parameterSnapshot);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.keys(value).sort().map((key) => [key, parameterSnapshot(value[key])]));
  }
  return value;
}

function fingerprint(parameters) {
  return JSON.stringify(parameterSnapshot(parameters));
}

export function createModelParameterEditorState() {
  let state = { initialized: false, loading: false, saving: false, dirty: false, presetId: '', origin: '' };
  let baseline;
  return Object.freeze({
    read: () => ({ ...state }),
    beginLoad() {
      state = { ...state, loading: true };
    },
    finishLoad(parameters, preset) {
      baseline = fingerprint(preset?.request_parameters ?? parameters);
      state = { initialized: true, loading: false, saving: false, dirty: fingerprint(parameters) !== baseline,
        presetId: preset?.id ?? '', origin: preset?.origin ?? '' };
    },
    failLoad() {
      baseline = undefined;
      state = { initialized: false, loading: false, saving: false, dirty: false, presetId: '', origin: '' };
    },
    change(parameters) {
      if (!state.initialized || state.loading) return;
      state = { ...state, dirty: fingerprint(parameters) !== baseline };
    },
    beginSave(presetId) {
      if (!state.initialized || state.loading || state.saving || !state.dirty
          || state.origin !== 'user' || state.presetId !== presetId) return false;
      state = { ...state, saving: true };
      return true;
    },
    failSave() {
      state = { ...state, saving: false };
    },
    saved(parameters, currentParameters = parameters) {
      if (!state.initialized || state.loading) return;
      baseline = fingerprint(parameters);
      state = { ...state, saving: false, dirty: fingerprint(currentParameters) !== baseline };
    },
    canOverwrite(presetId) {
      return state.initialized && !state.loading && !state.saving && state.dirty
        && state.origin === 'user' && state.presetId === presetId;
    },
  });
}
