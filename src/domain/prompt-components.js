import { utf8ByteLength } from './utf8-byte-length.js';

const systemManagedRoles = new Set(['core', 'router', 'context_compressor', 'session_namer']);
const roleIdPattern = /^[A-Za-z][A-Za-z0-9._-]{0,63}$/u;
const componentIdPattern = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/u;

function invalid(message) {
  return Object.assign(new TypeError(message), { code: 'PROMPT_COMPONENTS_INVALID' });
}

function validUnicode(value) {
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index);
    if (code >= 0xd800 && code <= 0xdbff) {
      const next = value.charCodeAt(index + 1);
      if (!(next >= 0xdc00 && next <= 0xdfff)) return false;
      index += 1;
    } else if (code >= 0xdc00 && code <= 0xdfff) return false;
  }
  return true;
}

export function validatePromptComponents(components, availableRoleIds) {
  if (!Array.isArray(components) || components.length > 64) throw invalid('Prompt component array is invalid or exceeds 64 entries.');
  if (!Array.isArray(availableRoleIds) || availableRoleIds.length === 0) {
    throw invalid('Prompt components require available workflow role IDs.');
  }
  const available = new Map();
  for (const roleId of availableRoleIds) {
    if (typeof roleId !== 'string' || !roleIdPattern.test(roleId) || systemManagedRoles.has(roleId.toLowerCase())
        || available.has(roleId.toLowerCase())) throw invalid('Available workflow role IDs are invalid.');
    available.set(roleId.toLowerCase(), roleId);
  }
  const seenIds = new Set();
  let totalBytes = 0;
  const validated = components.map((component) => {
    if (component === null || typeof component !== 'object' || Array.isArray(component)) {
      throw invalid('Prompt components must be objects.');
    }
    const { id, name, content, order, enabled, roles } = component;
    if (typeof id !== 'string' || !componentIdPattern.test(id) || seenIds.has(id.toLowerCase())) {
      throw invalid('Prompt component IDs must be unique safe identifiers.');
    }
    seenIds.add(id.toLowerCase());
    if (typeof name !== 'string' || !name.trim() || name.length > 64 || /[\u0000-\u001f\u007f]/u.test(name)
        || !validUnicode(name)) throw invalid('Prompt component names must contain 1 to 64 visible characters.');
    if (typeof content !== 'string' || !content.trim() || !validUnicode(content)) {
      throw invalid('Prompt component content must be non-empty valid Unicode text.');
    }
    const contentBytes = utf8ByteLength(content);
    if (contentBytes > 16_384) throw invalid('Prompt component content exceeds 16 KiB.');
    totalBytes += contentBytes;
    if (totalBytes > 65_536) throw invalid('Combined prompt components exceed 64 KiB.');
    if (!Number.isSafeInteger(order) || order < 0 || order > 1_000_000) throw invalid('Prompt component order is invalid.');
    if (typeof enabled !== 'boolean') throw invalid('Prompt component enabled must be boolean.');
    if (!Array.isArray(roles)) throw invalid('Prompt component roles must be an array.');
    const targets = new Set();
    for (const target of roles) {
      if (typeof target !== 'string' || !roleIdPattern.test(target) || systemManagedRoles.has(target.toLowerCase())) {
        throw invalid('Prompt components cannot target system-managed or invalid roles.');
      }
      const folded = target.toLowerCase();
      if (!available.has(folded)) throw invalid(`Prompt component targets a role unavailable in this workflow: ${target}`);
      if (targets.has(folded)) throw invalid(`Prompt component contains a duplicate role target: ${target}`);
      targets.add(folded);
    }
    return structuredClone(component);
  });
  return validated;
}

export function buildRolePromptComponentText({ components, roleId, availableRoleIds } = {}) {
  if (typeof roleId !== 'string' || !roleIdPattern.test(roleId)) throw invalid('Prompt component role ID is invalid.');
  if (!Array.isArray(components) || !Array.isArray(availableRoleIds)) throw invalid('Prompt component execution input is invalid.');
  if (systemManagedRoles.has(roleId.toLowerCase())) return '';
  const roleCatalog = [...new Set([
    ...availableRoleIds.filter((id) => typeof id === 'string' && !systemManagedRoles.has(id.toLowerCase())),
    ...components.flatMap((component) => Array.isArray(component?.roles) ? component.roles : []),
  ])];
  const validated = validatePromptComponents(components, roleCatalog);
  const selected = validated.filter((component) => component.enabled
      && (component.roles.length === 0 || component.roles.some((target) => target.toLowerCase() === roleId.toLowerCase())))
    .sort((left, right) => left.order - right.order || (left.id < right.id ? -1 : left.id > right.id ? 1 : 0));
  return selected.map((component) => `## ${component.name}\n${component.content}`).join('\n\n');
}
