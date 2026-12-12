import { buildWorkspaceArtifactPreviewItems, decodeWorkspaceArtifactPreviewContent } from '../domain/workspace-artifact-preview.js';

const sessionIdPattern = /^session-[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$/u;
const candidateIdPattern = /^[a-f0-9]{32}$/u;
const maximumArtifactBytes = 1_048_576;

function invalid(message, code = 'WORKSPACE_ARTIFACT_INVALID') {
  return Object.assign(new TypeError(message), { code });
}

function validateInput({ projectName, sessionId, queryEntryIndex, candidateId }) {
  if (typeof projectName !== 'string' || !projectName.trim() || projectName.includes('/') || projectName.includes('\\')
      || typeof sessionId !== 'string' || !sessionIdPattern.test(sessionId)
      || !Number.isSafeInteger(queryEntryIndex) || queryEntryIndex < 0
      || typeof candidateId !== 'string' || !candidateIdPattern.test(candidateId)) {
    throw invalid('Workspace artifact preview selection is invalid.');
  }
}

export function createWorkspaceArtifactPreviewApplication({ resolveSessionPath, getTurnSnapshot, readArtifactBytes, pathApi, hashBytes } = {}) {
  if (typeof resolveSessionPath !== 'function' || typeof getTurnSnapshot !== 'function'
      || typeof readArtifactBytes !== 'function' || typeof pathApi?.basename !== 'function') {
    throw new TypeError('Workspace artifact preview requires session path, snapshot, and byte reader ports.');
  }
  if (typeof hashBytes !== 'function') throw new TypeError('Workspace artifact preview requires a SHA-256 byte port.');

  async function loadSelection(input) {
    validateInput(input ?? {});
    const sessionPath = await resolveSessionPath(input.projectName, input.sessionId);
    if (typeof sessionPath !== 'string' || !sessionPath) throw invalid('Workspace artifact session was not found.', 'SESSION_NOT_FOUND');
    const [baseSnapshot, completedSnapshot] = await Promise.all([
      getTurnSnapshot({ sessionPath, queryEntryIndex: input.queryEntryIndex, stage: 'base', candidateId: '' }),
      getTurnSnapshot({ sessionPath, queryEntryIndex: input.queryEntryIndex, stage: 'completed', candidateId: input.candidateId }),
    ]);
    if (!baseSnapshot || !completedSnapshot
        || completedSnapshot.manifest?.response_candidate_id !== input.candidateId) {
      throw Object.assign(new Error('Workspace artifact snapshot is unavailable for the selected response.'), { code: 'SNAPSHOT_NOT_FOUND' });
    }
    const items = buildWorkspaceArtifactPreviewItems(baseSnapshot, completedSnapshot, { pathApi });
    return { sessionPath, baseSnapshot, completedSnapshot, items };
  }

  return Object.freeze({
    async list(input) {
      const { items } = await loadSelection(input);
      return items;
    },
    async read(input) {
      const { completedSnapshot, items } = await loadSelection(input);
      if (typeof input.relativePath !== 'string') throw invalid('Workspace artifact path is required.');
      const item = items.find((candidate) => candidate.relative_path === input.relativePath);
      if (!item) throw Object.assign(new Error('Workspace artifact is not part of the selected response.'), { code: 'WORKSPACE_ARTIFACT_NOT_FOUND' });
      if (!item.previewable) throw Object.assign(new Error('Workspace artifact is not eligible for preview.'), { code: 'WORKSPACE_ARTIFACT_NOT_PREVIEWABLE' });
      const source = completedSnapshot.workspace_files.find((file) => file.relative_path === item.relative_path
        && file.sha256 === item.sha256 && file.byte_length === item.byte_length);
      if (!source) throw Object.assign(new Error('Verified workspace artifact source is unavailable.'), { code: 'WORKSPACE_ARTIFACT_SOURCE_MISSING' });
      const bytes = await readArtifactBytes(source.source_path, maximumArtifactBytes);
      return { relative_path: item.relative_path, sha256: item.sha256,
        content: decodeWorkspaceArtifactPreviewContent(item, bytes, hashBytes) };
    },
  });
}
