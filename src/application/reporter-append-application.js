export function getReporterAppendTarget(conversation) {
  const entries = conversation?.entries;
  if (!Array.isArray(entries)) return null;
  const index = entries.findLastIndex(entry => entry.kind === 'assistant_report');
  if (index < 0 || entries.slice(index + 1).some(entry => ['user_query', 'assistant_report'].includes(entry.kind))) return null;
  const answer = entries[index];
  const request = entries.find(entry => entry.kind === 'user_query' && entry.entry_id === answer.parent_entry_id);
  const candidate = request?.response_candidates?.find(item => item.id === request.active_candidate_id);
  if (!answer.entry_id || !request?.entry_id || request.turn_status !== 'completed' || !candidate?.id
      || typeof answer.body !== 'string' || !answer.body.trim() || candidate.response_text !== answer.body) return null;
  return { index, requestIndex: entries.indexOf(request), answerId: answer.entry_id, requestId: request.entry_id, candidateId: candidate.id, body: answer.body };
}

export function continuationSuffix(base, generated) {
  if (typeof base !== 'string' || typeof generated !== 'string') throw new TypeError('Invalid continuation.');
  if (generated.startsWith(base)) return generated.slice(base.length);
  // 境界で完全に重複する末尾だけを除去し、改行やコードの空白を保持する。
  for (let length = Math.min(base.length, generated.length, 4096); length >= 16; length--) {
    if (base.endsWith(generated.slice(0, length))) return generated.slice(length);
  }
  return generated;
}

export async function appendReporterAnswer({ conversationApplication, generate, captureSnapshot, onSnapshotWarning,
  projectName, sessionId, signal, onWorkflowProgress }) {
  const target = getReporterAppendTarget(await conversationApplication.getConversation(projectName, sessionId));
  if (!target || typeof generate !== 'function') {
    throw Object.assign(new Error('Reporter continuation is unavailable.'), { code: 'REPORTER_CONTINUATION_UNAVAILABLE' });
  }
  signal?.throwIfAborted();
  const suffix = await generate({ body: target.body, signal, onText: text => {
    if (!signal?.aborted) onWorkflowProgress?.({ phase: 'ReporterContinuation', role: 'reporter', status: 'running',
      preview: target.body + continuationSuffix(target.body, text) });
  } });
  signal?.throwIfAborted();
  const addition = continuationSuffix(target.body, suffix);
  if (!addition.trim()) throw Object.assign(new Error('Reporter continuation is empty.'), { code: 'REPORTER_CONTINUATION_EMPTY' });
  let conversation = await conversationApplication.commitReporterAppend(projectName, sessionId, target, target.body + addition);
  if (captureSnapshot && !signal?.aborted) {
    try {
      const snapshot = await captureSnapshot({ projectName, sessionId, requestIndex: target.requestIndex,
        responseCandidateId: target.candidateId, responseTextOverride: target.body + addition });
      if (snapshot) conversation = await conversationApplication.setCandidateSnapshot(projectName, sessionId,
        target.requestId, target.candidateId, snapshot.manifest_name, snapshot.snapshot_revision);
    } catch (warning) { onSnapshotWarning?.({ projectName, sessionId, requestId: target.requestId, warning }); }
  }
  return { complete: true, response_text: target.body + addition, conversation };
}
