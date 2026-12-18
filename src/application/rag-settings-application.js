import { getWorkspaceReferenceLimits } from '../domain/workspace-reference-retrieval.js';

export const ragSettingKeys = Object.freeze(['reference_enabled', 'reference_semantic_required', 'reference_max_file_bytes', 'reference_max_total_bytes',
  'reference_max_files', 'reference_max_results', 'reference_max_context_bytes', 'reference_chunk_characters',
  'reference_max_embedding_chunks', 'reference_min_similarity']);

function validateOverride(value) {
  if (value === null || value === undefined) return null;
  if (typeof value !== 'object' || Array.isArray(value)
      || Object.keys(value).some((key) => !ragSettingKeys.includes(key))
      || ['reference_enabled', 'reference_semantic_required'].some((key) => Object.hasOwn(value, key) && typeof value[key] !== 'boolean')
      || Object.entries(value).some(([key, item]) => !['reference_enabled', 'reference_semantic_required'].includes(key) && (typeof item !== 'number' || !Number.isFinite(item)))) {
    throw new TypeError('RAG settings contain an invalid field or value.');
  }
  return structuredClone(value);
}

export function createRagSettingsApplication({ defaults = {}, getProject, getSession, saveProject, saveSession } = {}) {
  if ([getProject, getSession, saveProject, saveSession].some((port) => typeof port !== 'function')) {
    throw new TypeError('RAG settings require project and session storage ports.');
  }
  const limits = getWorkspaceReferenceLimits(defaults);
  const base = { reference_enabled: true, reference_semantic_required: false, reference_max_file_bytes: limits.maximumFileBytes,
    reference_max_total_bytes: limits.maximumTotalBytes, reference_max_files: limits.maximumFiles,
    reference_max_results: limits.maximumResults, reference_max_context_bytes: limits.maximumContextBytes,
    reference_chunk_characters: limits.maximumChunkCharacters, reference_max_embedding_chunks: limits.maximumEmbeddingChunks,
    reference_min_similarity: limits.minimumSimilarity,
    ...Object.fromEntries(Object.entries(defaults).filter(([key]) => ragSettingKeys.includes(key))) };
  function merge(project, session) {
    const effective = { ...base, ...(validateOverride(project) ?? {}), ...(validateOverride(session) ?? {}) };
    if (!Number.isSafeInteger(effective.reference_max_file_bytes) || effective.reference_max_file_bytes < 1024
        || effective.reference_max_file_bytes > 4_194_304) throw new RangeError('RAG file size is outside supported limits.');
    // The total budget always limits each file, including when different scopes override the two values.
    effective.reference_max_file_bytes = Math.min(effective.reference_max_file_bytes, effective.reference_max_total_bytes);
    getWorkspaceReferenceLimits(effective);
    if (typeof effective.reference_enabled !== 'boolean') throw new TypeError('RAG enablement must be boolean.');
    if (typeof effective.reference_semantic_required !== 'boolean') throw new TypeError('RAG semantic requirement must be boolean.');
    return effective;
  }
  async function get(projectName, sessionId) {
    const project = validateOverride(await getProject(projectName));
    const session = sessionId === undefined ? null : validateOverride(await getSession(projectName, sessionId));
    return { project, session, inherited: sessionId === undefined ? merge(null, null) : merge(project, null),
      effective: merge(project, session) };
  }
  async function setProject(projectName, value) {
    const override = validateOverride(value);
    merge(override, null);
    await saveProject(projectName, override);
    return get(projectName);
  }
  async function setSession(projectName, sessionId, value) {
    if (typeof sessionId !== 'string' || !sessionId) throw new TypeError('A session is required.');
    const override = validateOverride(value);
    merge(await getProject(projectName), override);
    await saveSession(projectName, sessionId, override);
    return get(projectName, sessionId);
  }
  return Object.freeze({ get, setProject, setSession });
}
