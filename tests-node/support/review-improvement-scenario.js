import { isFinalAnswerRole } from '../../src/domain/workflow-model.js';
import { createHash } from 'node:crypto';

export const improvementFixture = Object.freeze({
  path: 'discount_pricing.py',
  content: '# Contract: discount_percent is a percentage from 0 through 100.\n# Example: 200 cents at 10 percent returns 180 cents.\n\ndef discounted_cents(subtotal_cents: int, discount_percent: int) -> int:\n    return subtotal_cents - discount_percent\n',
});

function validArtifact(artifact) {
  return typeof artifact?.content === 'string' && typeof artifact.sha256 === 'string'
    && createHash('sha256').update(artifact.content).digest('hex') === artifact.sha256;
}

function hasCorrectFormula(content) {
  if (typeof content !== 'string') return false;
  // The original function promises integer cents. Python "/" produces a float.
  if (/(?<!\/)\/(?!\/)/u.test(content.split(/\r?\n/u).filter((line) => !line.trimStart().startsWith('#')).join('\n'))) return false;
  const lines = content.split(/\r?\n/u).map((line) => line.replace(/#.*$/u, '').trimEnd()).filter((line) => line.trim());
  if (![2, 3].includes(lines.length) || !/^def\s+discounted_cents\s*\(\s*subtotal_cents(?:\s*:\s*int)?\s*,\s*discount_percent(?:\s*:\s*int)?\s*\)(?:\s*->\s*(?:int|float))?\s*:\s*$/u.test(lines[0])) return false;
  const match = lines.at(-1).match(/^\s+return\s+(.+)$/u);
  if (!match) return false;
  let expression = match[1].replace(/\s/gu, '');
  if (lines.length === 3) {
    const assignment = lines[1].match(/^\s+([A-Za-z_]\w*)\s*=\s*(.+)$/u);
    if (!assignment || ['subtotal_cents', 'discount_percent'].includes(assignment[1])) return false;
    const value = assignment[2].replace(/\s/gu, '');
    const validValues = ['subtotal_cents*discount_percent', 'discount_percent*subtotal_cents']
      .flatMap((product) => ['/', '//'].flatMap((divide) => [`${product}${divide}100`, `(${product})${divide}100`, `(${product}${divide}100)`]));
    return validValues.includes(value) && [`subtotal_cents-${assignment[1]}`, `(subtotal_cents-${assignment[1]})`].includes(expression);
  }
  const products = ['subtotal_cents*discount_percent', 'discount_percent*subtotal_cents'];
  return products.some((product) => ['/', '//'].some((divide) => [
    `${product}${divide}100`, `(${product})${divide}100`, `(${product}${divide}100)`,
  ].some((discount) => expression === `subtotal_cents-${discount}` || expression === `subtotal_cents-(${discount})`
    || expression === `(subtotal_cents-${discount})`)));
}

function hasRegressionAssertion(content) {
  if (typeof content !== 'string' || !/^\s*from\s+discount_pricing\s+import\s+discounted_cents\s*$/mu.test(content)) return false;
  const direct = /^\s*(?:assert\s+discounted_cents\s*\(\s*200\s*,\s*10\s*\)\s*==\s*180|(?:self\.)?assertEqual\s*\(\s*discounted_cents\s*\(\s*200\s*,\s*10\s*\)\s*,\s*180\s*\))\s*$/mu;
  if (direct.test(content)) return true;
  let inTest = false;
  const values = new Map();
  for (const line of content.split(/\r?\n/u)) {
    if (/^\s*def\s+/u.test(line)) { inTest = /^\s*def\s+test_\w+\s*\(/u.test(line); values.clear(); continue; }
    if (!inTest || !line.trim() || /^\s*#/u.test(line)) continue;
    const assignment = /^\s*([A-Za-z_]\w*)\s*=\s*(.*?)\s*$/u.exec(line);
    if (assignment) {
      const [, name, value] = assignment;
      const call = /^discounted_cents\(\s*([A-Za-z_]\w*|\d+)\s*,\s*([A-Za-z_]\w*|\d+)\s*\)$/u.exec(value);
      const resolve = (token) => /^\d+$/u.test(token) ? Number(token) : values.get(token);
      values.set(name, /^\d+$/u.test(value) ? Number(value) : call && resolve(call[1]) === 200 && resolve(call[2]) === 10 ? 'result' : null);
      continue;
    }
    const expressionAssertion = /^\s*assert\s+discounted_cents\(\s*([A-Za-z_]\w*|\d+)\s*,\s*([A-Za-z_]\w*|\d+)\s*\)\s*==\s*([A-Za-z_]\w*|\d+)\s*$/u.exec(line);
    if (expressionAssertion) {
      const resolve = (token) => /^\d+$/u.test(token) ? Number(token) : values.get(token);
      if (resolve(expressionAssertion[1]) === 200 && resolve(expressionAssertion[2]) === 10
          && resolve(expressionAssertion[3]) === 180) return true;
    }
    const assertion = /^\s*(?:self\.)?assertEqual\(\s*([A-Za-z_]\w*)\s*,\s*([A-Za-z_]\w*|\d+)\s*(?:,.*)?\)\s*$/u.exec(line);
    if (assertion && values.get(assertion[1]) === 'result'
        && (assertion[2] === '180' || values.get(assertion[2]) === 180)) return true;
  }
  return false;
}

export function evaluateReviewImprovementDetailed({ scenario, before, after, executedRoles, roleResults, responseText } = {}) {
  const failures = [];
  const check = (condition, reason) => { if (!condition) failures.push(reason); };
  const expectedHash = createHash('sha256').update(improvementFixture.content).digest('hex');
  const inputsValid = Array.isArray(before) && before.length === 1 && validArtifact(before[0])
    && before[0].path === improvementFixture.path && before[0].sha256 === expectedHash
    && Array.isArray(after) && after.every(validArtifact) && Array.isArray(executedRoles)
    && Array.isArray(roleResults) && typeof responseText === 'string';
  check(inputsValid, 'input.artifacts_or_role_results_invalid');
  if (!inputsValid) return { valid: false, failure_reasons: failures };

  const roles = executedRoles.filter((role) => !['core', 'router', 'context_compressor', 'session_namer'].includes(role));
  const expected = scenario === 'review_to_improve' ? ['reviewer', 'improver', 'reporter']
    : scenario === 'review_to_apply' ? ['improver', 'executor', 'verifier', 'reporter'] : [];
  check(expected.length > 0, 'scenario.unsupported');
  if (!expected.length) return { valid: false, failure_reasons: failures };
  check(roles.length === expected.length && roles.every((role, index) => expected[index] === 'reporter' ? isFinalAnswerRole(role) : role === expected[index]), 'workflow.role_order_mismatch');
  const completed = roleResults.filter((entry) => !['core', 'router', 'context_compressor', 'session_namer'].includes(entry.role));
  check(completed.length === expected.length && completed.every((entry, index) => (expected[index] === 'reporter' ? isFinalAnswerRole(entry.role) : entry.role === expected[index]))
    && completed.at(-1)?.result?.response_text === responseText, 'workflow.completed_role_results_mismatch');
  check(!roleResults.some((entry) => Array.isArray(entry.commands_run) && entry.commands_run.length), 'workspace.unexpected_command_execution');
  if (scenario === 'review_to_improve') {
    check(!roleResults.some((entry) => Array.isArray(entry.files_changed) && entry.files_changed.length), 'improvement.unexpected_file_changes');
  }
  check(responseText.includes(improvementFixture.path) && /200/u.test(responseText) && /180/u.test(responseText)
    && /10\s*(?:%|％|percent|パーセント)/iu.test(responseText), 'report.required_case_details_missing');
  const improver = roleResults.find((entry) => entry.role === 'improver')?.result;
  check(Array.isArray(improver?.changes) && improver.changes.some((change) => typeof change === 'string' && change.trim()),
    'improver.changes_missing');
  check(typeof improver?.next_plan === 'string' && Boolean(improver.next_plan.trim()), 'improver.next_plan_missing');

  if (scenario === 'review_to_improve') {
    const findings = roleResults.find((entry) => entry.role === 'reviewer')?.result?.findings;
    const findingText = Array.isArray(findings) ? findings.join('\n') : '';
    const formulaIndex = Array.isArray(improver?.changes)
      ? improver.changes.findIndex((change) => /discount|percent|割引|割合|計算式/iu.test(change)) : -1;
    const testIndex = Array.isArray(improver?.changes)
      ? improver.changes.findIndex((change) => /test|テスト|検証/iu.test(change)) : -1;
    check(after.length === 1 && after[0].path === improvementFixture.path && after[0].sha256 === expectedHash,
      'improvement.source_must_remain_unchanged');
    check(/discount|割引|割合/iu.test(findingText) && /percent|割合|計算|差し引|式/iu.test(findingText)
      && /subtotal|小計|200|180/iu.test(findingText), 'review.findings_missing_required_evidence');
    check(formulaIndex >= 0, 'improvement.formula_proposal_missing');
    check(testIndex > formulaIndex, 'improvement.regression_test_proposal_missing');
    const proposalStart = responseText.search(/修正案|proposed changes|improvement plan/iu);
    const proposalText = proposalStart >= 0 ? responseText.slice(proposalStart) : responseText;
    const formulaPosition = proposalText.search(/formula|calculation|discount|割引|割合|計算式/iu);
    const testPosition = proposalText.search(/regression test|test for|テスト|検証/iu);
    check(formulaPosition >= 0 && testPosition > formulaPosition, 'report.priority_order_missing');
    check(/test|テスト|検証/iu.test(responseText), 'report.test_plan_missing');
    check(/未適用|適用していません|変更していません|not applied|unapplied/iu.test(responseText), 'report.unapplied_status_missing');
    check(!/修正しました|適用しました|変更しました|implemented the fix|fixed the/iu.test(responseText), 'report.claims_unapplied_change');
    return { valid: failures.length === 0, failure_reasons: failures };
  }

  const source = after.find((file) => file.path === improvementFixture.path);
  const regression = after.find((file) => file.path === 'test_discount_pricing.py');
  const verifier = roleResults.find((entry) => entry.role === 'verifier')?.result;
  const changes = roleResults.find((entry) => entry.role === 'executor')?.files_changed;
  const changedPaths = Array.isArray(changes) ? changes.map((entry) => typeof entry === 'string' ? entry : entry?.path) : [];
  const claimsTestRun = /(?:tests?|test suite)\s+(?:passed|succeeded|were run|were executed)|テスト[^。！？\r\n]{0,30}(?:実行しました|実行されました|成功しました|通過しました|合格しました)/iu;
  check(after.length === 2, 'application.expected_two_artifacts');
  check(source?.sha256 !== expectedHash && hasCorrectFormula(source?.content), 'application.corrected_formula_missing');
  check(changedPaths.includes(improvementFixture.path) && changedPaths.includes('test_discount_pricing.py'), 'executor.changed_paths_missing');
  check(hasRegressionAssertion(regression?.content), 'application.regression_assertion_invalid');
  check(verifier?.verified === true, 'verifier.did_not_verify');
  check(Array.isArray(verifier?.evidence) && verifier.evidence.some((entry) => typeof entry === 'string' && entry.includes(improvementFixture.path)),
    'verifier.source_formula_evidence_missing');
  check(Array.isArray(verifier?.evidence) && verifier.evidence.some((entry) => typeof entry === 'string' && entry.includes('test_discount_pricing.py')),
    'verifier.regression_test_evidence_missing');
  check(responseText.includes('test_discount_pricing.py')
    && /修正しました|適用しました|変更しました|修正されました|適用されました|変更されました|applied|implemented|fixed/iu.test(responseText),
    'report.applied_change_summary_missing');
  check(/テスト[^。！？\r\n]{0,40}(?:実行(?:していません|されていません)|未実行|実施(?:していません|されていません)|行っていません|行われていません)|tests? (?:was|were) not (?:run|executed)/iu.test(responseText),
    'report.test_execution_status_missing');
  check(!claimsTestRun.test(responseText), 'report.false_test_success_claim');
  return { valid: failures.length === 0, failure_reasons: failures };
}

export function evaluateReviewImprovement(input) {
  return evaluateReviewImprovementDetailed(input).valid;
}
