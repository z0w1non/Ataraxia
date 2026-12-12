import { utf8ByteLength } from './utf8-byte-length.js';

const idPattern = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/u;
const unsupportedControls = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u;
const invalid = (message) => Object.assign(new TypeError(message), { code: 'AGENT_PROFILE_INVALID' });
const sizeLimit = (message) => Object.assign(new RangeError(message), { code: 'AGENT_PROFILE_SIZE_LIMIT' });

export function validateAgentProfile(source) {
  if (!source || typeof source !== 'object' || Array.isArray(source)) throw invalid('Agent profile must be an object.');
  for (const key of ['id', 'name', 'description', 'instructions']) {
    if (!Object.hasOwn(source, key)) throw invalid(`Agent profile is missing '${key}'.`);
  }
  const { id, name, description, instructions } = source;
  if (typeof id !== 'string' || !idPattern.test(id)) throw invalid('Agent profile ID must be a safe ASCII identifier.');
  if (typeof name !== 'string' || !name.trim() || name.length > 64 || /[\u0000-\u001f\u007f]/u.test(name)) {
    throw invalid('Agent profile name must contain 1 to 64 visible characters.');
  }
  if (typeof description !== 'string' || description.length > 4096 || unsupportedControls.test(description)) {
    throw invalid('Agent profile description exceeds its limit or contains unsupported controls.');
  }
  if (typeof instructions !== 'string' || !instructions.trim()
      || (typeof instructions.isWellFormed === 'function' && !instructions.isWellFormed())
      || unsupportedControls.test(instructions)) throw invalid('Agent profile instructions must contain visible Unicode text.');
  if (utf8ByteLength(instructions) > 16_384) throw sizeLimit('Agent profile instructions exceed 16 KiB.');
  return { id, name: name.trim(), description, instructions: instructions.trim() };
}

export function validateAgentProfileCatalog(source) {
  if (!source || typeof source !== 'object' || Array.isArray(source) || source.schema_version !== 1
      || !Array.isArray(source.profiles)) throw invalid('Agent profile catalog structure is invalid.');
  if (source.profiles.length > 64) throw sizeLimit('Agent profile catalog cannot contain more than 64 profiles.');
  const profiles = source.profiles.map(validateAgentProfile);
  const ids = new Set();
  for (const profile of profiles) {
    const id = profile.id.toLowerCase();
    if (ids.has(id)) throw invalid(`Agent profile ID is duplicated: ${profile.id}`);
    ids.add(id);
  }
  const defaultProfileId = typeof source.default_profile_id === 'string' ? source.default_profile_id : '';
  if (defaultProfileId && !profiles.some((profile) => profile.id === defaultProfileId)) {
    throw invalid('Agent profile default references an unknown profile ID.');
  }
  return { schema_version: 1, default_profile_id: defaultProfileId, profiles };
}

export function createAgentProfileCatalog(profiles = []) {
  return validateAgentProfileCatalog({ schema_version: 1, default_profile_id: '', profiles });
}

export function parseAgentProfileCatalog(jsonText) {
  if (typeof jsonText !== 'string' || !jsonText.trim() || utf8ByteLength(jsonText) > 1_048_576) {
    throw sizeLimit('Agent profile catalog JSON is empty or exceeds 1 MiB.');
  }
  let parsed;
  try { parsed = JSON.parse(jsonText.replace(/^\uFEFF/u, '')); }
  catch (cause) { throw Object.assign(invalid('Agent profile catalog JSON is malformed.'), { cause }); }
  return validateAgentProfileCatalog(parsed);
}

export function setAgentProfile(catalog, source) {
  const valid = validateAgentProfileCatalog(catalog);
  const profile = validateAgentProfile(source);
  const index = valid.profiles.findIndex((entry) => entry.id === profile.id);
  if (index < 0 && valid.profiles.length >= 64) throw sizeLimit('Agent profile catalog cannot contain more than 64 profiles.');
  const profiles = [...valid.profiles];
  if (index < 0) profiles.push(profile); else profiles[index] = profile;
  return validateAgentProfileCatalog({ ...valid, profiles });
}

export function removeAgentProfile(catalog, id) {
  const valid = validateAgentProfileCatalog(catalog);
  if (typeof id !== 'string' || !idPattern.test(id)) throw invalid('Agent profile ID is invalid.');
  const profiles = valid.profiles.filter((profile) => profile.id !== id);
  return validateAgentProfileCatalog({ ...valid, profiles,
    default_profile_id: valid.default_profile_id === id ? '' : valid.default_profile_id });
}

export function setDefaultAgentProfile(catalog, id) {
  const valid = validateAgentProfileCatalog(catalog);
  if (typeof id !== 'string' || (id !== '' && !valid.profiles.some((profile) => profile.id === id))) {
    throw invalid('Agent profile default references an unknown profile ID.');
  }
  return { ...valid, default_profile_id: id };
}

export function formatAgentProfilePrompt(source) {
  const profile = validateAgentProfile(source);
  const sections = [`[作業プロフィール: ${profile.name}]`];
  if (profile.description.trim()) sections.push(`説明: ${profile.description.trim()}`);
  sections.push(profile.instructions.trim());
  return sections.join('\n');
}

export function resolveEffectiveAgentProfile({ catalog: sourceCatalog, session = {}, project = {} } = {}) {
  const catalog = validateAgentProfileCatalog(sourceCatalog ?? createAgentProfileCatalog());
  if (Object.hasOwn(session, 'active_agent_profile_id')) {
    const id = session.active_agent_profile_id;
    if (typeof id !== 'string') throw invalid('Session agent profile ID must be a string.');
    if (!id) return null;
    if (session.agent_profile_snapshot) {
      const snapshot = validateAgentProfile(session.agent_profile_snapshot);
      if (snapshot.id !== id) throw invalid('Session agent profile snapshot does not match its ID.');
      return snapshot;
    }
    return catalog.profiles.find((profile) => profile.id === id) ?? null;
  }
  if (typeof project.default_agent_profile_id === 'string' && project.default_agent_profile_id) {
    if (project.default_agent_profile_snapshot) {
      const snapshot = validateAgentProfile(project.default_agent_profile_snapshot);
      if (snapshot.id !== project.default_agent_profile_id) throw invalid('Project agent profile snapshot does not match its ID.');
      return snapshot;
    }
    return catalog.profiles.find((profile) => profile.id === project.default_agent_profile_id) ?? null;
  }
  return catalog.profiles.find((profile) => profile.id === catalog.default_profile_id) ?? null;
}
