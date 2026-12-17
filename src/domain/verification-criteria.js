// A plan supplements the request; it cannot remove the request or explicit constraints.
function requestStatements(value) {
  if (typeof value !== 'string') return [];
  const statements = [];
  const closing = [];
  const pairs = { '「': '」', '『': '』', '“': '”', '"': '"', '`': '`' };
  let start = 0;
  const append = (end) => {
    const statement = value.slice(start, end).trim();
    if (statement) statements.push(statement);
  };
  for (let index = 0; index < value.length; index += 1) {
    const character = value[index];
    if (closing.length === 0 && (index === 0 || value[index - 1] === '\n')) {
      const bullet = /^[\t ]*(?:[-*+] |\d+[.)] )/u.exec(value.slice(index));
      if (bullet) {
        append(index);
        index += bullet[0].length - 1;
        start = index + 1;
        continue;
      }
    }
    if (closing.at(-1) === character) closing.pop();
    else if (Object.hasOwn(pairs, character)) closing.push(pairs[character]);
    const englishEnd = /[.!?]/u.test(character) && /\s/u.test(value[index + 1] ?? '')
      && /^\s+[A-Z「『"`]/u.test(value.slice(index + 1))
      && !/\b(?:Mr|Mrs|Ms|Dr|Prof|e\.g|i\.e|vs|etc)\.$/iu.test(value.slice(start, index + 1));
    if ((character === '。' || englishEnd) && closing.length === 0) {
      append(index + 1);
      start = index + 1;
    }
  }
  append(value.length);
  return statements;
}

export function getVerificationCriteria(history, task) {
  const requestCriteria = () => {
    const descriptions = [task?.goal, ...(Array.isArray(task?.constraints) ? task.constraints : [])]
      .flatMap(requestStatements);
    return descriptions.map((description, index) => ({ id: `request-criterion-${index + 1}`, description }));
  };
  if (!Array.isArray(history)) return requestCriteria();
  for (let index = history.length - 1; index >= 0; index -= 1) {
    const entry = history[index];
    if (entry?.status !== 'complete') continue;
    if (entry.role === 'core') return requestCriteria();
    if (entry.role !== 'planner') continue;
    const criteria = entry.result?.success_criteria;
    if (!Array.isArray(criteria) || criteria.some((item) => typeof item !== 'string' || !item.trim())) {
      throw Object.assign(new TypeError('Planner success criteria are invalid.'), { code: 'PLAN_CRITERIA_INVALID' });
    }
    return [...criteria.map((description, position) => ({ id: `plan-criterion-${position + 1}`, description: description.trim() })),
      ...requestCriteria()];
  }
  return requestCriteria();
}

// This checks evidence coverage and identity; the Verifier still evaluates its meaning.
export function checkVerificationEvidence(criteria, evidence) {
  if (!Array.isArray(criteria) || !Array.isArray(evidence)) throw new TypeError('Criteria and evidence must be arrays.');
  const counts = new Map();
  let invalid = false;
  for (const entry of evidence) {
    if (typeof entry !== 'string') { invalid = true; continue; }
    const match = /^\[((?:plan|request)-criterion-\d+)\]\s*(.*)$/su.exec(entry.trim());
    if (!match) { invalid = true; continue; }
    const prior = counts.get(match[1]);
    counts.set(match[1], prior === undefined ? (match[2].trim() ? 1 : 0) : 2);
  }
  const expected = new Set(criteria.map(({ id }) => id));
  return [...criteria.filter(({ id }) => counts.get(id) !== 1).map(({ id }) => id),
    ...[...counts.keys()].filter((id) => !expected.has(id)), ...(invalid ? ['invalid-evidence'] : [])];
}
