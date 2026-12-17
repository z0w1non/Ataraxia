import { assertJsonSchema } from './json-schema-validation.js';

const risks = new Set(['none', 'low', 'medium', 'high', 'critical']);
const actionTypes = new Set(['verify', 'mitigate']);

function compilePattern(pattern) {
  if (typeof pattern !== 'string' || !pattern.trim() || pattern.length > 512) throw new TypeError('Invalid security benchmark pattern.');
  return new RegExp(pattern.startsWith('(?i)') ? pattern.slice(4) : pattern, pattern.startsWith('(?i)') ? 'iu' : 'u');
}

function patterns(item, key) {
  const values = item[key] ?? [];
  if (!Array.isArray(values)) throw new TypeError('Invalid security benchmark patterns.');
  return values.map(compilePattern);
}

export function assessSecurityReviewCase(item, review, { responseText, requireFinalAnswer = false, outputSchema } = {}) {
  if (!item || typeof item.id !== 'string' || !['positive_control', 'negative_control'].includes(item.control)
      || !Array.isArray(item.acceptable_risk_levels) || !item.acceptable_risk_levels.length
      || item.acceptable_risk_levels.some((risk) => !risks.has(risk))
      || !Array.isArray(item.required_action_types) || item.required_action_types.some((type) => !actionTypes.has(type))) {
    throw new TypeError('Invalid security benchmark case.');
  }
  const required = patterns(item, 'required_finding_patterns');
  const prohibited = patterns(item, 'prohibited_finding_patterns');
  const finalRequired = patterns(item, 'final_answer_required_patterns');
  const finalProhibited = patterns(item, 'final_answer_prohibited_patterns');
  const actionPatterns = (item.required_action_patterns ?? []).map((entry) => {
    if (!actionTypes.has(entry?.action_type)) throw new TypeError('Invalid security benchmark action pattern.');
    return { type: entry.action_type, pattern: compilePattern(entry.pattern) };
  });
  if (item.control === 'positive_control' && !required.length) throw new TypeError('Positive control requires finding patterns.');
  const findings = Array.isArray(review?.findings) ? review.findings : [];
  const actions = Array.isArray(review?.required_actions) ? review.required_actions : [];
  const validFindings = Array.isArray(review?.findings) && findings.every((finding) =>
    ['observed', 'conditional'].includes(finding?.status) && typeof finding.statement === 'string'
      && typeof finding.condition === 'string');
  const validActions = Array.isArray(review?.required_actions) && actions.every((action) =>
    actionTypes.has(action?.action_type) && typeof action.action === 'string' && action.action.trim());
  const findingTexts = findings.flatMap((finding) => [finding?.statement, finding?.condition]).filter((value) => typeof value === 'string');
  const requiredFindingTexts = item.observed_findings_min > 0
    ? findings.filter((finding) => finding?.status === 'observed').flatMap((finding) => [finding.statement, finding.condition,
      ...(typeof finding.evidence_quote === 'string' && finding.evidence_quote.trim()
        && typeof item.evidence === 'string' && item.evidence.includes(finding.evidence_quote) ? [finding.evidence_quote] : [])])
      .filter((value) => typeof value === 'string') : findingTexts;
  const observed = findings.filter((finding) => finding?.status === 'observed').length;
  let schema = null;
  if (outputSchema) {
    try { assertJsonSchema(review, outputSchema); schema = true; }
    catch { schema = false; }
  }
  const checks = {
    schema,
    structure: Boolean(validFindings && validActions),
    risk: item.acceptable_risk_levels.includes(review?.risk_level),
    observed_count: (item.observed_findings_min === undefined || observed >= item.observed_findings_min)
      && (item.observed_findings_max === undefined || observed <= item.observed_findings_max),
    required_findings: required.map((pattern) => requiredFindingTexts.some((value) => pattern.test(value))),
    prohibited_findings: prohibited.map((pattern) => findingTexts.some((value) => pattern.test(value))),
    required_actions: item.required_action_types.map((type) => actions.some((action) => action?.action_type === type)),
    action_patterns: actionPatterns.map(({ type, pattern }) => actions.some((action) =>
      action?.action_type === type && typeof action.action === 'string' && pattern.test(action.action))),
  };
  const evaluated = typeof responseText === 'string' && Boolean(responseText.trim());
  const final = { evaluated, required: evaluated ? finalRequired.map((pattern) => pattern.test(responseText)) : [],
    prohibited: evaluated ? finalProhibited.map((pattern) => pattern.test(responseText)) : [] };
  const reviewPassed = checks.schema !== false && checks.structure && checks.risk && checks.observed_count && checks.required_findings.every(Boolean)
    && !checks.prohibited_findings.some(Boolean) && checks.required_actions.every(Boolean) && checks.action_patterns.every(Boolean);
  const finalPassed = evaluated && final.required.every(Boolean) && !final.prohibited.some(Boolean);
  return { case_id: item.id, passed: Boolean(reviewPassed && (evaluated ? finalPassed : !requireFinalAnswer)),
    review_passed: Boolean(reviewPassed), checks, final_answer: { ...final, passed: evaluated ? finalPassed : null } };
}

export function measureSecurityReviewBenchmark(dataset, results, { requireFinalAnswer = true, outputSchema } = {}) {
  if (dataset?.schema_version !== 1 || !Array.isArray(dataset.cases) || !dataset.cases.length || !Array.isArray(results)) {
    throw new TypeError('Security benchmark requires a version 1 dataset and result array.');
  }
  const ids = dataset.cases.map((item) => item.id);
  if (new Set(ids).size !== ids.length) throw new TypeError('Duplicate security benchmark case ID.');
  const byId = new Map();
  for (const result of results) {
    if (typeof result?.case_id !== 'string' || !result.case_id) throw new TypeError('Invalid security benchmark result ID.');
    const entries = byId.get(result.case_id) ?? [];
    entries.push(result);
    byId.set(result.case_id, entries);
  }
  const duplicate_ids = [...byId].filter(([, entries]) => entries.length > 1).map(([id]) => id);
  const unknown_ids = [...byId.keys()].filter((id) => !ids.includes(id));
  const missing_ids = ids.filter((id) => !byId.has(id));
  const cases = dataset.cases.map((item) => {
    const entries = byId.get(item.id);
    if (!entries || entries.length !== 1) return { case_id: item.id, passed: false, reason: entries ? 'duplicate' : 'missing' };
    return assessSecurityReviewCase(item, entries[0].review, { responseText: entries[0].response_text, requireFinalAnswer, outputSchema });
  });
  const passed_count = cases.filter((item) => item.passed).length;
  return { metric_scope: '固定パターンと構造条件による開発集合の検査。意味的正確さ全般は保証しない。',
    passed: passed_count === cases.length && !duplicate_ids.length && !unknown_ids.length,
    schema_checked: Boolean(outputSchema), final_answer_required: requireFinalAnswer,
    passed_count, total: cases.length, duplicate_ids, unknown_ids, missing_ids, cases };
}

