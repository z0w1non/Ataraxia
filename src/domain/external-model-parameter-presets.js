const OPEN_WEBUI_FIELDS = new Set(['temperature', 'top_p', 'top_k', 'max_tokens', 'seed', 'stop', 'presence_penalty', 'frequency_penalty']);
const LM_STUDIO_FIELDS = new Map([
  ['llm.prediction.temperature', 'temperature'], ['llm.prediction.topPSampling', 'top_p'],
  ['llm.prediction.topKSampling', 'top_k'], ['llm.prediction.maxPredictedTokens', 'max_tokens'],
  ['llm.prediction.seed', 'seed'], ['llm.prediction.llama.frequencyPenalty', 'frequency_penalty'],
  ['llm.prediction.llama.presencePenalty', 'presence_penalty'], ['llm.prediction.llama.repeatPenalty', 'repetition_penalty'],
  ['llm.prediction.repeatPenalty', 'repetition_penalty'],
]);
const CONTROL_CHARACTERS = /[\u0000-\u001f\u007f]/u;

function sha256(value, hashText) {
  const digest = hashText(value);
  if (typeof digest !== 'string' || !/^[a-f0-9]{64}$/u.test(digest)) {
    throw new TypeError('External model preset SHA-256 port returned an invalid digest.');
  }
  return digest;
}

function cleanName(value) {
  let name = value.trim();
  if (name.length > 64) name = name.slice(0, 64).trimEnd();
  if (!name) throw new TypeError('External model preset names must contain visible characters.');
  return name;
}

function assertSourceName(value) {
  if (typeof value !== 'string' || !value.trim() || value.length > 256 || CONTROL_CHARACTERS.test(value)) {
    throw new TypeError('External model preset names must contain 1 to 256 visible characters.');
  }
}

function parseDocument(source) {
  if (typeof source !== 'string' || !source.length || new TextEncoder().encode(source).byteLength > 4_194_304) {
    throw new RangeError('External model preset JSON is empty or exceeds the 4 MiB limit.');
  }
  const json = source.charCodeAt(0) === 0xfeff ? source.slice(1) : source;
  try { return JSON.parse(json); }
  catch (cause) { throw Object.assign(new TypeError('External model preset JSON is invalid.', { cause }), { code: 'MODEL_PRESET_IMPORT_INVALID_JSON' }); }
}

function normalizeOpenWebUi(document, validateParameters, hashText) {
  const entries = Array.isArray(document) ? document : [document];
  if (entries.length > 64) throw new RangeError('Open WebUI model JSON contains more than 64 models.');
  const ids = new Set();
  const names = new Set();
  const ignored = new Set();
  const presets = [];
  for (const entry of entries) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) throw new TypeError('Each Open WebUI model must be an object.');
    for (const field of ['id', 'name', 'params']) if (!Object.hasOwn(entry, field)) throw new TypeError(`Open WebUI model is missing '${field}'.`);
    if (typeof entry.id !== 'string' || !entry.id.trim() || entry.id.length > 256 || CONTROL_CHARACTERS.test(entry.id)
        || ids.has(entry.id.toLocaleLowerCase('en-US'))) throw new TypeError('Open WebUI model IDs must be unique non-empty strings of at most 256 visible characters.');
    ids.add(entry.id.toLocaleLowerCase('en-US'));
    assertSourceName(entry.name);
    if (!entry.params || typeof entry.params !== 'object' || Array.isArray(entry.params)) throw new TypeError('Open WebUI model params must be an object.');
    const values = {};
    for (const [key, rawValue] of Object.entries(entry.params)) {
      if (!OPEN_WEBUI_FIELDS.has(key)) { ignored.add(key); continue; }
      try {
        const value = key === 'stop' && typeof rawValue === 'string'
          ? rawValue.split(',').map((item) => item.trim()).filter(Boolean) : rawValue;
        Object.assign(values, validateParameters({ ...values, [key]: value }));
      } catch { ignored.add(key); }
    }
    for (const key of ['base_model_id', 'meta', 'access_grants', 'user_id', 'is_active', 'updated_at', 'created_at']) {
      if (Object.hasOwn(entry, key)) ignored.add(key);
    }
    if (!Object.keys(values).length) { ignored.add('model_without_portable_parameters'); continue; }
    const originalName = cleanName(entry.name);
    let name = originalName;
    let suffix = 2;
    while (names.has(name.toLocaleLowerCase('en-US'))) {
      const tail = ` (${suffix++})`;
      name = `${originalName.slice(0, Math.max(0, 64 - tail.length)).trimEnd()}${tail}`;
    }
    names.add(name.toLocaleLowerCase('en-US'));
    presets.push({ id: `openwebui-${sha256(entry.id.toLocaleLowerCase('en-US'), hashText).slice(0, 24)}`, name,
      request_parameters: validateParameters(values) });
  }
  return { presets, ignored_fields: [...ignored].sort((a, b) => a.localeCompare(b, 'en-US')) };
}

function normalizeLmStudio(document, validateParameters, hashText) {
  if (!document || typeof document !== 'object' || Array.isArray(document)) throw new TypeError('LM Studio preset must be an object.');
  assertSourceName(document.name);
  if (!document.operation || typeof document.operation !== 'object' || Array.isArray(document.operation)
      || !Array.isArray(document.operation.fields)) {
    throw new TypeError('LM Studio preset must contain a name and a bounded operation.fields array.');
  }
  if (document.operation.fields.length > 512) throw new RangeError('LM Studio preset contains more than 512 fields.');
  const values = {};
  const fieldKeys = new Set();
  const ignored = new Set();
  for (const field of document.operation.fields) {
    if (!field || typeof field !== 'object' || Array.isArray(field) || typeof field.key !== 'string' || !field.key.trim()
        || !Object.hasOwn(field, 'value')) throw new TypeError('LM Studio operation fields require a unique key and value.');
    if (fieldKeys.has(field.key)) throw new TypeError(`LM Studio preset contains duplicate field '${field.key}'.`);
    fieldKeys.add(field.key);
    const target = LM_STUDIO_FIELDS.get(field.key);
    if (!target) { ignored.add(field.key); continue; }
    let value = field.value;
    if (value && typeof value === 'object' && !Array.isArray(value) && Object.hasOwn(value, 'checked')) {
      if (typeof value.checked !== 'boolean' || !Object.hasOwn(value, 'value')) {
        throw new TypeError(`LM Studio optional field '${field.key}' has an invalid checked/value envelope.`);
      }
      if (!value.checked) { ignored.add(field.key); continue; }
      value = value.value;
    }
    try { Object.assign(values, validateParameters({ ...values, [target]: value })); }
    catch { ignored.add(field.key); }
  }
  for (const key of ['identifier', 'load', 'systemPrompt', 'meta', 'revision', 'manifest']) if (Object.hasOwn(document, key)) ignored.add(key);
  const name = cleanName(document.name);
  if (!Object.keys(values).length) return { presets: [], ignored_fields: [...ignored].sort((a, b) => a.localeCompare(b, 'en-US')) };
  const stableIdentity = typeof document.identifier === 'string' && document.identifier.trim() ? document.identifier : document.name;
  return { presets: [{ id: `lmstudio-${sha256(stableIdentity.trim().toLocaleLowerCase('en-US'), hashText).slice(0, 24)}`, name,
    request_parameters: validateParameters(values) }], ignored_fields: [...ignored].sort((a, b) => a.localeCompare(b, 'en-US')) };
}

export function convertExternalModelParameterPresets(source, { validateParameters, hashText } = {}) {
  if (typeof validateParameters !== 'function') throw new TypeError('External model preset converter requires a parameter validator.');
  if (typeof hashText !== 'function') throw new TypeError('External model preset converter requires a SHA-256 port.');
  const document = parseDocument(source);
  if (document && !Array.isArray(document) && typeof document === 'object' && Object.hasOwn(document, 'operation')) {
    return normalizeLmStudio(document, validateParameters, hashText);
  }
  if (!Array.isArray(document) && (!document || typeof document !== 'object')) {
    throw new TypeError('Open WebUI model JSON root must be a model object or an array of model objects.');
  }
  return normalizeOpenWebUi(document, validateParameters, hashText);
}

export function validateReviewedExternalModelPresets(reviewed, candidates, existingPresets, { validateParameters } = {}) {
  if (!Array.isArray(reviewed) || !Array.isArray(candidates) || !Array.isArray(existingPresets)
      || typeof validateParameters !== 'function' || reviewed.length > candidates.length) {
    throw new TypeError('Reviewed external model preset input is invalid.');
  }
  const candidateById = new Map(candidates.map((preset) => [preset.id.toLocaleLowerCase('en-US'), preset]));
  const ids = new Set(existingPresets.map((preset) => preset.id.toLocaleLowerCase('en-US')));
  const names = new Set(existingPresets.map((preset) => preset.name.toLocaleLowerCase('en-US')));
  const seen = new Set();
  return reviewed.map((item) => {
    if (!item || typeof item !== 'object' || Array.isArray(item) || typeof item.id !== 'string') {
      throw new TypeError('Reviewed external model preset must preserve its candidate ID.');
    }
    const normalizedId = item.id.toLocaleLowerCase('en-US');
    const original = candidateById.get(normalizedId);
    if (!original || seen.has(normalizedId) || ids.has(normalizedId)) {
      throw new TypeError('Reviewed external model preset ID is unknown, duplicated, or already in use.');
    }
    seen.add(normalizedId);
    if (typeof item.name !== 'string') throw new TypeError('Reviewed external model preset name must be text.');
    const name = item.name.trim();
    if (!name || name.length > 64 || CONTROL_CHARACTERS.test(name) || names.has(name.toLocaleLowerCase('en-US'))) {
      throw new TypeError('Reviewed external model preset name is invalid or already in use.');
    }
    if (!item.request_parameters || typeof item.request_parameters !== 'object' || Array.isArray(item.request_parameters)) {
      throw new TypeError('Reviewed external model preset parameters must be an object.');
    }
    const requestParameters = validateParameters(item.request_parameters);
    if (!Object.keys(requestParameters).length) throw new TypeError('Reviewed external model preset must retain a portable parameter.');
    ids.add(normalizedId);
    names.add(name.toLocaleLowerCase('en-US'));
    return { id: original.id, name, request_parameters: requestParameters };
  });
}
