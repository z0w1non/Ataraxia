import { normalizeSessionTags } from './session-tags.js';
import { normalizeSessionStatus, normalizeSessionPriority } from './session-classification.js';
import { normalizeSessionFlag } from './session-flags.js';

function normalize(field, value) {
  if (field === 'tags') return [...normalizeSessionTags(value)];
  if (field === 'status') return normalizeSessionStatus(value);
  if (field === 'priority') return normalizeSessionPriority(value);
  return normalizeSessionFlag(field, value);
}

// 現在値が操作直後と一致する場合に限り、対象の項目だけを復元する。
export function restoreSessionClassification(metadata, change) {
  if (!metadata || typeof metadata !== 'object' || Array.isArray(metadata) || !change || typeof change !== 'object') {
    throw new TypeError('Invalid session classification restoration.');
  }
  const { field } = change;
  const previous = normalize(field, change.previous);
  const expected = normalize(field, change.expected);
  const fallback = field === 'tags' ? [] : ['pinned', 'archived', 'unread'].includes(field) ? false : '';
  const current = normalize(field, metadata[field] ?? fallback);
  if (JSON.stringify(current) !== JSON.stringify(expected)) {
    throw Object.assign(new Error('Session classification changed.'), { code: 'SESSION_CLASSIFICATION_STALE' });
  }
  return { ...metadata, [field]: previous };
}
