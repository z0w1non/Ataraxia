import { validateAgentProfileCatalog } from '../domain/agent-profile.js';
import {
  convertOpenWebUiSkillsJson, convertSillyTavernCharacterCardJson, convertSillyTavernCharacterCardPngBytes,
  mergeReviewedAgentProfileImports,
} from '../domain/agent-profile-import.js';

function fingerprint(catalog, hashText) {
  const digest = hashText(JSON.stringify(catalog));
  if (typeof digest !== 'string' || !/^[a-f0-9]{64}$/u.test(digest)) throw new TypeError('Agent profile SHA-256 port returned an invalid digest.');
  return digest;
}

export function createAgentProfileImportApplication({ loadCatalog, saveCatalog, hashText } = {}) {
  if (typeof loadCatalog !== 'function' || typeof saveCatalog !== 'function') throw new TypeError('Agent profile import ports are incomplete.');
  if (typeof hashText !== 'function') throw new TypeError('Agent profile import requires a SHA-256 port.');
  async function currentCatalog() { return validateAgentProfileCatalog(await loadCatalog()); }
  async function prepare(converted) {
    const catalog = await currentCatalog();
    return { ...converted, fingerprint: fingerprint(catalog, hashText), catalog };
  }
  return Object.freeze({
    async prepareSillyTavern({ jsonText, pngBytes } = {}) {
      if (jsonText !== undefined && pngBytes !== undefined) throw Object.assign(new TypeError('Provide only one SillyTavern card representation.'), { code: 'AGENT_PROFILE_IMPORT_INVALID' });
      const converted = pngBytes !== undefined ? convertSillyTavernCharacterCardPngBytes(pngBytes, hashText)
        : convertSillyTavernCharacterCardJson(jsonText, hashText);
      return prepare({ ...converted, profiles: [converted.profile] });
    },
    prepareOpenWebUiSkills({ jsonText } = {}) {
      return prepare(convertOpenWebUiSkillsJson(jsonText, hashText));
    },
    async saveReviewed({ fingerprint: expected, candidateProfiles, reviewedProfiles } = {}) {
      const catalog = await currentCatalog();
      if (typeof expected !== 'string' || !/^[a-f0-9]{64}$/u.test(expected) || fingerprint(catalog, hashText) !== expected) {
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
