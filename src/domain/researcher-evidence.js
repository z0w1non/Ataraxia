function reject(code, message) { throw Object.assign(new Error(message), { code }); }

export function assertResearcherEvidence(output, goal = '') {
  const findings = Array.isArray(output?.findings) ? output.findings.filter((value) => typeof value === 'string' && value.trim()) : [];
  if (!findings.length) reject('RESEARCHER_FINDINGS_REQUIRED', 'Researcher must provide at least one concrete finding.');
  const normalized = findings.map((value) => value.trim().replace(/\s+/gu, ' ').toLowerCase());
  if (new Set(normalized).size !== normalized.length) {
    reject('RESEARCHER_DUPLICATE_FINDING', 'Remove repeated findings and keep each finding distinct.');
  }
  return true;
}
