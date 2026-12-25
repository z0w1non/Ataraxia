import { utf8ByteLength } from './utf8-byte-length.js';

const promptVersionLimit = 50;
const componentLimit = 64;
const componentIdPattern = /^[A-Za-z][A-Za-z0-9._-]{0,63}$/u;

function invalid(message) {
  return Object.assign(new TypeError(message), { code: 'PROMPT_VERSIONS_INVALID' });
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

function validateComponentSnapshots(components) {
  if (!Array.isArray(components) || components.length > componentLimit) throw invalid('Prompt version components are invalid.');
  const ids = new Set();
  let combinedBytes = 0;
  return components.map((component) => {
    if (!component || typeof component !== 'object' || Array.isArray(component)) throw invalid('Prompt version component must be an object.');
    const { id, name, content, order, enabled, roles } = component;
    if (typeof id !== 'string' || !componentIdPattern.test(id) || ids.has(id.toLowerCase())) throw invalid('Prompt version component ID is invalid or duplicated.');
    ids.add(id.toLowerCase());
    if (typeof name !== 'string' || !name.trim() || name.length > 64 || /[\u0000-\u001f\u007f]/u.test(name) || !validUnicode(name)
        || typeof content !== 'string' || !content.trim() || !validUnicode(content)
        || utf8ByteLength(content) > 16_384) throw invalid('Prompt version component text is invalid.');
    combinedBytes += utf8ByteLength(content);
    if (combinedBytes > 65_536) throw invalid('Prompt version component snapshots exceed 64 KiB.');
    if (!Number.isSafeInteger(order) || order < 0 || order > 1_000_000 || typeof enabled !== 'boolean' || !Array.isArray(roles)) {
      throw invalid('Prompt version component fields are invalid.');
    }
    if (roles.some((role) => typeof role !== 'string' || !/^[A-Za-z][A-Za-z0-9._-]{0,63}$/u.test(role))) {
      throw invalid('Prompt version component role targets are invalid.');
    }
    return structuredClone(component);
  });
}

export function validateCommonPrompt(text) {
  if (typeof text !== 'string' || !validUnicode(text) || utf8ByteLength(text) > 65_536) {
    throw invalid('Common prompt must be valid Unicode text within 64 KiB.');
  }
  return text;
}

export function validatePromptVersions(versions, scope) {
  if (!['project', 'session'].includes(scope) || !Array.isArray(versions) || versions.length > promptVersionLimit) {
    throw invalid('Prompt version collection or scope is invalid.');
  }
  const names = new Set();
  return versions.map((version) => {
    if (!version || typeof version !== 'object' || Array.isArray(version)) throw invalid('Prompt version must be an object.');
    const { name, created_at, common_prompt, prompt_components } = version;
    if (typeof name !== 'string' || !name.trim() || name.length > 80 || /[\\/:*?"<>|]/u.test(name)) throw invalid('Prompt version name is invalid.');
    if (/[\u0000-\u001f\u007f]/u.test(name)) throw invalid('Prompt version name contains control characters.');
    const foldedName = name.toLowerCase();
    if (names.has(foldedName)) throw invalid('Prompt version names must be unique.');
    names.add(foldedName);
    if (version.scope !== scope || typeof created_at !== 'string' || !Number.isFinite(Date.parse(created_at))
        || !/(?:Z|\+00:00)$/u.test(created_at)) {
      throw invalid('Prompt version owner or timestamp is invalid.');
    }
    if (typeof common_prompt !== 'string' || !validUnicode(common_prompt) || utf8ByteLength(common_prompt) > 65_536) {
      throw invalid('Prompt version common prompt is invalid.');
    }
    const validatedComponents = validateComponentSnapshots(prompt_components);
    return { ...structuredClone(version), name: name.trim(), prompt_components: validatedComponents };
  });
}

export function savePromptVersion({ scope, metadata, versions, name, now } = {}) {
  if (!metadata || typeof metadata !== 'object' || Array.isArray(metadata)) throw invalid('Prompt version target metadata is invalid.');
  if (typeof name !== 'string' || !name.trim() || name.length > 80 || /[\\/:*?"<>|]/u.test(name)) throw invalid('Prompt version name is invalid.');
  const currentVersions = validatePromptVersions(versions ?? [], scope);
  const normalizedName = name.trim();
  if (currentVersions.some((item) => item.name.toLowerCase() === normalizedName.toLowerCase())) {
    throw invalid('Prompt version name already exists.');
  }
  if (currentVersions.length >= promptVersionLimit) throw invalid('Prompt version limit has been reached.');
  const common_prompt = Object.hasOwn(metadata, 'common_prompt') ? metadata.common_prompt : '';
  const prompt_components = Object.hasOwn(metadata, 'prompt_components') ? metadata.prompt_components : [];
  if (typeof common_prompt !== 'string') throw invalid('Current common prompt is invalid.');
  if (typeof now !== 'function') throw invalid('Prompt version clock is required.');
  const timestamp = now();
  const [version] = validatePromptVersions([{ name: normalizedName, scope, created_at: timestamp,
    common_prompt, prompt_components }], scope);
  return { version, versions: [...currentVersions, version] };
}

export function restorePromptVersion({ metadata, versions, scope, name } = {}) {
  if (!metadata || typeof metadata !== 'object' || Array.isArray(metadata) || typeof name !== 'string') throw invalid('Prompt version restore request is invalid.');
  const validated = validatePromptVersions(versions, scope);
  const version = validated.find((item) => item.name.toLowerCase() === name.toLowerCase());
  if (!version) throw invalid('Named prompt version was not found.');
  return { ...structuredClone(metadata), common_prompt: version.common_prompt,
    prompt_components: structuredClone(version.prompt_components) };
}

// 取込は履歴だけに追加し、現在のプロンプトを変更しない。
export function importPromptVersion({ versions, scope, version, name } = {}) {
  const current = validatePromptVersions(versions === undefined ? [] : versions, scope);
  if (current.length >= promptVersionLimit || !version || typeof name !== 'string') throw invalid('Prompt version import is invalid.');
  const { created_at, common_prompt, prompt_components, scope: sourceScope } = version;
  const [imported] = validatePromptVersions([{ name, scope: sourceScope, created_at, common_prompt, prompt_components }], scope);
  const updated = validatePromptVersions([...current, imported], scope);
  return { version: imported, versions: updated };
}
