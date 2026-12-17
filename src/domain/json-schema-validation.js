function fail(path, reason) {
  throw new TypeError(`${path}: ${reason}`);
}

function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function matchesType(value, type) {
  switch (type) {
    case 'object': return isRecord(value);
    case 'array': return Array.isArray(value);
    case 'string': return typeof value === 'string';
    case 'boolean': return typeof value === 'boolean';
    case 'integer': return typeof value === 'number' && Number.isSafeInteger(value);
    case 'number': return typeof value === 'number' && Number.isFinite(value);
    case 'null': return value === null;
    default: return false;
  }
}

const JSON_TYPES = new Set(['object', 'array', 'string', 'boolean', 'integer', 'number', 'null']);

function assertSchemaDefinition(schema, path = '$', depth = 0) {
  if (!isRecord(schema) || depth > 64) fail(path, 'schema is missing or maximum nesting depth exceeded');
  if (schema.type !== undefined && !JSON_TYPES.has(schema.type)) fail(path, `schema type ${String(schema.type)} is unsupported`);
  for (const keyword of ['allOf', 'anyOf', 'oneOf']) {
    if (schema[keyword] === undefined) continue;
    if (!Array.isArray(schema[keyword]) || schema[keyword].length === 0 || schema[keyword].length > 32) {
      fail(path, `${keyword} must contain between 1 and 32 schemas`);
    }
    schema[keyword].forEach((child, index) => assertSchemaDefinition(child, `${path}.${keyword}[${index}]`, depth + 1));
  }
  if (schema.not !== undefined) assertSchemaDefinition(schema.not, `${path}.not`, depth + 1);
  if (schema.properties !== undefined) {
    if (!isRecord(schema.properties)) fail(path, 'properties must be an object');
    for (const [name, child] of Object.entries(schema.properties)) assertSchemaDefinition(child, `${path}.properties.${name}`, depth + 1);
  }
  if (schema.items !== undefined) assertSchemaDefinition(schema.items, `${path}.items`, depth + 1);
  if (schema.additionalProperties !== undefined && typeof schema.additionalProperties !== 'boolean') {
    assertSchemaDefinition(schema.additionalProperties, `${path}.additionalProperties`, depth + 1);
  }
  if (schema.required !== undefined && (!Array.isArray(schema.required) || schema.required.some((name) => typeof name !== 'string'))) {
    fail(path, 'required must be an array of property names');
  }
  if (schema.enum !== undefined && (!Array.isArray(schema.enum) || schema.enum.length === 0)) fail(path, 'enum must be a nonempty array');
  if (schema.pattern !== undefined) {
    if (typeof schema.pattern !== 'string') fail(path, 'pattern must be a string');
    try { new RegExp(schema.pattern, 'u'); } catch { fail(path, 'schema contains an invalid pattern'); }
  }
}

export function assertJsonSchema(value, schema, path = '$', depth = 0) {
  assertSchemaDefinition(schema, path, depth);
  for (const keyword of ['allOf', 'anyOf', 'oneOf']) {
    if (schema[keyword] === undefined) continue;
    const matches = schema[keyword].map((candidate) => {
      try { assertJsonSchema(value, candidate, path, depth + 1); return true; }
      catch { return false; }
    });
    if (keyword === 'allOf' && matches.some((matched) => !matched)) fail(path, 'value does not match every allOf schema');
    if (keyword === 'anyOf' && !matches.some(Boolean)) fail(path, 'value does not match any allowed schema');
    if (keyword === 'oneOf' && matches.filter(Boolean).length !== 1) fail(path, 'value must match exactly one oneOf schema');
  }
  if (schema.not !== undefined) {
    if (!isRecord(schema.not)) fail(path, 'not must contain a schema object');
    let forbiddenMatch = true;
    try { assertJsonSchema(value, schema.not, path, depth + 1); } catch { forbiddenMatch = false; }
    if (forbiddenMatch) fail(path, 'value matches forbidden schema');
  }
  if (schema.type !== undefined && !matchesType(value, schema.type)) fail(path, `expected ${String(schema.type)}`);
  if (Array.isArray(schema.enum) && !schema.enum.some((item) => Object.is(item, value))) {
    fail(path, 'value is not in enum');
  }
  if (typeof value === 'string') {
    if (value.includes('\0')) fail(path, 'string contains a NUL character');
    if (Number.isInteger(schema.minLength) && value.length < schema.minLength) fail(path, 'string is shorter than minLength');
    if (Number.isInteger(schema.maxLength) && value.length > schema.maxLength) fail(path, 'string exceeds maxLength');
    if (typeof schema.pattern === 'string') {
      let pattern;
      try { pattern = new RegExp(schema.pattern, 'u'); } catch { fail(path, 'schema contains an invalid pattern'); }
      if (!pattern.test(value)) fail(path, 'string does not match pattern');
    }
  }
  if (typeof value === 'number') {
    if (Number.isFinite(schema.minimum) && value < schema.minimum) fail(path, 'number is below minimum');
    if (Number.isFinite(schema.maximum) && value > schema.maximum) fail(path, 'number exceeds maximum');
  }
  if (Array.isArray(value)) {
    if (Number.isInteger(schema.minItems) && value.length < schema.minItems) fail(path, 'array is shorter than minItems');
    if (Number.isInteger(schema.maxItems) && value.length > schema.maxItems) fail(path, 'array exceeds maxItems');
    if (schema.items !== undefined) value.forEach((item, index) => assertJsonSchema(item, schema.items, `${path}[${index}]`, depth + 1));
  }
  if (isRecord(value)) {
    if (Array.isArray(schema.required)) {
      for (const key of schema.required) if (!Object.hasOwn(value, key)) fail(`${path}.${key}`, 'required property is missing');
    }
    const properties = isRecord(schema.properties) ? schema.properties : {};
    for (const [key, propertyValue] of Object.entries(value)) {
      if (!Object.hasOwn(properties, key)) {
        if (schema.additionalProperties === false) fail(`${path}.${key}`, 'additional property is not allowed');
        continue;
      }
      assertJsonSchema(propertyValue, properties[key], `${path}.${key}`, depth + 1);
    }
  }
}
