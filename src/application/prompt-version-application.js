import { importPromptVersion, restorePromptVersion, savePromptVersion, validateCommonPrompt, validatePromptVersions } from '../domain/prompt-versions.js';

function validateTarget(input) {
  if (!input || !['project', 'session'].includes(input.scope)
      || typeof input.projectName !== 'string' || !input.projectName.trim()
      || (input.scope === 'session' && (typeof input.sessionId !== 'string' || !input.sessionId.trim()))) {
    throw Object.assign(new TypeError('Prompt version target is invalid.'), { code: 'PROMPT_VERSIONS_TARGET_INVALID' });
  }
  return { scope: input.scope, projectName: input.projectName, ...(input.scope === 'session' ? { sessionId: input.sessionId } : {}) };
}

export function createPromptVersionApplication({ loadTarget, mutateTarget, now } = {}) {
  if (typeof loadTarget !== 'function' || typeof mutateTarget !== 'function') {
    throw new TypeError('Prompt version application requires target read and save ports.');
  }

  async function load(input) {
    const target = validateTarget(input);
    const metadata = await loadTarget(target.scope, target.projectName, target.sessionId);
    if (!metadata || typeof metadata !== 'object' || Array.isArray(metadata)) {
      throw Object.assign(new TypeError('Prompt version metadata is invalid.'), { code: 'PROMPT_VERSIONS_INVALID' });
    }
    const versions = validatePromptVersions(Object.hasOwn(metadata, 'prompt_versions') ? metadata.prompt_versions : [], target.scope);
    return { target, metadata, versions };
  }

  return Object.freeze({
    async getCommon(input) {
      const target = validateTarget(input);
      const metadata = await loadTarget(target.scope, target.projectName, target.sessionId);
      if (!metadata || typeof metadata !== 'object' || Array.isArray(metadata)) throw new TypeError('Prompt target is invalid.');
      return validateCommonPrompt(metadata.common_prompt ?? '');
    },
    async setCommon(input) {
      const target = validateTarget(input);
      const text = validateCommonPrompt(input.text);
      await mutateTarget(target.scope, target.projectName, target.sessionId, (metadata) => {
        if (!metadata || typeof metadata !== 'object' || Array.isArray(metadata)) throw new TypeError('Prompt target is invalid.');
        return { ...metadata, common_prompt: text };
      });
      return text;
    },
    async list(input) {
      const { versions } = await load(input);
      return structuredClone(versions);
    },
    async save(input) {
      if (typeof input?.name !== 'string') throw Object.assign(new TypeError('Prompt version name is required.'), { code: 'PROMPT_VERSIONS_INVALID' });
      const target = validateTarget(input);
      let version;
      await mutateTarget(target.scope, target.projectName, target.sessionId, (metadata) => {
        if (!metadata || typeof metadata !== 'object' || Array.isArray(metadata)) throw Object.assign(new TypeError('Prompt version metadata is invalid.'), { code: 'PROMPT_VERSIONS_INVALID' });
        const versions = validatePromptVersions(Object.hasOwn(metadata, 'prompt_versions') ? metadata.prompt_versions : [], target.scope);
        const saved = savePromptVersion({ scope: target.scope, metadata, versions, name: input.name, now });
        version = saved.version;
        return { ...metadata, prompt_versions: saved.versions };
      });
      return structuredClone(version);
    },
    async restore(input) {
      if (typeof input?.name !== 'string') throw Object.assign(new TypeError('Prompt version name is required.'), { code: 'PROMPT_VERSIONS_INVALID' });
      const target = validateTarget(input);
      let result;
      await mutateTarget(target.scope, target.projectName, target.sessionId, (metadata) => {
        if (!metadata || typeof metadata !== 'object' || Array.isArray(metadata)) throw Object.assign(new TypeError('Prompt version metadata is invalid.'), { code: 'PROMPT_VERSIONS_INVALID' });
        const versions = validatePromptVersions(Object.hasOwn(metadata, 'prompt_versions') ? metadata.prompt_versions : [], target.scope);
        const restored = restorePromptVersion({ metadata, versions, scope: target.scope, name: input.name });
        result = { name: input.name, component_count: restored.prompt_components.length };
        return restored;
      });
      return result;
    },
    async importVersion(input) {
      const target = validateTarget(input);
      if (target.scope !== 'project') throw new TypeError('Library history import requires a project.');
      let version;
      await mutateTarget(target.scope, target.projectName, target.sessionId, (metadata) => {
        if (!metadata || typeof metadata !== 'object' || Array.isArray(metadata)) throw new TypeError('Invalid prompt metadata.');
        const imported = importPromptVersion({ scope: target.scope, versions: Object.hasOwn(metadata, 'prompt_versions') ? metadata.prompt_versions : [],
          version: input.version, name: input.name });
        version = imported.version;
        return { ...metadata, prompt_versions: imported.versions };
      });
      return structuredClone(version);
    },
  });
}
