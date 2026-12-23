const invalid = (message) => Object.assign(new TypeError(message), { code: 'STRUCTURED_STATE_INVALID' });
const stale = () => Object.assign(new Error('Structured state revision has changed.'), { code: 'STRUCTURED_STATE_STALE' });
const record = (value) => value !== null && typeof value === 'object' && !Array.isArray(value)
  && [Object.prototype, null].includes(Object.getPrototypeOf(value));
const safeKey = (key) => typeof key === 'string' && /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/u.test(key)
  && !['__proto__', 'prototype', 'constructor'].includes(key);
const own = (value, key) => Object.hasOwn(value, key);
const fail = (message) => { throw invalid(message); };

function checkSchema(schema, depth = 0) {
  if (!record(schema) || depth > 16) fail('Invalid structured state schema.');
  const keywords = {
    object: ['properties', 'required', 'additionalProperties'],
    array: ['items', 'minItems', 'maxItems'],
    string: ['minLength', 'maxLength'],
    number: ['minimum', 'maximum'],
    integer: ['minimum', 'maximum'],
    boolean: [],
  };
  if (!own(keywords, schema.type) || Object.keys(schema).some((key) => key !== 'type' && !keywords[schema.type].includes(key))) {
    fail('Unsupported structured state schema keyword or type.');
  }
  const bounds = { array: ['minItems', 'maxItems'], string: ['minLength', 'maxLength'],
    number: ['minimum', 'maximum'], integer: ['minimum', 'maximum'] }[schema.type];
  if (bounds) {
    for (const key of bounds) {
      if (own(schema, key) && (!Number.isFinite(schema[key])
          || (['array', 'string'].includes(schema.type) && (!Number.isSafeInteger(schema[key]) || schema[key] < 0)))) fail('Invalid schema bound.');
    }
    if (own(schema, bounds[0]) && own(schema, bounds[1]) && schema[bounds[0]] > schema[bounds[1]]) fail('Inverted schema bounds.');
  }
  if (schema.type === 'array') checkSchema(schema.items, depth + 1);
  if (schema.type === 'object') {
    if (!record(schema.properties) || Object.keys(schema.properties).length > 256
        || (own(schema, 'additionalProperties') && schema.additionalProperties !== false)) fail('Invalid object schema.');
    for (const [key, child] of Object.entries(schema.properties)) {
      if (!safeKey(key)) fail('Invalid property name.');
      checkSchema(child, depth + 1);
    }
    if (own(schema, 'required') && (!Array.isArray(schema.required)
        || new Set(schema.required).size !== schema.required.length
        || schema.required.some((key) => !safeKey(key) || !own(schema.properties, key)))) fail('Invalid required properties.');
  }
}

function checkValue(schema, value) {
  switch (schema.type) {
    case 'object':
      if (!record(value) || Object.keys(value).some((key) => !own(schema.properties, key))
          || (schema.required ?? []).some((key) => !own(value, key))) fail('Invalid object value.');
      for (const [key, child] of Object.entries(value)) checkValue(schema.properties[key], child);
      break;
    case 'array':
      if (!Array.isArray(value) || value.length < (schema.minItems ?? 0)
          || value.length > Math.min(schema.maxItems ?? 10000, 10000)) fail('Invalid array value.');
      for (const child of value) checkValue(schema.items, child);
      break;
    case 'string':
      if (typeof value !== 'string' || value.length < (schema.minLength ?? 0)
          || value.length > Math.min(schema.maxLength ?? 1048576, 1048576)) fail('Invalid string value.');
      break;
    case 'number':
    case 'integer':
      if (!Number.isFinite(value) || (schema.type === 'integer' && !Number.isSafeInteger(value))
          || value < (schema.minimum ?? -Infinity) || value > (schema.maximum ?? Infinity)) fail('Invalid numeric value.');
      break;
    case 'boolean':
      if (typeof value !== 'boolean') fail('Invalid boolean value.');
      break;
    default: fail('Unknown structured state type.');
  }
}

export function validateStructuredStateCatalog(source) {
  if (!record(source) || source.schema_version !== 1 || !Array.isArray(source.definitions)
      || source.definitions.length > 256) fail('Invalid structured state catalog.');
  const ids = new Set();
  for (const definition of source.definitions) {
    if (!record(definition) || !safeKey(definition.id) || typeof definition.name !== 'string'
        || !definition.name.trim() || definition.name.length > 128 || typeof definition.description !== 'string'
        || definition.description.length > 4096) fail('Invalid structured state definition.');
    const id = definition.id.toLowerCase();
    if (ids.has(id)) fail('Duplicate structured state definition.');
    ids.add(id);
    checkSchema(definition.schema);
    checkValue(definition.schema, definition.initial_value);
  }
  return structuredClone(source);
}

export function createStructuredState() {
  return { schema_version: 1, revision: 0, selected_ids: [], values: {} };
}

function checkState(state, expectedRevision) {
  if (!record(state) || state.schema_version !== 1 || !Number.isSafeInteger(state.revision) || state.revision < 0
      || state.revision >= Number.MAX_SAFE_INTEGER
      || !Array.isArray(state.selected_ids) || state.selected_ids.some((id) => !safeKey(id))
      || new Set(state.selected_ids).size !== state.selected_ids.length || !record(state.values)
      || Object.keys(state.values).some((id) => !safeKey(id))
      || state.selected_ids.some((id) => !own(state.values, id))) fail('Invalid session structured state.');
  if (state.revision !== expectedRevision) throw stale();
}

export function selectStructuredStates(catalog, state, ids, expectedRevision) {
  const definitions = validateStructuredStateCatalog(catalog).definitions;
  checkState(state, expectedRevision);
  if (!Array.isArray(ids) || new Set(ids).size !== ids.length
      || ids.some((id) => !definitions.some((definition) => definition.id === id))) fail('Unknown structured state selection.');
  const result = structuredClone(state);
  result.selected_ids = [...ids];
  for (const id of ids) {
    if (!own(result.values, id)) result.values[id] = structuredClone(definitions.find((definition) => definition.id === id).initial_value);
  }
  result.revision += 1;
  return result;
}

export function updateStructuredStateValues(catalog, state, changes, expectedRevision) {
  const definitions = validateStructuredStateCatalog(catalog).definitions;
  checkState(state, expectedRevision);
  if (!record(changes) || !Object.keys(changes).length) fail('Structured state changes must be an object.');
  for (const [id, value] of Object.entries(changes)) {
    const definition = definitions.find((entry) => entry.id === id);
    if (!definition || !state.selected_ids.includes(id)) fail('Structured state is not selected.');
    checkValue(definition.schema, value);
  }
  return { ...structuredClone(state), revision: state.revision + 1,
    values: { ...structuredClone(state.values), ...structuredClone(changes) } };
}

export function inspectStructuredStateCompatibility(catalog, state) {
  const definitions = validateStructuredStateCatalog(catalog).definitions;
  checkState(state, state?.revision);
  return Object.entries(state.values).filter(([id, value]) => {
    const definition = definitions.find((entry) => entry.id === id);
    if (!definition) return true;
    try { checkValue(definition.schema, value); return false; } catch { return true; }
  }).map(([id]) => id);
}

export function findStructuredStateDefinitionImpacts(previous, candidate) {
  const before = validateStructuredStateCatalog(previous).definitions;
  const after = validateStructuredStateCatalog(candidate).definitions;
  return before.filter((definition) => {
    const replacement = after.find((entry) => entry.id === definition.id);
    return !replacement || JSON.stringify(replacement.schema) !== JSON.stringify(definition.schema);
  }).map(({ id }) => id);
}
