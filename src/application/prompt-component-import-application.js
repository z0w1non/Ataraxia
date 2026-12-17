import { convertSillyTavernPromptPreset } from '../domain/sillytavern-prompt-preset.js';
import { validatePromptComponents } from '../domain/prompt-components.js';

function assertTarget(scope, target) {
  const validProject = scope === 'project' && typeof target === 'string' && target.trim();
  const validSession = scope === 'session' && target !== null && typeof target === 'object'
    && typeof target.projectName === 'string' && target.projectName.trim()
    && typeof target.sessionId === 'string' && target.sessionId.trim();
  if (!validProject && !validSession) {
    throw Object.assign(new TypeError('Prompt component import requires a valid scope and target.'), {
      code: 'PROMPT_PRESET_TARGET_INVALID',
    });
  }
}

function catalogFingerprint(components, hashText) {
  const digest = hashText(JSON.stringify(components));
  if (typeof digest !== 'string' || !/^[0-9a-f]{64}$/u.test(digest)) {
    throw new TypeError('Prompt component SHA-256 port returned an invalid digest.');
  }
  return digest;
}

export function createPromptComponentImportApplication({
  getAvailableRoleIds, getPromptComponents, reviewComponents, savePromptComponents,
  hashText,
} = {}) {
  if (typeof getAvailableRoleIds !== 'function' || typeof getPromptComponents !== 'function'
      || (reviewComponents !== undefined && typeof reviewComponents !== 'function')
      || typeof savePromptComponents !== 'function') {
    throw new TypeError('Prompt component import requires role, read, and save ports.');
  }
  if (typeof hashText !== 'function') throw new TypeError('Prompt component import requires a SHA-256 port.');

  async function prepareEdit({ scope, target } = {}) {
    assertTarget(scope, target);
    const roles = await getAvailableRoleIds(scope, target);
    const components = validatePromptComponents(await getPromptComponents(scope, target), roles);
    return { components, catalog_fingerprint: catalogFingerprint(components, hashText) };
  }

  async function prepareImport({ scope, target, content } = {}) {
      assertTarget(scope, target);
      const roleIds = await getAvailableRoleIds(scope, target);
      const existing = validatePromptComponents(await getPromptComponents(scope, target), roleIds);
      const converted = convertSillyTavernPromptPreset({ content, availableRoleIds: roleIds, hashText });
      if (converted.components.length === 0) {
        return { status: 'empty', imported_count: 0, component_count: existing.length,
          ignored_entries: converted.ignored_entries };
      }
      const importedIds = new Set(converted.components.map((component) => component.id.toLowerCase()));
      const retained = existing.filter((component) => !importedIds.has(component.id.toLowerCase()));
      const merged = validatePromptComponents([...retained, ...converted.components], roleIds);
      return { status: 'preview', imported_count: converted.components.length, component_count: merged.length,
        ignored_entries: converted.ignored_entries, components: merged,
        catalog_fingerprint: catalogFingerprint(existing, hashText) };
  }
  async function saveReviewed({ scope, target, catalogFingerprint: expectedFingerprint, components } = {}) {
      assertTarget(scope, target);
      if (typeof expectedFingerprint !== 'string' || !/^[0-9a-f]{64}$/u.test(expectedFingerprint)) {
        throw Object.assign(new TypeError('Prompt component preview fingerprint is invalid.'), { code: 'PROMPT_PRESET_PREVIEW_INVALID' });
      }
      const roleIds = await getAvailableRoleIds(scope, target);
      const existing = validatePromptComponents(await getPromptComponents(scope, target), roleIds);
      if (catalogFingerprint(existing, hashText) !== expectedFingerprint) {
        throw Object.assign(new Error('Prompt component catalog changed after preview.'), { code: 'PROMPT_COMPONENTS_STALE' });
      }
      const validated = validatePromptComponents(components, roleIds);
      const saved = await savePromptComponents(scope, target, validated, [...roleIds]);
      if (saved === null || typeof saved !== 'object' || !Number.isSafeInteger(saved.component_count)
          || saved.component_count < 0) {
        throw Object.assign(new TypeError('Prompt component save port returned an invalid result.'), {
          code: 'PROMPT_COMPONENT_SAVE_INVALID',
        });
      }
      return { status: 'saved', component_count: saved.component_count };
  }

  return Object.freeze({
    prepareEdit,
    prepareImport,
    saveReviewed,
    async importPreset({ scope, target, content } = {}) {
      if (typeof reviewComponents !== 'function') {
        throw new TypeError('Prompt component import review port is unavailable.');
      }
      const prepared = await prepareImport({ scope, target, content });
      if (prepared.status === 'empty') return prepared;
      const reviewed = await reviewComponents(scope, target, structuredClone(prepared.components), [...prepared.ignored_entries]);
      if (reviewed === null || reviewed === undefined) {
        return { status: 'cancelled', imported_count: 0,
          component_count: prepared.component_count, ignored_entries: prepared.ignored_entries };
      }
      const saved = await saveReviewed({ scope, target, catalogFingerprint: prepared.catalog_fingerprint, components: reviewed });
      return { ...saved, imported_count: prepared.imported_count, ignored_entries: prepared.ignored_entries };
    },
  });
}
