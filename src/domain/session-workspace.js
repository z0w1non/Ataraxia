const windowsAbsolutePath = /^(?:[A-Za-z]:[\\/]|\\\\)/u;

export function normalizeLegacySessionWorkspace(value, sessionId) {
  if (typeof value !== 'string' || typeof sessionId !== 'string' || !sessionId
      || value.includes('\0') || /[\u0001-\u001f\u007f]/u.test(value)) return null;
  const isWindows = windowsAbsolutePath.test(value);
  if (!isWindows && !value.startsWith('/')) return null;
  const segments = value.split(/[\\/]+/u).filter(Boolean);
  const suffix = segments.slice(-3);
  const equal = isWindows
    ? (left, right) => left.toLowerCase() === right.toLowerCase()
    : (left, right) => left === right;
  return suffix.length === 3 && equal(suffix[0], 'sessions') && equal(suffix[1], sessionId)
    && equal(suffix[2], 'workspace') ? 'workspace' : null;
}
