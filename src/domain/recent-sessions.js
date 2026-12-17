function compareRecent(left, right) {
  const timestampDifference = Date.parse(right.lastRequestAt) - Date.parse(left.lastRequestAt);
  if (timestampDifference) return timestampDifference;
  const leftProject = left.projectName.toLowerCase();
  const rightProject = right.projectName.toLowerCase();
  if (leftProject !== rightProject) return leftProject < rightProject ? -1 : 1;
  if (left.session.id === right.session.id) return 0;
  return left.session.id < right.session.id ? -1 : 1;
}

export function orderRecentSessions(entries, maximum = 10) {
  if (!Array.isArray(entries)) throw new TypeError('Recent sessions must be an array.');
  if (!Number.isSafeInteger(maximum) || maximum < 0) throw new RangeError('Recent session limit must be a nonnegative integer.');
  const eligible = entries.filter((entry) => entry && typeof entry.projectName === 'string'
    && entry.session && typeof entry.session.id === 'string' && entry.session.archived !== true
    && typeof entry.lastRequestAt === 'string' && Number.isFinite(Date.parse(entry.lastRequestAt)));
  const group = (predicate) => eligible.filter(predicate).sort(compareRecent);
  const pinnedUnread = group(({ session }) => session.pinned === true && session.unread === true);
  const pinnedRead = group(({ session }) => session.pinned === true && session.unread !== true);
  const unpinnedUnread = group(({ session }) => session.pinned !== true && session.unread === true);
  const unpinnedRead = group(({ session }) => session.pinned !== true && session.unread !== true).slice(0, maximum);
  return [...pinnedUnread, ...pinnedRead, ...unpinnedUnread, ...unpinnedRead];
}
