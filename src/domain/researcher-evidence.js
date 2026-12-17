function reject(code, message) { throw Object.assign(new Error(message), { code }); }

export function assertResearcherEvidence(output, goal = '') {
  const findings = Array.isArray(output?.findings) ? output.findings.filter((value) => typeof value === 'string' && value.trim()) : [];
  if (!findings.length) reject('RESEARCHER_FINDINGS_REQUIRED', 'Researcher must provide at least one concrete finding.');
  const normalized = findings.map((value) => value.trim().replace(/\s+/gu, ' ').toLowerCase());
  if (new Set(normalized).size !== normalized.length) {
    reject('RESEARCHER_DUPLICATE_FINDING', 'Remove repeated findings and keep each finding distinct.');
  }
  const asksAboutRoles = /\b(?:roles?|workflow|agent)\b|ロール|役割|ワークフロー|エージェント/iu.test(goal);
  const meta = /^(?:the user is asking\b|the user(?:'s)? (?:query|question) (?:is )?(?:asking|requesting)|the query is a .{0,140}\bquestion\b|the answer is (?:a|the) (?:mathematical )?fact\b|this question is .{0,140}\b(?:role|workflow|implementation)\b|(?:the )?(?:researcher|planner|reviewer|executor|verifier) role is (?:the )?(?:most appropriate|best suited)|ユーザー(?:の\s*質問|は).{0,140}(?:説明|回答|調査|事実).{0,100}(?:求め|質問|依頼)|この\s*質問は.{0,180}(?:調査|researcher|役割|ロール))/iu;
  if (!asksAboutRoles && normalized.every((value) => meta.test(value))) {
    reject('RESEARCHER_SUMMARY_ONLY', 'Answer the request with concrete findings instead of classifying or summarizing it.');
  }
  return true;
}
