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

export function expandRoleplayTags(value, { persona, character } = {}) {
  if (typeof value !== 'string') throw new TypeError('Roleplay text must be a string.');
  return value.replace(/\{\{(user|char)\}\}/gu, (tag, key) =>
    (key === 'user' ? persona?.name : character?.name) ?? tag);
}
