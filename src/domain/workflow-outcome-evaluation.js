const record = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const validPath = (value) => typeof value === 'string' && value.length > 0 && !value.includes('\\')
  && !value.includes(':') && value.split('/').every((part) => part && part !== '.' && part !== '..');
const validId = (value) => typeof value === 'string' && /^[a-z][a-z0-9_-]{0,63}$/u.test(value);
const strings = (value) => value === undefined || (Array.isArray(value)
  && value.every((item) => typeof item === 'string' && item.length > 0));

// 採点票と観測済みの全ファイル内容を照合する。報告文は採点の根拠に使わない。
export function evaluateWorkflowOutcome(rubric, evidence = {}) {
  if (!record(rubric) || !validId(rubric.id) || !Array.isArray(rubric.allowed_changes)
      || !rubric.allowed_changes.every(validPath) || !Array.isArray(rubric.conditions) || !rubric.conditions.length
      || rubric.conditions.some((condition) => !record(condition) || !validId(condition.id) || !validPath(condition.path)
        || !strings(condition.contains) || !strings(condition.excludes)
        || (condition.exists !== undefined && typeof condition.exists !== 'boolean')
        || (condition.before_exists !== undefined && typeof condition.before_exists !== 'boolean')
        || (condition.changed !== undefined && typeof condition.changed !== 'boolean')
        || (condition.unchanged !== undefined && typeof condition.unchanged !== 'boolean')
        || !(condition.contains?.length || condition.excludes?.length || condition.exists !== undefined
          || condition.before_exists !== undefined || condition.changed !== undefined || condition.unchanged === true))
      || new Set(rubric.conditions.map(({ id }) => id)).size !== rubric.conditions.length) {
    throw new TypeError('Invalid workflow outcome rubric.');
  }
  const snapshot = (value) => record(value) && Object.entries(value).every(([path, content]) =>
    validPath(path) && typeof content === 'string');
  if (!snapshot(evidence.before) || !snapshot(evidence.after)) {
    return { rubric_id: rubric.id, status: 'missing_evidence', passed: false, claim_mismatch: null,
      failed_conditions: [], disallowed_changes: [] };
  }
  const { before, after } = evidence;
  const has = (files, path) => Object.hasOwn(files, path);
  const paths = [...new Set([...Object.keys(before), ...Object.keys(after)])];
  const changed = paths.filter((path) => has(before, path) !== has(after, path) || before[path] !== after[path]);
  const disallowed = changed.filter((path) => !rubric.allowed_changes.includes(path)).sort();
  const failed = rubric.conditions.filter((condition) => {
    const exists = has(after, condition.path);
    const existed = has(before, condition.path);
    const content = exists ? after[condition.path] : '';
    const changed = existed !== exists || (existed && before[condition.path] !== content);
    return (condition.exists !== undefined && condition.exists !== exists)
      || (condition.before_exists !== undefined && condition.before_exists !== existed)
      || (condition.changed !== undefined && condition.changed !== changed)
      || (condition.unchanged === true && (!has(before, condition.path) || !exists || before[condition.path] !== content))
      || ((condition.contains?.length || condition.excludes?.length) && !exists)
      || condition.contains?.some((text) => !content.includes(text))
      || condition.excludes?.some((text) => content.includes(text));
  }).map(({ id }) => id);
  const passed = failed.length === 0 && disallowed.length === 0;
  return { rubric_id: rubric.id, status: passed ? 'passed' : 'failed', passed,
    claim_mismatch: typeof evidence.reportedComplete === 'boolean' ? evidence.reportedComplete !== passed : null,
    failed_conditions: failed, disallowed_changes: disallowed };
}
