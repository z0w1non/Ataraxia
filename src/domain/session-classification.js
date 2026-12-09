const statuses = new Set(['', 'backlog', 'todo', 'in_progress', 'waiting', 'done']);
const priorities = new Set(['', 'urgent', 'high', 'medium', 'low']);

function normalize(value, accepted, field) {
  if (typeof value !== 'string' || !accepted.has(value)) {
    throw Object.assign(new TypeError(`Session ${field} is invalid.`), { code: `SESSION_${field.toUpperCase()}_INVALID` });
  }
  return value;
}

export function normalizeSessionStatus(value) {
  return normalize(value, statuses, 'status');
}

export function normalizeSessionPriority(value) {
  return normalize(value, priorities, 'priority');
}
