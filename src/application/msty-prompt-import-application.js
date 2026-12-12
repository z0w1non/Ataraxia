import { convertMstyPromptLibraryFiles } from '../domain/msty-prompt-library.js';
import { validatePromptComponents } from '../domain/prompt-components.js';
import { validateQuickRequestTemplates } from '../domain/quick-request.js';
import { validateResponseRefinementTemplates } from '../domain/response-refinement-templates.js';

const emptyCatalog = () => ({ prompt_components: [], quick_requests: [], response_refinements: [] });
function fingerprint(value, hashText) {
  const digest = hashText(JSON.stringify(value));
  if (typeof digest !== 'string' || !/^[a-f0-9]{64}$/u.test(digest)) {
    throw new TypeError('Msty catalog SHA-256 port returned an invalid digest.');
  }
  return digest;
}
function invalid(message, code = 'MSTY_PROMPT_INVALID') { return Object.assign(new TypeError(message), { code }); }

function validateCatalog(value, roles) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw invalid('Msty catalog is invalid.');
  return {
    prompt_components: validatePromptComponents(value.prompt_components ?? [], roles),
    quick_requests: validateQuickRequestTemplates(value.quick_requests ?? []),
    response_refinements: validateResponseRefinementTemplates(value.response_refinements ?? []),
  };
}

export function createMstyPromptImportApplication({ getAvailableRoleIds, getCatalog, readFiles, saveCatalog, hashText } = {}) {
  if (typeof getAvailableRoleIds !== 'function' || typeof getCatalog !== 'function'
      || typeof readFiles !== 'function' || typeof saveCatalog !== 'function') throw new TypeError('Msty import application ports are incomplete.');
  if (typeof hashText !== 'function') throw new TypeError('Msty import application requires a SHA-256 port.');

  async function prepareImport({ projectName } = {}) {
    if (typeof projectName !== 'string' || !projectName.trim()) throw invalid('Msty import requires a project.');
    const roles = await getAvailableRoleIds(projectName);
    const existing = validateCatalog(await getCatalog(projectName) ?? emptyCatalog(), roles);
    const loaded = await readFiles(projectName);
    if (loaded === null) return { status: 'cancelled' };
    const converted = convertMstyPromptLibraryFiles({ files: Array.isArray(loaded) ? loaded : loaded?.files, availableRoleIds: roles, hashText });
    const merge = (oldItems, incoming, category) => {
      const ids = new Set(oldItems.map((item) => item.id.toLowerCase()));
      const added = incoming.filter((item) => !ids.has(item.id.toLowerCase()));
      const duplicateNames = incoming.filter((item) => ids.has(item.id.toLowerCase())).map((item) => `${item.name}/${category}.md (already imported)`);
      return { items: [...oldItems, ...added], added, duplicateNames };
    };
    const components = merge(existing.prompt_components, converted.prompt_components, 'system');
    const requests = merge(existing.quick_requests, converted.quick_requests, 'user');
    const refinements = merge(existing.response_refinements, converted.response_refinements, 'refinement');
    const candidate = validateCatalog({ prompt_components: components.items, quick_requests: requests.items,
      response_refinements: refinements.items }, roles);
    const imported = { prompt_components: components.added, quick_requests: requests.added,
      response_refinements: refinements.added };
    const ignored = [...converted.ignored_files, ...components.duplicateNames, ...requests.duplicateNames, ...refinements.duplicateNames];
    const importedCount = Object.values(imported).reduce((sum, items) => sum + items.length, 0);
    if (!importedCount) return { status: 'empty', catalog: existing, imported, ignored_files: ignored };
    return { status: 'preview', catalog: candidate, imported, ignored_files: ignored, fingerprint: fingerprint(existing, hashText) };
  }

  async function saveReviewed({ projectName, fingerprint: expected, catalog } = {}) {
    const roles = await getAvailableRoleIds(projectName);
    const current = validateCatalog(await getCatalog(projectName) ?? emptyCatalog(), roles);
    if (typeof expected !== 'string' || !/^[a-f0-9]{64}$/u.test(expected)) throw invalid('Msty review fingerprint is invalid.');
    if (fingerprint(current, hashText) !== expected) throw invalid('Msty catalog changed after review.', 'MSTY_PROMPT_CATALOG_STALE');
    const reviewed = validateCatalog(catalog, roles);
    const saved = await saveCatalog(projectName, reviewed, roles);
    if (!saved || typeof saved !== 'object') throw invalid('Msty save adapter returned an invalid result.', 'MSTY_PROMPT_SAVE_INVALID');
    return { status: 'saved', ...saved, quick_requests: reviewed.quick_requests };
  }

  return Object.freeze({ prepareImport, saveReviewed, async importWithReview({ projectName, review } = {}) {
    if (typeof review !== 'function') throw new TypeError('Msty review port is required.');
    const preview = await prepareImport({ projectName });
    if (preview.status !== 'preview') return preview;
    const reviewed = await review(structuredClone(preview));
    if (reviewed === null || reviewed === undefined) return { status: 'cancelled' };
    return saveReviewed({ projectName, fingerprint: preview.fingerprint, catalog: reviewed });
  } });
}
