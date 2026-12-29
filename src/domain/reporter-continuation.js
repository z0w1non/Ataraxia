import { isFinalAnswerRole } from './workflow-model.js';

export function enterReporterContinuation(task, state) {
  const stages = task?.workflow?.stages;
  const terminal = task?.workflow?.terminal_state;
  const latest = Array.isArray(state?.history) ? state.history.at(-1) : null;
  const matchingReporters = Array.isArray(stages)
    ? stages.filter((stage) => isFinalAnswerRole(stage?.role) && stage.id === latest?.phase)
    : [];
  const reporter = matchingReporters.length === 1 ? matchingReporters[0] : null;
  if (!reporter || typeof reporter.id !== 'string' || !reporter.id
      || typeof terminal !== 'string' || state?.phase !== terminal
      || latest?.role !== reporter.role || latest?.status !== 'complete'
      || typeof latest?.result?.response_text !== 'string' || !latest.result.response_text.trim()) {
    throw Object.assign(new Error('Reporter continuation is unavailable because this session has no completed final answer.'), {
      code: 'REPORTER_CONTINUATION_UNAVAILABLE',
    });
  }
  return { ...structuredClone(state), phase: reporter.id };
}

export function isReporterContinuationCurrent(conversation, state, { pendingRequest } = {}) {
  const entries = conversation?.entries;
  if (!Array.isArray(entries)) return false;
  const pending = entries.at(-1);
  const hasPending = typeof pendingRequest === 'string' && pending?.kind === 'user_query'
    && pending.turn_status === 'running' && pending.body === pendingRequest;
  const answer = entries.at(hasPending ? -2 : -1);
  const request = Array.isArray(entries) ? entries.find((entry) => entry.kind === 'user_query'
    && typeof answer?.parent_entry_id === 'string' && entry.entry_id === answer.parent_entry_id) : null;
  const result = Array.isArray(state?.history) ? state.history.at(-1)?.result?.response_text : null;
  return answer?.kind === 'assistant_report' && request?.turn_status === 'completed'
    && entries.findLast((entry) => entry.kind === 'user_query' && entry !== (hasPending ? pending : null)) === request
    && typeof result === 'string' && Boolean(result.trim())
    && typeof answer.body === 'string' && Boolean(answer.body.trim())
    && (answer.body === result || Boolean(request.response_candidates?.some(candidate =>
      candidate.id === request.active_candidate_id && candidate.response_text === answer.body)));
}


