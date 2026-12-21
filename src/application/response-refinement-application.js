import {
  buildResponseRefinementPlan,
  isCurrentRefinementSource,
  validateRefinementCompletion,
  validateRefinedResponse,
} from '../domain/response-refinement.js';
import { resolveResponseRefinementPrompt } from '../domain/response-refinement-templates.js';

const previewLifetimeMs = 10 * 60 * 1000;

export function createResponseRefinementApplication({ conversationStore, sendCompletion, getCompletionConfig,
  getProjectTemplates,
  captureSnapshot, isSessionBusy = () => false, onSnapshotWarning = () => undefined, createPreviewId,
  now } = {}) {
  if (typeof conversationStore?.getConversation !== 'function'
      || typeof conversationStore?.addRefinedCandidate !== 'function'
      || typeof sendCompletion !== 'function' || typeof getCompletionConfig !== 'function'
      || (captureSnapshot !== undefined && typeof captureSnapshot !== 'function')
      || (captureSnapshot !== undefined && typeof conversationStore?.setCandidateSnapshot !== 'function')
      || (getProjectTemplates !== undefined && typeof getProjectTemplates !== 'function')
      || typeof isSessionBusy !== 'function'
      || typeof onSnapshotWarning !== 'function'
      || typeof createPreviewId !== 'function' || typeof now !== 'function') {
    throw new TypeError('Response refinement requires conversation storage, local completion, identity, and clock ports.');
  }
  const activeSessions = new Set();
  const previews = new Map();

  function sessionKey(projectName, sessionId) {
    if (typeof projectName !== 'string' || !projectName.trim()
        || typeof sessionId !== 'string' || !sessionId.trim()) throw new TypeError('Response refinement requires a project and session.');
    return `${projectName.toLowerCase()}\0${sessionId}`;
  }

  function prunePreviews() {
    const current = now();
    for (const [id, preview] of previews) if (preview.expiresAt <= current) previews.delete(id);
  }

  async function assertSource(input) {
    const conversation = await conversationStore.getConversation(input.projectName, input.sessionId);
    if (!isCurrentRefinementSource(conversation, input.entryIndex, input.requestId, input.requestText,
      input.sourceCandidateId, input.sourceResponse)) {
      throw Object.assign(new Error('The response refinement source is no longer current.'), { code: 'REFINEMENT_SOURCE_STALE' });
    }
  }

  async function preview(input = {}) {
    const key = sessionKey(input.projectName, input.sessionId);
    if (activeSessions.has(key) || isSessionBusy({ projectName: input.projectName, sessionId: input.sessionId })) {
      throw Object.assign(new Error('A response refinement is already running for this session.'), { code: 'REFINEMENT_ALREADY_RUNNING' });
    }
    activeSessions.add(key);
    const started = now();
    try {
      await assertSource(input);
      const config = await getCompletionConfig();
      const templateId = input.templateId ?? '';
      if (typeof templateId !== 'string' || (templateId && !getProjectTemplates)) {
        throw new TypeError('Response refinement template selection is unavailable.');
      }
      const templates = templateId ? await getProjectTemplates(input.projectName) : [];
      const selection = resolveResponseRefinementPrompt(templates, templateId, input.refinementPrompt ?? '');
      const plan = buildResponseRefinementPlan(input.requestText, input.sourceResponse, selection.prompt, config);
      const response = await sendCompletion(config, plan.request);
      const completion = validateRefinementCompletion(response);
      await assertSource(input);
      const previewId = String(createPreviewId());
      if (!/^[A-Za-z0-9_-]{16,128}$/u.test(previewId)) throw new TypeError('Refinement preview ID provider returned an invalid ID.');
      prunePreviews();
      const result = Object.freeze({
        preview_id: previewId,
        revision: completion.revision,
        elapsed_ms: Math.max(0, now() - started),
        protocol: plan.protocol,
        model_id: plan.model_id,
      });
      previews.set(previewId, {
        result,
        projectName: input.projectName,
        sessionId: input.sessionId,
        entryIndex: input.entryIndex,
        requestId: input.requestId,
        requestText: input.requestText,
        sourceCandidateId: input.sourceCandidateId,
        sourceResponse: input.sourceResponse,
        expiresAt: now() + previewLifetimeMs,
      });
      return result;
    } finally {
      activeSessions.delete(key);
    }
  }

  async function accept(previewResult, revisedText = previewResult?.revision) {
    prunePreviews();
    const id = previewResult?.preview_id;
    const pending = typeof id === 'string' ? previews.get(id) : undefined;
    if (!pending || pending.result.revision !== previewResult.revision) {
      throw Object.assign(new Error('Response refinement preview is missing, expired, or cancelled.'), { code: 'REFINEMENT_PREVIEW_INVALID' });
    }
    const key = sessionKey(pending.projectName, pending.sessionId);
    if (activeSessions.has(key) || isSessionBusy({ projectName: pending.projectName, sessionId: pending.sessionId })) {
      throw Object.assign(new Error('A response refinement is already running for this session.'), { code: 'REFINEMENT_ALREADY_RUNNING' });
    }
    activeSessions.add(key);
    try {
      await assertSource(pending);
      if (previews.get(id) !== pending || pending.expiresAt <= now()) {
        if (previews.get(id) === pending) previews.delete(id);
        throw Object.assign(new Error('Response refinement preview is missing, expired, or cancelled.'), { code: 'REFINEMENT_PREVIEW_INVALID' });
      }
      const candidateText = validateRefinedResponse(revisedText);
      pending.saving = true;
      let conversation = await conversationStore.addRefinedCandidate(pending.projectName, pending.sessionId,
        pending.requestId, pending.sourceCandidateId, candidateText, {
          operation: 'response_refinement',
          protocol: pending.result.protocol,
          model_id: pending.result.model_id,
          elapsed_ms: pending.result.elapsed_ms,
          source_candidate_id: pending.sourceCandidateId,
        });
      previews.delete(id);
      if (captureSnapshot) {
        try {
          const requestIndex = conversation.entries.findIndex((entry) => entry.entry_id === pending.requestId);
          const candidateId = conversation.entries[requestIndex]?.active_candidate_id;
          const snapshot = await captureSnapshot({ projectName: pending.projectName, sessionId: pending.sessionId,
            entryIndex: pending.entryIndex, responseCandidateId: candidateId, responseTextOverride: candidateText });
          if (snapshot && typeof candidateId === 'string') {
            conversation = await conversationStore.setCandidateSnapshot(pending.projectName, pending.sessionId,
              pending.requestId, candidateId, snapshot.manifest_name, snapshot.snapshot_revision);
          }
        } catch (warning) {
          onSnapshotWarning({ projectName: pending.projectName, sessionId: pending.sessionId,
            requestId: pending.requestId, warning });
        }
      }
      return conversation;
    } finally {
      pending.saving = false;
      activeSessions.delete(key);
    }
  }

  function cancel(previewResult) {
    if (!previewResult || typeof previewResult.preview_id !== 'string') return false;
    if (previews.get(previewResult.preview_id)?.saving) return false;
    return previews.delete(previewResult.preview_id);
  }

  return Object.freeze({ preview, accept, cancel });
}
