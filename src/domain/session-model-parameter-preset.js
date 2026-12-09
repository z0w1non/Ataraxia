function invalid(message) {
  return Object.assign(new TypeError(message), { code: 'SESSION_PARAMETER_PRESET_INVALID' });
}

function clone(value) { return structuredClone(value); }

function validateSnapshot(snapshot, validateParameters) {
  if (!snapshot || typeof snapshot !== 'object' || Array.isArray(snapshot)
      || typeof snapshot.id !== 'string' || !snapshot.id.trim() || snapshot.id.length > 128
      || /[\u0000-\u001f\u007f]/u.test(snapshot.id)
      || typeof snapshot.name !== 'string' || !snapshot.name.trim() || snapshot.name.trim().length > 64
      || /[\u0000-\u001f\u007f]/u.test(snapshot.name)
      || !snapshot.request_parameters || typeof snapshot.request_parameters !== 'object'
      || Array.isArray(snapshot.request_parameters)) throw invalid('Session model parameter preset snapshot is incomplete.');
  const requestParameters = validateParameters(snapshot.request_parameters);
  if (!Object.hasOwn(requestParameters, 'context_size')) throw invalid('Session model parameter preset requires context_size.');
  return { id: snapshot.id, name: snapshot.name.trim(), request_parameters: requestParameters };
}

function validateSession(metadata) {
  if (!metadata || typeof metadata !== 'object' || Array.isArray(metadata)
      || metadata.artifact_type !== 'session' || typeof metadata.id !== 'string'
      || !/^session-[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$/u.test(metadata.id)) {
    throw invalid('Model parameter preset selection requires a valid session.');
  }
}

export function readSessionModelParameterPreset(metadata, { validateParameters } = {}) {
  if (typeof validateParameters !== 'function') throw invalid('Session model parameter preset validator is unavailable.');
  if (!metadata || typeof metadata !== 'object' || Array.isArray(metadata)) throw invalid('Session metadata is invalid.');
  const hasId = Object.hasOwn(metadata, 'active_parameter_preset_id');
  const hasSnapshot = Object.hasOwn(metadata, 'parameter_preset_snapshot');
  if (!hasId && !hasSnapshot) return null;
  if (!hasId || !hasSnapshot || typeof metadata.active_parameter_preset_id !== 'string'
      || !metadata.active_parameter_preset_id.trim() || metadata.parameter_preset_snapshot === null) {
    throw invalid('Session model parameter preset selection requires a matching immutable snapshot.');
  }
  const snapshot = validateSnapshot(metadata.parameter_preset_snapshot, validateParameters);
  if (snapshot.id !== metadata.active_parameter_preset_id) throw invalid('Session model parameter preset snapshot does not match its selected ID.');
  return snapshot;
}

export function setSessionModelParameterPreset(metadata, preset, { validateParameters } = {}) {
  if (typeof validateParameters !== 'function') throw invalid('Session model parameter preset validator is unavailable.');
  validateSession(metadata);
  const updated = clone(metadata);
  if (preset === null || preset === undefined) {
    delete updated.active_parameter_preset_id;
    delete updated.parameter_preset_snapshot;
    return updated;
  }
  const snapshot = validateSnapshot(preset, validateParameters);
  updated.active_parameter_preset_id = snapshot.id;
  updated.parameter_preset_snapshot = snapshot;
  return updated;
}

export function applySessionModelParameterPreset(completionConfig, preset, { validateParameters } = {}) {
  if (!completionConfig || typeof completionConfig !== 'object' || Array.isArray(completionConfig)) {
    throw invalid('Effective model completion configuration is invalid.');
  }
  const resolved = clone(completionConfig);
  if (preset !== null && preset !== undefined) {
    resolved.override = validateSnapshot(preset, validateParameters).request_parameters;
  }
  return resolved;
}
