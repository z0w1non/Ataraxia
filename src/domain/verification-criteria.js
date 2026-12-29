// 内容の妥当性は検証ロールが依頼と照合する。ここでは構造だけを検査する。
export function hasEvaluationText(item, text) {
  return typeof item === 'string' && typeof text === 'string' && text.trim().length >= 8;
}

// 評価項目の追加要件は依頼の構造化された解釈から取得する。
export function requiresFailureHandling(item, interpretation) {
  return Array.isArray(interpretation?.failure_handling_items) && interpretation.failure_handling_items.includes(item);
}

// 成果物に対応付ける対象は、明示された単純な評価対象の列挙に限定する。
export function getRequestedEvaluationItems(task) {
  return Array.isArray(task?.interpretation?.evaluation_items) ? [...task.interpretation.evaluation_items] : [];
}

export function getVerificationCriteria(history, task) {
  const requestCriteria = () => {
    const interpreted = task?.interpretation?.criteria;
    const descriptions = Array.isArray(interpreted) && interpreted.length ? interpreted
      : [task?.goal, ...(Array.isArray(task?.constraints) ? task.constraints : [])].filter(value => typeof value === 'string' && value.trim());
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
    const detail = match[2].trim();
    // 明示的な未確認表示は証拠として数えない。自由記述の真偽はここでは判断しない。
    const absent = !detail || /^(?:not (?:checked|verified|tested|assessed|satisfied)|unverified|unknown|failed|n\/a|未確認|未検証|未実施|不明|不合格|未達)(?:[。.!！]?\s*$|[:：]\s*|\s+because\b)/iu.test(detail);
    counts.set(match[1], prior === undefined ? (absent ? 0 : 1) : 2);
  }
  const expected = new Set(criteria.map(({ id }) => id));
  return [...criteria.filter(({ id }) => counts.get(id) !== 1).map(({ id }) => id),
    ...[...counts.keys()].filter((id) => !expected.has(id)), ...(invalid ? ['invalid-evidence'] : [])];
}
