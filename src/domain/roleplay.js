const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/u;
const kinds = new Set(['persona', 'character']);

export function validateRoleplayProfile(value) {
  if (!value || !uuid.test(value.id) || !kinds.has(value.kind)
      || typeof value.name !== 'string' || !value.name.trim() || value.name.length > 200
      || typeof value.description !== 'string' || value.description.length > 32768
      || typeof value.has_icon !== 'boolean') throw new TypeError('Invalid roleplay profile.');
  return { id: value.id, kind: value.kind, name: value.name, description: value.description, has_icon: value.has_icon };
}

export function resolveRoleplaySelection(selection = {}, profiles = []) {
  const result = {};
  for (const kind of kinds) {
    const id = selection[kind];
    if (id == null || id === '') { result[kind] = null; continue; }
    const profile = profiles.find((item) => item.id === id && item.kind === kind);
    if (!profile) throw new TypeError('Unknown roleplay profile.');
    result[kind] = validateRoleplayProfile(profile);
  }
  return result;
}

// 同じ識別子が別種の保存先にあっても、選択した種類の項目だけを開く。
export function findRoleplayProfile(profiles, kind, id) {
  if (!Array.isArray(profiles) || !kinds.has(kind) || !uuid.test(id ?? '')) return undefined;
  const matches = profiles.filter(profile => profile.kind === kind && profile.id === id);
  return matches.length === 1 ? matches[0] : undefined;
}

// 書き出したプロフィールは新規作成の候補に変換し、元の識別子と画像は引き継がない。
export function prepareRoleplayLibraryImport(entries) {
  if (!Array.isArray(entries) || !entries.length || entries.length > 4096) throw new TypeError('Invalid roleplay import.');
  const seen = new Set();
  return entries.map(entry => {
    const profile = validateRoleplayProfile(entry);
    const key = profile.kind + ':' + profile.id;
    if (seen.has(key)) throw new TypeError('Duplicate roleplay import identity.');
    seen.add(key);
    return { kind: profile.kind, name: profile.name, description: profile.description, has_icon: false };
  });
}

export function expandRoleplayTags(value, { persona, character } = {}) {
  if (typeof value !== 'string') throw new TypeError('Roleplay text must be a string.');
  return value.replace(/\{\{(user|char)\}\}/gu, (tag, key) =>
    (key === 'user' ? persona?.name : character?.name) ?? tag);
}
