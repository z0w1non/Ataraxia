import { createHash } from 'node:crypto';
import { validateAgentProfileCatalog } from '../domain/agent-profile.js';
import {
  convertOpenWebUiSkillsJson, convertSillyTavernCharacterCardJson, convertSillyTavernCharacterCardPngBytes,
  mergeReviewedAgentProfileImports,
} from '../domain/agent-profile-import.js';

const fingerprint = (catalog) => createHash('sha256').update(JSON.stringify(catalog), 'utf8').digest('hex');

export function createAgentProfileImportApplication({ loadCatalog, saveCatalog } = {}) {
  if (typeof loadCatalog !== 'function' || typeof saveCatalog !== 'function') throw new TypeError('Agent profile import ports are incomplete.');
  async function currentCatalog() { return validateAgentProfileCatalog(await loadCatalog()); }
  async function prepare(converted) {
    const catalog = await currentCatalog();
    return { ...converted, fingerprint: fingerprint(catalog), catalog };
  }
  return Object.freeze({
    async prepareSillyTavern({ jsonText, pngBytes } = {}) {
      if (jsonText !== undefined && pngBytes !== undefined) throw Object.assign(new TypeError('Provide only one SillyTavern card representation.'), { code: 'AGENT_PROFILE_IMPORT_INVALID' });
      const converted = pngBytes !== undefined ? convertSillyTavernCharacterCardPngBytes(pngBytes)
        : convertSillyTavernCharacterCardJson(jsonText);
      return prepare({ ...converted, profiles: [converted.profile] });
    },
    prepareOpenWebUiSkills({ jsonText } = {}) {
      return prepare(convertOpenWebUiSkillsJson(jsonText));
    },
    async saveReviewed({ fingerprint: expected, candidateProfiles, reviewedProfiles } = {}) {
      const catalog = await currentCatalog();
      if (typeof expected !== 'string' || !/^[a-f0-9]{64}$/u.test(expected) || fingerprint(catalog) !== expected) {
        throw Object.assign(new Error('Agent profile catalog changed during import review.'), { code: 'AGENT_PROFILE_IMPORT_STALE' });
      }
      const updated = mergeReviewedAgentProfileImports(catalog, candidateProfiles, reviewedProfiles);
      if (updated.profiles.length === catalog.profiles.length) return { status: 'empty', imported_count: 0, catalog };
      const saved = await saveCatalog(updated);
      const validated = validateAgentProfileCatalog(saved ?? updated);
      return { status: 'saved', imported_count: validated.profiles.length - catalog.profiles.length, catalog: validated };
    },
  });
}
