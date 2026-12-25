export const LIBRARY_SNAPSHOT_CATEGORIES = Object.freeze({ common: 'common-prompt', 'edit-prompt': 'prompt-components',
  versions: 'prompt-versions', quick: 'quick-requests', refinement: 'response-refinements', knowledge: 'knowledge-notes',
  memory: 'personal-memories', profile: 'agent-profiles', roleplay: 'roleplay-profiles', preset: 'model-presets' });
export const PROJECT_LIBRARY_CATEGORIES = Object.freeze(['common', 'edit-prompt', 'versions', 'quick', 'refinement', 'knowledge']);
export const REVIEWABLE_LIBRARY_CATEGORIES = Object.freeze(['common', 'edit-prompt', 'versions', 'quick', 'refinement', 'knowledge', 'memory', 'profile', 'preset', 'roleplay']);
export const MAX_LIBRARY_SNAPSHOT_BYTES = 2097152;

// 内容の個別検証は既存の各管理画面の保存処理が行う。
export function parseLibrarySnapshot(text) {
  if (typeof text !== 'string' || text.length > MAX_LIBRARY_SNAPSHOT_BYTES
      || new TextEncoder().encode(text).byteLength > MAX_LIBRARY_SNAPSHOT_BYTES) throw new TypeError('Invalid library snapshot size.');
  let value;
  try { value = JSON.parse(text); } catch { throw new TypeError('Invalid library snapshot JSON.'); }
  if (!value || value.format !== 'ataraxia-library' || value.version !== 1 || typeof value.category !== 'string'
      || !Object.hasOwn(LIBRARY_SNAPSHOT_CATEGORIES, value.category) || !Array.isArray(value.entries)
      || value.entries.length > 4096 || !value.scope || typeof value.scope !== 'object') throw new TypeError('Invalid library snapshot.');
  const kind = PROJECT_LIBRARY_CATEGORIES.includes(value.category) ? 'project' : value.category === 'memory' ? 'personal' : 'global';
  if (value.scope.kind !== kind || (kind === 'project' && (typeof value.scope.name !== 'string'
      || !value.scope.name.trim() || value.scope.name.length > 256))) throw new TypeError('Invalid library snapshot scope.');
  if (value.category === 'common' && (value.entries.length !== 1 || typeof value.entries[0] !== 'string')) {
    throw new TypeError('Invalid common prompt snapshot.');
  }
  return { format: value.format, version: 1, category: value.category,
    scope: kind === 'project' ? { kind, name: value.scope.name } : { kind }, entries: value.entries };
}
