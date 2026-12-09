const candidateIdPattern = /^[a-f0-9]{32}$/u;
const manifestPattern = /^snapshot-completed-\d{8}-[a-f0-9]{32}\.json$/u;

export function createModelComparisonSaveApplication({ compare, captureSnapshot, addCandidate,
  createId = () => crypto.randomUUID() } = {}) {
  if (typeof compare !== 'function' || typeof captureSnapshot !== 'function'
      || typeof addCandidate !== 'function' || typeof createId !== 'function') {
    throw new TypeError('Model comparison save requires compare, snapshot, conversation and ID ports.');
  }

  async function compareAndSave(input = {}) {
    const persist = async (result) => {
      const candidates = [];
      const failures = [...(Array.isArray(result?.failures) ? result.failures : [])];
      if (!Array.isArray(result?.candidates)) throw new TypeError('Model comparison returned invalid candidates.');
      const prepared = [];
      for (const item of result.candidates) {
        input.signal?.throwIfAborted?.();
        try {
          const candidateId = String(createId()).replaceAll('-', '').toLowerCase();
          if (!candidateIdPattern.test(candidateId)) throw new TypeError('Candidate ID is invalid.');
          const snapshot = await captureSnapshot({ projectName: input.projectName, sessionId: input.sessionId,
            entryIndex: input.entryIndex, responseCandidateId: candidateId,
            responseTextOverride: item.response_text });
          input.signal?.throwIfAborted?.();
          if (!snapshot || snapshot.candidate_id !== candidateId || !manifestPattern.test(snapshot.manifest_name)
              || !Number.isSafeInteger(snapshot.snapshot_revision) || snapshot.snapshot_revision < 1) {
            throw new TypeError('Candidate snapshot result is invalid.');
          }
          prepared.push({ item, candidateId, snapshot });
        } catch {
          if (input.signal?.aborted) input.signal.throwIfAborted();
          prepared.push({ item });
        }
      }
      input.signal?.throwIfAborted?.();
      for (const preparedCandidate of prepared) {
        const { item } = preparedCandidate;
        if (!preparedCandidate.candidateId) {
          failures.push({ profile_id: item.profile_id, profile_name: item.profile_name,
            error: 'The response candidate or its verified snapshot could not be saved.' });
          continue;
        }
        const { candidateId, snapshot } = preparedCandidate;
        const generationMetadata = {
          operation: 'model_comparison', source_candidate_id: input.sourceCandidateId,
          profile_id: item.profile_id, profile_name: item.profile_name, protocol: item.protocol,
          model_id: item.model_id, elapsed_ms: item.elapsed_ms, prompt_sha256: item.prompt_sha256,
        };
        try {
          await addCandidate(input.projectName, input.sessionId, input.requestId, input.sourceCandidateId,
            item.response_text, generationMetadata, candidateId, {
              manifest: snapshot.manifest_name, snapshot_revision: snapshot.snapshot_revision,
            });
          candidates.push({ id: candidateId, ...item, manifest: snapshot.manifest_name,
            snapshot_revision: snapshot.snapshot_revision });
        } catch {
          failures.push({ profile_id: item.profile_id, profile_name: item.profile_name,
            error: 'The response candidate or its verified snapshot could not be saved.' });
        }
      }
      return { candidates, failures, prompt_sha256: result.prompt_sha256 };
    };
    return compare(input, { finalize: persist });
  }

  return Object.freeze({ compareAndSave });
}
