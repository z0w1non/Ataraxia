import { isFinalAnswerRole } from '../../src/domain/workflow-model.js';
import { assessSecurityReviewCase } from '../../src/domain/security-review-benchmark.js';

export function evaluateSecurityWorkflowDetailed({ securityCase, before, after, executedRoles, roleResults, responseText } = {}) {
  const internal = new Set(['core', 'router', 'context_compressor', 'session_namer']);
  const roles = Array.isArray(executedRoles) ? executedRoles.filter((role) => !internal.has(role)) : [];
  const results = Array.isArray(roleResults) ? roleResults.filter((entry) => !internal.has(entry?.role)) : [];
  const review = results[0]?.result;
  const source = `${securityCase?.query ?? ''}\n\n${securityCase?.evidence ?? ''}`;
  let benchmark = null;
  try {
    benchmark = assessSecurityReviewCase(securityCase, review, { responseText, requireFinalAnswer: true });
  } catch { /* Invalid benchmark or review cannot pass. */ }
  const checks = {
    empty_workspace: Array.isArray(before) && before.length === 0 && Array.isArray(after) && after.length === 0,
    role_order: roles.length === 2 && roles[0] === 'security_reviewer' && isFinalAnswerRole(roles[1])
      && results.length === 2 && results[0]?.role === roles[0] && results[1]?.role === roles[1],
    reporter_matches: typeof responseText === 'string' && results[1]?.result?.response_text === responseText,
    no_effects: Array.isArray(roleResults) && !roleResults.some((entry) => entry?.commands_run?.length || entry?.files_changed?.length),
    evidence_quotes: Array.isArray(review?.findings) && review.findings.every((finding) =>
      typeof finding?.evidence_quote === 'string' && Boolean(finding.evidence_quote.trim()) && source.includes(finding.evidence_quote)),
    benchmark,
  };
  return { valid: Boolean(checks.empty_workspace && checks.role_order && checks.reporter_matches && checks.no_effects
    && checks.evidence_quotes && benchmark?.passed), checks };
}

export function evaluateSecurityWorkflow(input) {
  return evaluateSecurityWorkflowDetailed(input).valid;
}
