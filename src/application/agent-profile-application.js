import {
  createAgentProfileCatalog, formatAgentProfilePrompt, parseAgentProfileCatalog, resolveEffectiveAgentProfile,
  setDefaultAgentProfile, validateAgentProfileCatalog,
} from '../domain/agent-profile.js';

export function createAgentProfileApplication({ loadCatalog, saveCatalog, getSessionSelection, setSessionSelection,
  getProjectSettings, setProjectSelection, hashText } = {}) {
  for (const [name, method] of Object.entries({ loadCatalog, saveCatalog, getSessionSelection, setSessionSelection, getProjectSettings, setProjectSelection })) {
    if (typeof method !== 'function') throw new TypeError(`Agent profile application requires ${name}.`);
  }
  if (typeof hashText !== 'function') throw new TypeError('Agent profile application requires a hash port.');
  async function readCatalog() { return validateAgentProfileCatalog(await loadCatalog() ?? createAgentProfileCatalog()); }
  const fingerprint = (catalog) => {
    const value = hashText(JSON.stringify(catalog));
    if (typeof value !== 'string' || !/^[a-f0-9]{64}$/u.test(value)) throw new TypeError('Agent profile hash port returned an invalid SHA-256 digest.');
    return value;
  };
  async function resolve(projectName, sessionId) {
    const [catalog, session, project] = await Promise.all([
      readCatalog(), getSessionSelection(projectName, sessionId), getProjectSettings(projectName),
    ]);
    const profile = resolveEffectiveAgentProfile({ catalog, session, project });
    return profile ? { profile, prompt: formatAgentProfilePrompt(profile) } : null;
  }
  async function requireProfile(id) {
    const catalog = await readCatalog();
    const profile = catalog.profiles.find((candidate) => candidate.id === id);
    if (!profile) throw Object.assign(new Error('Selected agent profile does not exist.'), { code: 'AGENT_PROFILE_NOT_FOUND' });
    return { catalog, profile };
  }
  return Object.freeze({
    list: readCatalog,
    getSessionSelection: (...args) => getSessionSelection(...args),
    async prepareManagement() {
      const catalog = await readCatalog();
      return { catalog, fingerprint: fingerprint(catalog) };
    },
    async saveReviewed({ fingerprint: expected, json } = {}) {
      const current = await readCatalog();
      if (typeof expected !== 'string' || !/^[a-f0-9]{64}$/u.test(expected) || fingerprint(current) !== expected) {
        throw Object.assign(new Error('Agent profile catalog changed during review.'), { code: 'AGENT_PROFILE_STALE' });
      }
      const candidate = parseAgentProfileCatalog(json);
      const saved = await saveCatalog(candidate);
      return validateAgentProfileCatalog(saved ?? candidate);
    },
    async setDefault(id) {
      const catalog = await readCatalog();
      const updated = setDefaultAgentProfile(catalog, id);
      await saveCatalog(updated);
      return updated;
    },
    async setSession(projectName, sessionId, id) {
      if (id === '@inherit') return setSessionSelection(projectName, sessionId, undefined);
      if (id === null || id === '') return setSessionSelection(projectName, sessionId, null);
      const { profile } = await requireProfile(id);
      return setSessionSelection(projectName, sessionId, profile);
    },
    async setProject(projectName, id) {
      if (id === null || id === '') return setProjectSelection(projectName, null);
      const { profile } = await requireProfile(id);
      return setProjectSelection(projectName, profile);
    },
    resolve,
    async promptForSession(projectName, sessionId) {
      return (await resolve(projectName, sessionId))?.prompt ?? '';
    },
  });
}
