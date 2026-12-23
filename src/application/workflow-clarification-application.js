import { decideWorkflowClarification, MAX_WORKFLOW_CLARIFICATION_QUESTIONS } from '../domain/workflow-clarification.js';

const rejected = () => Object.assign(new Error('Workflow clarification is invalid or no longer current.'), {
  code: 'WORKFLOW_CLARIFICATION_REJECTED',
});

// 明示された事前質問だけを保存し、回答を操作権限として扱わない。
export function createPendingWorkflowClarification(input, state, workflow) {
  if (!input || typeof input !== 'object' || Array.isArray(input)
      || !Array.isArray(input.questions) || !input.questions.length || input.questions.length > MAX_WORKFLOW_CLARIFICATION_QUESTIONS
      || input.questions.some((q) => !q || typeof q.question !== 'string' || !q.question.trim() || q.question.length > 4096)
      || !workflow.stages.some((stage) => stage.id === state.phase)) throw rejected();
  const facts = input.questions.map(({ id }) => ({ id, resolved: false }));
  let decision;
  try { decision = decideWorkflowClarification({ request_id: input.request_id, authorized: true, facts }); }
  catch { throw rejected(); }
  if (decision.action !== 'ask') throw rejected();
  return { ...state, phase: workflow.waiting_state, clarification: {
    request_id: input.request_id, status: 'waiting', resume_phase: state.phase, history_length: state.history.length,
    questions: input.questions.map(({ id, question }) => ({ id, question })),
  } };
}

export function resolvePendingWorkflowClarification(state, workflow, response) {
  const pending = state?.clarification;
  if (!pending || pending.status !== 'waiting' || state.phase !== workflow.waiting_state
      || !workflow.stages.some((stage) => stage.id === pending.resume_phase)
      || pending.history_length !== state.history?.length || !Array.isArray(pending.questions)
      || !pending.questions.length || pending.questions.length > MAX_WORKFLOW_CLARIFICATION_QUESTIONS
      || pending.questions.some((q) => !q || typeof q.question !== 'string'
        || !q.question.trim() || q.question.length > 4096)) throw rejected();
  const ids = pending.questions.map(({ id }) => id);
  let decision;
  try {
    decision = decideWorkflowClarification({ request_id: pending.request_id, authorized: true,
      facts: ids.map((id) => ({ id, resolved: false })),
      pending: { request_id: pending.request_id, question_ids: ids }, response });
  } catch { throw rejected(); }
  if (decision.action === 'reject') throw rejected();
  if (decision.action === 'wait') return structuredClone(state);
  if (decision.action === 'cancel') return { ...structuredClone(state), clarification: { ...pending, status: 'cancelled' } };
  if (decision.action !== 'resume') throw rejected();
  return { ...structuredClone(state), phase: pending.resume_phase, clarification: {
    ...structuredClone(pending), status: 'answered',
    answers: response.answers.map(({ id, value }) => ({ id, value })),
  } };
}
