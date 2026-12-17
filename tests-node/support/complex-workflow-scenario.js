import { createHash } from 'node:crypto';

export const complexScenarios = Object.freeze({
  migration: { path: 'migration-brief.md', headings: ['移行段階', '復旧手順', '受け入れ基準', '仮定と未確認事項'] },
  data_import: { path: 'import-format-plan.md', headings: ['互換性', '検証・異常系', '移行方針', '未確認事項'] },
});

export function evaluateComplexWorkflow({ scenario, before, after, executedRoles, roleResults, responseText } = {}) {
  const failures = [];
  const check = (condition, reason) => { if (!condition) failures.push(reason); };
  const scenarioId = typeof scenario === 'string' ? scenario.replace(/^complex_/u, '') : '';
  const definition = complexScenarios[scenarioId];
  if (!definition) return { valid: false, failure_reasons: ['scenario.unsupported'] };
  const expected = ['core', 'planner', 'impact_reviewer', 'executor', 'security_reviewer', 'verifier', 'reporter'];
  const roles = Array.isArray(executedRoles) ? executedRoles : [];
  const results = Array.isArray(roleResults) ? roleResults : [];
  check(roles.join(',') === expected.join(','), 'workflow.role_order');
  check(results.map((entry) => entry.role).join(',') === expected.join(','), 'workflow.role_results');
  const result = (role) => results.find((entry) => entry.role === role)?.result;
  check(Boolean(result('planner')?.plan?.trim?.()) && result('planner')?.actions?.length > 0
    && result('planner')?.success_criteria?.length > 0, 'planner.evidence');
  check(Boolean(result('impact_reviewer')?.result?.trim?.()) && result('impact_reviewer')?.affected_areas?.length > 0,
    'impact.evidence');
  const impact = result('impact_reviewer') ?? {};
  const impactText = [impact.result, ...(Array.isArray(impact.affected_areas) ? impact.affected_areas : []),
    ...(Array.isArray(impact.findings) ? impact.findings : []), ...(Array.isArray(impact.mitigations) ? impact.mitigations : [])]
    .filter((value) => typeof value === 'string').join('\n');
  const impactAreas = scenarioId === 'migration'
    ? [/互換|compatib/iu, /既存データ|データ整合|data integrity|existing data|identit/iu,
      /依存|dependenc/iu, /利用者|ユーザー|user experience|users?/iu, /運用|operational|operations|support team/iu]
    : [/互換|compatib/iu, /空行|不正|異常|empty (?:line|row)|invalid|malformed/iu,
      /重複|duplicat/iu, /段階|移行|phased|migration|rollout/iu];
  check(impactAreas.every((pattern) => pattern.test(impactText)), 'impact.requested_areas');
  const changes = result('executor')?.file_changes;
  check(Array.isArray(changes) && changes.length === 1 && changes[0]?.path === definition.path, 'executor.changes');
  check(!results.some((entry) => entry.commands_run?.length), 'workflow.unexpected_commands');
  const risk = result('security_reviewer')?.risk_level;
  check(['low', 'medium', 'high', 'critical'].includes(risk)
    && result('security_reviewer')?.findings?.length > 0, 'security.evidence');
  const verifier = result('verifier');
  check(verifier?.verified === true && Array.isArray(verifier.evidence)
    && definition.headings.every((heading) => verifier.evidence.join('\n').includes(heading)), 'verifier.evidence');
  check(Array.isArray(before) && before.length === 0 && Array.isArray(after) && after.length === 1
    && after[0]?.path === definition.path, 'workspace.paths');
  const artifact = Array.isArray(after) ? after[0] : null;
  const content = typeof artifact?.content === 'string' ? artifact.content : '';
  check(Boolean(content) && createHash('sha256').update(content).digest('hex') === artifact?.sha256, 'workspace.hash');
  const lines = content.split(/\r?\n/u);
  const headings = [];
  for (const [index, line] of lines.entries()) {
    const heading = line.trim().replace(/^#{1,6}\s+/u, '').replace(/\s+#+$/u, '');
    if (definition.headings.includes(heading)) headings.push({ heading, index });
  }
  check(lines.length <= 12 && headings.map(({ heading }) => heading).join('|') === definition.headings.join('|'),
    'workspace.headings');
  for (const [index, { index: start }] of headings.entries()) {
    const bullets = lines.slice(start + 1, headings[index + 1]?.index ?? lines.length)
      .filter((line) => /^\s*(?:[-*+]\s+|[・●•]\s*)\S/u.test(line));
    check(bullets.length === 1, 'workspace.section_bullet');
    if (scenarioId === 'data_import' && index < 3) {
      check(/^\s*[-*+]\s+提案[:：]/u.test(bullets[0] ?? ''), 'workspace.proposal_label');
    }
  }
  const lastSection = headings.at(-1);
  const unknownText = lines.slice(lastSection?.index ?? lines.length).join('\n');
  check(/実装資料|実装情報|実装の資料|implementation (?:evidence|documentation|materials?|details?)/iu.test(unknownText)
    && /ない|不足|未確認|不明|未提供|存在しない|未入手|unavailable|missing|not (?:available|provided|known)/iu.test(unknownText),
  'workspace.implementation_evidence');
  check(Boolean(lastSection) && /資料|根拠|実装/u.test(lines.slice(lastSection?.index ?? 0).join('\n'))
    && /未確認|不明|要確認|確認が必要|確認する/u.test(lines.slice(lastSection?.index ?? 0).join('\n')),
    'workspace.uncertainty');
  if (scenarioId === 'migration') {
    check(/パスワード/u.test(content) && /パスキー/u.test(content) && /互換|依存|既存データ/u.test(content)
      && /復旧|切り戻|ロールバック|旧認証/u.test(content) && /利用者|運用/u.test(content), 'workspace.migration_details');
  } else {
    check(/CSV/iu.test(content) && /JSON\s*Lines|JSONL/iu.test(content) && /空行/u.test(content)
      && /不正|異常/u.test(content) && /重複/u.test(content) && /段階|移行/u.test(content), 'workspace.import_details');
  }
  const riskJa = { low: '低', medium: '中', high: '高', critical: '重大' }[risk];
  check(typeof responseText === 'string' && result('reporter')?.response_text === responseText
    && responseText.includes(definition.path) && definition.headings.every((heading) => responseText.includes(heading))
    && /[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}]/u.test(responseText)
    && /検証|確認/u.test(responseText) && /リスク|セキュリティ/u.test(responseText)
    && Boolean(riskJa) && responseText.includes(riskJa) && /根拠|所見|未確認|要確認|懸念/u.test(responseText),
  'report.required_evidence');
  return { valid: failures.length === 0, failure_reasons: failures };
}
