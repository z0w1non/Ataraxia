import { createModelComparisonPlan, normalizeModelComparisonResults } from '../domain/model-comparison.js';
import { isCurrentRefinementSource } from '../domain/response-refinement.js';

export function createModelComparisonApplication({ getConversation, getSettings, runProfile,
  hashText, isSessionBusy = () => false, activeSessionRegistry = new Set(), now } = {}) {
  if (typeof getConversation !== 'function' || typeof getSettings !== 'function'
      || typeof runProfile !== 'function' || typeof isSessionBusy !== 'function'
      || typeof hashText !== 'function' || !(activeSessionRegistry instanceof Set) || typeof now !== 'function') {
    throw new TypeError('Model comparison requires conversation, settings, profile-runner and clock ports.');
  }
  const activeSessions = activeSessionRegistry;

  async function compare(input = {}, { finalize } = {}) {
    if (finalize !== undefined && typeof finalize !== 'function') throw new TypeError('Comparison finalizer must be a function.');
    const { projectName, sessionId, entryIndex, requestId, requestText, sourceCandidateId, selectedProfileIds,
      signal } = input;
    if (typeof projectName !== 'string' || !projectName.trim()
        || typeof sessionId !== 'string' || !sessionId.trim()) {
      throw new TypeError('Model comparison requires a project and session.');
    }
    if (!Number.isSafeInteger(entryIndex) || entryIndex < 0 || typeof requestId !== 'string'
        || typeof requestText !== 'string' || typeof sourceCandidateId !== 'string') {
      throw new TypeError('Model comparison source identity is invalid.');
    }
    if (!Array.isArray(selectedProfileIds) || selectedProfileIds.length < 2 || selectedProfileIds.length > 4
        || selectedProfileIds.some((id) => typeof id !== 'string')
        || new Set(selectedProfileIds).size !== selectedProfileIds.length) {
      throw new RangeError('Model comparison requires two to four explicitly selected unique profiles.');
    }
    if (signal !== undefined && (!signal || typeof signal.throwIfAborted !== 'function'
        || typeof signal.aborted !== 'boolean')) throw new TypeError('Model comparison cancellation signal is invalid.');
    const key = `${projectName.toLowerCase()}\0${sessionId}`;
    if (activeSessions.has(key) || isSessionBusy({ projectName, sessionId })) {
      throw Object.assign(new Error('The session is busy and cannot compare models.'), { code: 'MODEL_COMPARISON_BUSY' });
    }
    activeSessions.add(key);
    try {
      signal?.throwIfAborted();
      const conversation = await getConversation(projectName, sessionId);
      signal?.throwIfAborted();
      const source = conversation?.entries?.[entryIndex];
      const candidate = source?.response_candidates?.find((item) => item.id === sourceCandidateId);
      if (!candidate || !isCurrentRefinementSource(conversation, entryIndex, requestId, requestText,
        sourceCandidateId, candidate.response_text)) {
        throw Object.assign(new Error('The selected model comparison source is no longer current.'), {
          code: 'MODEL_COMPARISON_SOURCE_STALE',
        });
      }
      const settings = await getSettings();
      signal?.throwIfAborted();
      const availableProfiles = settings?.connection_profiles;
      if (!Array.isArray(availableProfiles)) throw new TypeError('Model settings contain no connection profiles.');
      const selectedProfiles = selectedProfileIds.map((id) => {
        const matches = availableProfiles.filter((profile) => profile?.id === id);
        if (matches.length !== 1) throw new RangeError('A selected model comparison profile no longer exists.');
        return matches[0];
      });
      const plan = createModelComparisonPlan({ profiles: selectedProfiles,
        activeProfileId: settings.active_connection_profile_id,
        requestText, verifiedResponse: candidate.response_text,
        parameters: settings.request_parameters ?? {}, thinkingEnabled: settings.thinking_enabled ?? false, hashText });
      const outcomes = await Promise.all(plan.jobs.map(async (job, index) => {
        signal?.throwIfAborted();
        const started = now();
        try {
          const response = await runProfile(structuredClone(selectedProfiles[index]), structuredClone(job.request),
            { signal, profileId: job.profile_id });
          return { profile_id: job.profile_id, response, elapsed_ms: Math.max(0, Math.trunc(now() - started)) };
        } catch {
          if (signal?.aborted) signal.throwIfAborted();
          return { profile_id: job.profile_id, error: 'The local profile request failed.',
            elapsed_ms: Math.max(0, Math.trunc(now() - started)) };
        }
      }));
      signal?.throwIfAborted();
      const latest = await getConversation(projectName, sessionId);
      signal?.throwIfAborted();
      const latestSource = latest?.entries?.[entryIndex];
      const latestCandidate = latestSource?.response_candidates?.find((item) => item.id === sourceCandidateId);
      if (!latestCandidate || !isCurrentRefinementSource(latest, entryIndex, requestId, requestText,
        sourceCandidateId, candidate.response_text)) {
        throw Object.assign(new Error('The selected model comparison source changed while requests were running.'), {
          code: 'MODEL_COMPARISON_SOURCE_STALE',
        });
      }
      const normalized = normalizeModelComparisonResults(plan, outcomes);
      return finalize ? await finalize(normalized) : normalized;
    } finally {
      activeSessions.delete(key);
    }
  }

  return Object.freeze({ compare });
}
