import { buildWorkspaceArtifactPreviewItems, decodeWorkspaceArtifactPreviewContent } from '../domain/workspace-artifact-preview.js';
import { validateProjectName } from './project-store.js';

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

const canOpen = name => /\.(?:txt|md|json|log|pdf|png|jpe?g|gif|bmp|webp|wav|mp3|mp4|webm|csv|docx|xlsx|pptx)$/iu.test(name);

export function createWorkspaceArtifactPreviewApplication({ resolveSessionPath, getTurnSnapshot, readArtifactBytes, pathApi, hashBytes,
  accessFile, getConversation } = {}) {
  if (typeof resolveSessionPath !== 'function' || typeof getTurnSnapshot !== 'function'
      || typeof readArtifactBytes !== 'function' || typeof pathApi?.basename !== 'function') {
    throw new TypeError('Workspace artifact preview requires session path, snapshot, and byte reader ports.');
  }
  if (typeof hashBytes !== 'function') throw new TypeError('Workspace artifact preview requires a SHA-256 byte port.');

  async function loadSelection(input) {
    validateInput(input ?? {});
    validateProjectName(input.projectName);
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
    if (completedSnapshot.manifest.session_id !== input.sessionId || completedSnapshot.manifest.query_entry_index !== input.queryEntryIndex) {
      throw invalid('Snapshot selection mismatch.');
    }
    return { sessionPath, baseSnapshot, completedSnapshot, items };
  }

  return Object.freeze({
    async list(input) {
      const { items } = await loadSelection(input);
      return accessFile ? items.map(item => ({ ...item, canOpen: canOpen(item.relative_path) })) : items;
    },
    async access(input) {
      if (!['open', 'reveal'].includes(input?.action)) throw invalid('Invalid file action.');
      const { sessionPath, items } = await loadSelection(input);
      const item = items.find(file => file.relative_path === input.relativePath);
      if (!item || (input.action === 'open' && !canOpen(item.relative_path))) throw invalid('Unavailable workspace file.');
      const { entries } = await getConversation(input.projectName, input.sessionId);
      const index = entries.findLastIndex(entry => entry.kind === 'user_query');
      if (index !== input.queryEntryIndex || entries[index].turn_status !== 'completed'
          || entries[index].active_candidate_id !== input.candidateId) throw invalid('Stale workspace selection.');
      return accessFile(sessionPath, item, input.action);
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
