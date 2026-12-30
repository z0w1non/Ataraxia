// 複数の独立した設計案から、既存の案をそのまま選ぶ。
export function selectCoreConsensus(candidates) {
  const valid = candidates.filter(candidate => Array.isArray(candidate?.workflow?.roles)
    && Array.isArray(candidate.clarification_questions));
  if (!valid.length) throw new TypeError('No valid Core candidates.');
  const sequence = candidate => [candidate.clarification_questions.length ? 'clarify' : 'answer',
    ...candidate.workflow.roles.map(role => role.role)];
  const distance = (left, right) => {
    let row = Array.from({ length: right.length + 1 }, (_, index) => index);
    for (let i = 0; i < left.length; i++) {
      const next = [i + 1];
      for (let j = 0; j < right.length; j++) next.push(Math.min(next[j] + 1, row[j + 1] + 1,
        row[j] + (left[i] === right[j] ? 0 : 1)));
      row = next;
    }
    return row[right.length];
  };
  const sequences = valid.map(sequence);
  const costs = sequences.map(left => sequences.reduce((sum, right) => sum + distance(left, right), 0));
  return valid[costs.indexOf(Math.min(...costs))];
}
