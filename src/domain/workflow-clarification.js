// Core、保存状態、GUIで扱える確認質問の上限。
export const MAX_WORKFLOW_CLARIFICATION_QUESTIONS = 8;

const record = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const id = (value) => typeof value === 'string' && /^[A-Za-z][A-Za-z0-9_-]{0,63}$/u.test(value);
const uniqueIds = (values) => Array.isArray(values) && values.length <= 64
  && values.every(id) && new Set(values).size === values.length;

// 質問への回答と操作の許可を分離する。返却値に回答本文を含めない。
export function decideWorkflowClarification({ request_id, authorized, facts, pending, response } = {}) {
  if (!id(request_id) || typeof authorized !== 'boolean' || !Array.isArray(facts) || facts.length > 64
    || facts.some((fact) => !record(fact) || !id(fact.id) || typeof fact.resolved !== 'boolean')
    || new Set(facts.map((fact) => fact.id)).size !== facts.length) {
    throw new TypeError('確認条件が不正です。');
  }
  const result = (action, question_ids = []) => ({
    action, question_ids, authorized: authorized && (action === 'proceed' || action === 'resume'),
  });
  const missing = facts.filter((fact) => !fact.resolved).map((fact) => fact.id);
  if (pending === undefined) {
    if (response !== undefined) return result('reject');
    if (missing.length) return result('ask', missing);
    return result(authorized ? 'proceed' : 'approval_required');
  }
  if (!record(pending) || pending.request_id !== request_id || !uniqueIds(pending.question_ids)
    || !pending.question_ids.length || pending.question_ids.some((key) => !facts.some((fact) => fact.id === key))) {
    throw new TypeError('待機条件が不正です。');
  }
  if (response === undefined) return result('wait', pending.question_ids.filter((key) => missing.includes(key)));
  if (!record(response) || response.request_id !== request_id) return result('reject');
  if (response.cancelled !== undefined && typeof response.cancelled !== 'boolean') return result('reject');
  if (response.cancelled === true) return result(response.answers === undefined ? 'cancel' : 'reject');
  if (!Array.isArray(response.answers) || response.answers.length > 64
    || response.answers.some((answer) => !record(answer) || !pending.question_ids.includes(answer.id)
      || typeof answer.value !== 'string' || answer.value.length > 4096)
    || new Set(response.answers.map((answer) => answer.id)).size !== response.answers.length) return result('reject');
  const answered = new Set(response.answers.filter((answer) => answer.value.trim()).map((answer) => answer.id));
  const remaining = missing.filter((key) => !answered.has(key));
  const unanswered = remaining.filter((key) => pending.question_ids.includes(key));
  if (unanswered.length) return result('wait', unanswered);
  if (remaining.length) return result('ask', remaining);
  return result(authorized ? 'resume' : 'approval_required');
}
