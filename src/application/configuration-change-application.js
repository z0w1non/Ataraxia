import { isConfigurationChangeValueAllowed, isConversationConfigurationPath } from '../domain/configuration-change-proposal.js';

const invalid = () => Object.assign(new TypeError('Invalid configuration change.'), { code: 'CONFIGURATION_CHANGE_INVALID' });
const stale = () => Object.assign(new Error('Configuration changed during review.'), { code: 'CONFIGURATION_CHANGE_STALE' });
const equal = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const at = (object, path) => path.split('.').reduce((value, key) => value?.[key], object);
const put = (object, path, value) => {
  const parts = path.split('.');
  let parent = object;
  for (const part of parts.slice(0, -1)) parent = parent[part];
  parent[parts.at(-1)] = structuredClone(value);
};

// 履歴を先に保留記録し、保存中断後は実際の設定値と照合して回復する。
export function createConfigurationChangeApplication({ settings, references, loadHistory, saveHistory, createId, now }) {
  if ([settings?.get, settings?.update, settings?.validateValue, references?.search, loadHistory, saveHistory, createId, now]
    .some(port => typeof port !== 'function')) throw invalid();
  let queue = Promise.resolve();
  const serial = operation => {
    const next = queue.then(operation);
    queue = next.catch(() => undefined);
    return next;
  };
  async function history() {
    const data = await loadHistory() ?? { version: 1, entries: [], pending: null };
    if (data.version !== 1 || !Array.isArray(data.entries)) throw invalid();
    if (!data.pending) return data;
    const current = settings.get();
    const changes = data.pending.changes;
    if (!Array.isArray(changes) || !changes.length) throw invalid();
    if (changes.every(({ path, after }) => equal(at(current, path), after))) {
      data.entries = [...data.entries, data.pending].slice(-50);
    } else if (!changes.every(({ path, before }) => equal(at(current, path), before))) throw stale();
    data.pending = null;
    await saveHistory(data);
    return data;
  }
  async function validate(changes) {
    if (!Array.isArray(changes) || !changes.length || changes.length > 8) throw invalid();
    const seen = new Set(), result = [];
    for (const change of changes) {
      if (!change || !isConversationConfigurationPath(change.path) || seen.has(change.path)
          || typeof change.reason !== 'string' || !change.reason.trim() || change.reason.length > 512) throw invalid();
      seen.add(change.path);
      const ref = (await references.search(change.path, 20)).find(entry => entry.path === change.path && entry.editable);
      if (!ref || !Object.hasOwn(ref, 'current')) throw invalid();
      if (!equal(ref.current, change.current)) throw stale();
      if (!isConfigurationChangeValueAllowed(ref, change.value) || equal(ref.current, change.value)) throw invalid();
      settings.validateValue(change.path, change.value);
      result.push({ path: change.path, before: structuredClone(ref.current), after: structuredClone(change.value),
        reason: change.reason.trim() });
    }
    return result;
  }
  async function commit(changes, restoredFrom = null, source) {
    const journal = await history();
    const entry = { id: createId(), timestamp: now(), changes: await validate(changes), restoredFrom,
      ...(source ? { source: structuredClone(source) } : {}) };
    journal.pending = entry;
    await saveHistory(journal);
    try {
      await settings.update(candidate => {
        if (!entry.changes.every(({ path, before }) => equal(at(candidate, path), before))) throw stale();
        for (const { path, after } of entry.changes) {
          settings.validateValue(path, after);
          put(candidate, path, after);
        }
        return candidate;
      });
    } catch (error) {
      journal.pending = null;
      await saveHistory(journal);
      throw error;
    }
    journal.entries = [...journal.entries, entry].slice(-50);
    journal.pending = null;
    await saveHistory(journal);
    return structuredClone(entry);
  }
  return Object.freeze({
    apply: (changes, source) => serial(() => commit(changes, null, source)),
    list: () => serial(async () => structuredClone((await history()).entries)),
    restore: (id, source) => serial(async () => {
      const journal = await history(), entry = journal.entries.find(item => item.id === id);
      if (!entry) throw invalid();
      return commit(entry.changes.map(({ path, before, after }) => ({
        path, current: after, value: before, reason: 'Restore previous setting.',
      })), id, source);
    }),
  });
}
