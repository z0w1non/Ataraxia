const kinds = new Set(['connection', 'tool', 'permission', 'capacity']);
const statuses = new Set(['available', 'unavailable', 'unknown']);

// 観測結果は実行時の許可を付与しない。
export function evaluateWorkflowPreflight(checks) {
  if (!Array.isArray(checks) || !checks.length) throw new TypeError('Preflight checks are required.');
  const ids = new Set();
  for (const check of checks) {
    if (!check || typeof check.id !== 'string' || !/^[a-z][a-z0-9_-]{0,63}$/u.test(check.id)
        || ids.has(check.id) || !kinds.has(check.kind) || typeof check.required !== 'boolean'
        || !statuses.has(check.status)) throw new TypeError('Invalid preflight check.');
    ids.add(check.id);
  }
  const missing = checks.filter((check) => check.required && check.status === 'unavailable').map((check) => check.id);
  const unconfirmed = checks.filter((check) => check.required && check.status === 'unknown').map((check) => check.id);
  return { status: missing.length ? 'blocked' : unconfirmed.length ? 'unconfirmed' : 'ready',
    missing, unconfirmed, runtime_recheck_required: true };
}
