const reservedIdentifiers = new Set([
  'main', 'nsfw', 'dialogueExamples', 'jailbreak', 'chatHistory', 'worldInfoAfter', 'worldInfoBefore',
  'enhanceDefinitions', 'charDescription', 'charPersonality', 'scenario', 'personaDescription',
]);
const runtimeMacros = new Set(['project', 'session', 'request', 'date', 'time']);

function invalid(message) {
  return Object.assign(new TypeError(message), { code: 'PROMPT_PRESET_INVALID' });
}

function sizeLimit(message) {
  return Object.assign(new RangeError(message), { code: 'PROMPT_PRESET_SIZE_LIMIT' });
}

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function hasValidUnicode(value) {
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

function unsupportedMacros(content) {
  const unsupported = [];
  for (const match of content.matchAll(/\{\{([^{}]{1,128})\}\}/gu)) {
    const name = match[1].trim();
    if (!/^[A-Za-z][A-Za-z0-9_]*$/u.test(name) || !runtimeMacros.has(name.toLowerCase())) unsupported.push(name);
  }
  for (const match of content.matchAll(/<(USER|BOT|CHAR|GROUP|CHARIFNOTGROUP)>/giu)) unsupported.push(match[0]);
  const recognized = content.replace(/\{\{\s*(?:project|session|request|date|time)\s*\}\}/giu, '');
  if (recognized.includes('{{') && unsupported.length === 0) unsupported.push('malformed');
  return unsupported;
}

function createComponentId(identifier, assigned, hashText) {
  let safe = identifier.replace(/[^A-Za-z0-9_.-]/gu, '-').replace(/^[._-]+|[._-]+$/gu, '');
  if (!safe) safe = 'prompt';
  if (safe.length > 46) {
    const digest = hashText(identifier);
    if (typeof digest !== 'string' || !/^[a-f0-9]{64}$/u.test(digest)) throw invalid('SillyTavern SHA-256 port returned an invalid digest.');
    safe = `${safe.slice(0, 46)}-${digest.slice(0, 12)}`;
  }
  let id = `st-${safe}`;
  let suffix = 2;
  while (assigned.has(id)) {
    const tail = `-${String(suffix).padStart(2, '0')}`;
    id = `st-${safe.slice(0, Math.min(safe.length, 61 - tail.length))}${tail}`;
    suffix += 1;
  }
  assigned.add(id);
  return id;
}

export function convertSillyTavernPromptPreset({ content, availableRoleIds, maximumBytes = 4_194_304, hashText } = {}) {
  if (typeof content !== 'string' || !Number.isSafeInteger(maximumBytes) || maximumBytes < 1) {
    throw invalid('SillyTavern prompt preset input is invalid.');
  }
  if (typeof hashText !== 'function') throw invalid('SillyTavern prompt preset requires a SHA-256 port.');
  const encoder = new TextEncoder();
  if (encoder.encode(content).byteLength > maximumBytes) throw sizeLimit('SillyTavern prompt preset exceeds the byte limit.');
  const availableRoleSet = new Set();
  const systemManagedRoles = new Set(['core', 'router', 'context_compressor', 'session_namer']);
  if (!Array.isArray(availableRoleIds) || availableRoleIds.length === 0
      || availableRoleIds.some((id) => {
        if (typeof id !== 'string' || !/^[A-Za-z][A-Za-z0-9._-]{0,63}$/u.test(id)
            || systemManagedRoles.has(id.toLowerCase()) || availableRoleSet.has(id.toLowerCase())) return true;
        availableRoleSet.add(id.toLowerCase());
        return false;
      })) {
    throw invalid('At least one available workflow role is required to import a prompt preset.');
  }
  let preset;
  try { preset = JSON.parse(content.replace(/^\uFEFF/u, '')); }
  catch (error) { throw Object.assign(invalid('SillyTavern prompt preset JSON is malformed.'), { cause: error }); }
  if (!isObject(preset) || !Array.isArray(preset.prompts) || !Array.isArray(preset.prompt_order)) {
    throw invalid('SillyTavern prompt preset must contain prompts and prompt_order arrays.');
  }
  if (preset.prompts.length > 512 || preset.prompt_order.length > 512) {
    throw sizeLimit('SillyTavern prompt preset exceeds the 512-entry limit.');
  }

  const definitions = new Map();
  for (const prompt of preset.prompts) {
    if (!isObject(prompt)) throw invalid('SillyTavern prompt definitions must be objects.');
    if (typeof prompt.identifier !== 'string' || !prompt.identifier.trim() || prompt.identifier.length > 128) {
      throw invalid('SillyTavern prompts require a non-empty identifier of at most 128 characters.');
    }
    if (definitions.has(prompt.identifier)) throw invalid(`Duplicate SillyTavern prompt identifier '${prompt.identifier}'.`);
    definitions.set(prompt.identifier, prompt);
  }

  const defaultOrders = preset.prompt_order.filter((order) => isObject(order)
    && Object.hasOwn(order, 'character_id') && String(order.character_id) === '100000');
  if (defaultOrders.length > 1) throw invalid('SillyTavern prompt preset contains multiple default prompt orders.');
  const selectedOrder = defaultOrders.length === 1 ? defaultOrders[0]
    : preset.prompt_order.length === 1 ? preset.prompt_order[0] : null;
  if (!selectedOrder) throw invalid('SillyTavern prompt preset has ambiguous character-specific prompt orders and no default order.');
  if (!isObject(selectedOrder) || !Array.isArray(selectedOrder.order) || selectedOrder.order.length > 512) {
    throw invalid('Selected SillyTavern prompt order must be an array with at most 512 entries.');
  }

  const seenOrder = new Set();
  const componentIds = new Set();
  const ignoredEntries = [];
  const components = [];
  let totalContentBytes = 0;
  for (const [index, orderEntry] of selectedOrder.order.entries()) {
    if (!isObject(orderEntry) || typeof orderEntry.identifier !== 'string' || !orderEntry.identifier.trim()
        || typeof orderEntry.enabled !== 'boolean') {
      throw invalid('SillyTavern prompt order entries require an identifier and boolean enabled value.');
    }
    const { identifier } = orderEntry;
    if (seenOrder.has(identifier)) throw invalid(`Duplicate SillyTavern prompt order identifier '${identifier}'.`);
    seenOrder.add(identifier);
    const prompt = definitions.get(identifier);
    if (!prompt) throw invalid(`SillyTavern prompt order refers to missing prompt '${identifier}'.`);
    if (reservedIdentifiers.has(identifier)) { ignoredEntries.push(`${identifier} (reserved SillyTavern prompt)`); continue; }
    if (prompt.marker === true) { ignoredEntries.push(`${identifier} (prompt marker)`); continue; }
    const role = Object.hasOwn(prompt, 'role') ? (prompt.role == null ? '' : String(prompt.role))
      : prompt.system_prompt === true ? 'system' : '';
    if (role !== 'system') { ignoredEntries.push(`${identifier} (non-system role)`); continue; }
    const name = prompt.name == null ? '' : String(prompt.name);
    const componentContent = prompt.content == null ? '' : String(prompt.content);
    if (!name.trim() || name.length > 64 || /[\u0000-\u001f\u007f]/u.test(name) || !hasValidUnicode(name)) {
      ignoredEntries.push(`${identifier} (name is empty or exceeds 64 characters)`); continue;
    }
    if (!componentContent.trim()) { ignoredEntries.push(`${identifier} (empty prompt content)`); continue; }
    if (!hasValidUnicode(componentContent)) { ignoredEntries.push(`${identifier} (prompt content contains invalid Unicode text)`); continue; }
    const contentBytes = encoder.encode(componentContent).byteLength;
    if (contentBytes > 16_384) { ignoredEntries.push(`${identifier} (prompt content exceeds 16 KiB)`); continue; }
    if (unsupportedMacros(componentContent).length > 0) { ignoredEntries.push(`${identifier} (unsupported SillyTavern macro)`); continue; }
    if (components.length >= 64) throw sizeLimit('SillyTavern prompt preset contains more than 64 compatible custom system prompts.');
    totalContentBytes += contentBytes;
    if (totalContentBytes > 65_536) throw sizeLimit('Combined prompt components exceed the 64 KiB content limit.');
    components.push({
      id: createComponentId(identifier, componentIds, hashText), name: name.trim(), content: componentContent,
      order: index * 10, enabled: orderEntry.enabled, roles: [...availableRoleIds],
    });
  }
  return { components, ignored_entries: ignoredEntries };
}
