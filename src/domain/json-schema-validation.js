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

export function assertJsonSchema(value, schema, path = '$', depth = 0) {
  if (!isRecord(schema) || depth > 64) fail(path, 'schema is missing or maximum nesting depth exceeded');
  if (Array.isArray(schema.anyOf)) {
    for (const candidate of schema.anyOf) {
      try {
        assertJsonSchema(value, candidate, path, depth + 1);
        return;
      } catch {}
    }
    fail(path, 'value does not match any allowed schema');
  }
  if (!matchesType(value, schema.type)) fail(path, `expected ${String(schema.type)}`);
  if (Array.isArray(schema.enum) && !schema.enum.some((item) => Object.is(item, value))) {
    fail(path, 'value is not in enum');
  }
  if (typeof value === 'string') {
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
