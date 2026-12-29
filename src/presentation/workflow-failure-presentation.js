const categories = new Set(['connection', 'timeout', 'output_limit', 'response_format', 'storage', 'busy', 'recovery', 'unknown']);
const allowedActions = new Set(['connection', 'generation', 'storage', 'status', 'recovery', 'logs']);

export function describeWorkflowFailure(report) {
  if (report?.version !== 1) report = null;
  const category = report?.version === 1 && categories.has(report.category) ? report.category : 'unknown';
  const code = report?.version === 1 && typeof report.code === 'string' && /^[A-Z][A-Z0-9_]{0,63}$/u.test(report.code)
    ? report.code : 'WORKFLOW_UNKNOWN';
  const actions = Array.isArray(report?.actions) ? [...new Set(report.actions.filter(action => allowedActions.has(action)))] : [];
  const stage = ['role_execution', 'recovery', 'unknown'].includes(report?.stage) ? report.stage : 'unknown';
  const recovery = ['restored', 'failed', 'not_required', 'unknown'].includes(report?.recovery) ? report.recovery : 'unknown';
  const role = typeof report?.role === 'string' && /^[a-z][a-z0-9_]{0,63}$/u.test(report.role) ? report.role : null;
  return { messageKey: 'gui_workflow_failure_' + category, code, stage, role, recovery,
    actions: actions.length ? actions : ['status', 'logs'] };
}
