export function formatConversationTimestamp(timestamp, { locale, timeZone } = {}) {
  if (typeof timestamp !== 'string' || !timestamp.trim()) return '';
  const instant = Date.parse(timestamp);
  if (!Number.isFinite(instant)) return '';
  try {
    const options = { dateStyle: 'medium', timeStyle: 'short', ...(timeZone ? { timeZone } : {}) };
    return new Intl.DateTimeFormat(locale || undefined, options).format(new Date(instant));
  } catch {
    return '';
  }
}
