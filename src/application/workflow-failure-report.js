const categories = {
  connection: ['MODEL_UNAVAILABLE', 'ECONNREFUSED', 'ENOTFOUND', 'EHOSTUNREACH'],
  timeout: ['ETIMEDOUT', 'UND_ERR_CONNECT_TIMEOUT', 'UND_ERR_HEADERS_TIMEOUT', 'UND_ERR_BODY_TIMEOUT'],
  output_limit: ['MODEL_RESPONSE_TRUNCATED', 'MODEL_RESPONSE_TOO_LARGE'],
  response_format: ['MODEL_RESPONSE_INVALID_JSON', 'MODEL_RESPONSE_NOT_OBJECT', 'MODEL_RESPONSE_INVALID_FENCE',
    'MODEL_RESPONSE_FENCE_WRAPPER', 'MODEL_RESPONSE_FENCE_UNCLOSED', 'MODEL_RESPONSE_SCHEMA_INVALID', 'EXECUTOR_SCHEMA_INVALID'],
  storage: ['ENOSPC', 'EDQUOT', 'SNAPSHOT_DISK_SPACE_INSUFFICIENT', 'SNAPSHOT_CAPACITY_CHECK_FAILED'],
  busy: ['WORKFLOW_ALREADY_RUNNING', 'SESSION_BUSY', 'PROJECT_BUSY'],
  recovery: ['WORKFLOW_RECOVERY_FAILED', 'PROCESS_TERMINATION_UNCONFIRMED', 'WORKSPACE_RECONCILIATION_REQUIRED',
    'WORKFLOW_EFFECT_RECONCILIATION_REQUIRED', 'WORKFLOW_BUDGET_RECONCILIATION_REQUIRED'],
};
const actions = {
  connection: ['connection', 'logs'], timeout: ['generation', 'connection', 'logs'],
  output_limit: ['generation', 'logs'], response_format: ['generation', 'logs'],
  storage: ['storage', 'logs'], busy: ['status', 'logs'], recovery: ['recovery', 'logs'],
  unknown: ['status', 'logs'],
};

// 例外の本文や任意のコードを画面へ渡さず、既知の分類だけを公開する。
export function createWorkflowFailureReport(error) {
  const pending = [error], seen = new Set(), codes = [];
  let recovery = 'unknown', stage = 'unknown', role = null, timeout = false;
  while (pending.length && seen.size < 12) {
    const item = pending.shift();
    if (!item || typeof item !== 'object' || seen.has(item)) continue;
    seen.add(item);
    if (typeof item.code === 'string') codes.push(item.code);
    if (item.workflowValidationFailed === true) codes.push('MODEL_RESPONSE_SCHEMA_INVALID');
    if (item.name === 'TimeoutError') timeout = true;
    if (['restored', 'failed', 'not_required'].includes(item.workflowRecovery) && recovery !== 'failed') recovery = item.workflowRecovery;
    if (item.workflowStage === 'role_execution') {
      stage = 'role_execution';
      if (typeof item.workflowRole === 'string' && /^[a-z][a-z0-9_]{0,63}$/u.test(item.workflowRole)) role = item.workflowRole;
    }
    if (item.cause) pending.push(item.cause);
    if (item instanceof AggregateError) pending.push(...item.errors.slice(0, 8));
  }
  let category = 'unknown', code = 'WORKFLOW_UNKNOWN';
  if (recovery === 'failed') { category = 'recovery'; code = 'WORKFLOW_RECOVERY_FAILED'; stage = 'recovery'; }
  else {
    for (const candidate of codes) {
      const found = Object.entries(categories).find(([, values]) => values.includes(candidate));
      if (found) { [category] = found; code = candidate; break; }
    }
    if (category === 'unknown' && timeout) { category = 'timeout'; code = 'WORKFLOW_TIMEOUT'; }
    if (category === 'recovery') stage = 'recovery';
  }
  return { version: 1, category, code, stage, role, recovery, actions: [...actions[category]] };
}
