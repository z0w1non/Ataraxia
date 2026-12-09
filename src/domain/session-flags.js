const sessionFlagFields = new Set(['pinned', 'archived', 'unread']);

export function normalizeSessionFlag(field, value) {
  if (!sessionFlagFields.has(field) || typeof value !== 'boolean') {
    const normalizedField = sessionFlagFields.has(field) ? field : 'flag';
    throw Object.assign(new TypeError(`Session ${normalizedField} must be a boolean.`), {
      code: `SESSION_${normalizedField.toUpperCase()}_INVALID`,
    });
  }
  return value;
}
