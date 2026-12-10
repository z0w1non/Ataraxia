export function enterReporterContinuation(task, state) {
  const stages = task?.workflow?.stages;
  const terminal = task?.workflow?.terminal_state;
  const latest = Array.isArray(state?.history) ? state.history.at(-1) : null;
  const matchingReporters = Array.isArray(stages)
    ? stages.filter((stage) => stage?.role === 'reporter' && stage.id === latest?.phase)
    : [];
  const reporter = matchingReporters.length === 1 ? matchingReporters[0] : null;
  if (!reporter || typeof reporter.id !== 'string' || !reporter.id
      || typeof terminal !== 'string' || state?.phase !== terminal
      || latest?.role !== 'reporter' || latest?.status !== 'complete'
      || typeof latest?.result?.response_text !== 'string' || !latest.result.response_text.trim()) {
    throw Object.assign(new Error('Reporter continuation is unavailable because this session has no completed final answer.'), {
      code: 'REPORTER_CONTINUATION_UNAVAILABLE',
    });
  }
  return { ...structuredClone(state), phase: reporter.id };
}
