// モデルの提案は保存権限を持たない。公開済みの参照情報だけから確認用の差分を作る。
const invalid = () => Object.assign(new TypeError('Invalid configuration change proposal.'), { code: 'CONFIGURATION_PROPOSAL_INVALID' });
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);

export function isConfigurationChangeValueAllowed(reference, value) {
  const current = reference.current, limits = reference.constraints ?? {};
  if (typeof current === 'boolean') return typeof value === 'boolean';
  if (typeof current === 'string') return Array.isArray(limits.allowed) && limits.allowed.includes(value);
  if (typeof current !== 'number' || !Number.isFinite(value)
      || (Number.isFinite(limits.minimum) && value < limits.minimum)
      || (Number.isFinite(limits.maximum) && value > limits.maximum)) return false;
  if (Number.isFinite(limits.step) && limits.step > 0) {
    const steps = (value - (limits.minimum ?? 0)) / limits.step;
    if (Math.abs(steps - Math.round(steps)) > 1e-6) return false;
  }
  return true;
}

export function createConfigurationChangeReportSchema(schema, references) {
  const result = structuredClone(schema);
  if (!references?.length) return result;
  result.properties.configuration_changes = { type: 'string' };
  result.required = [...new Set([...result.required, 'configuration_changes'])];
  return result;
}

export function readConfigurationChangeProposal(json, references) {
  if (json === undefined || !references?.length) return null;
  if (typeof json !== 'string' || json.length > 16384) throw invalid();
  let proposal;
  try { proposal = JSON.parse(json); } catch { throw invalid(); }
  if (!record(proposal) || Object.keys(proposal).some(key => key !== 'changes')
      || !Array.isArray(proposal.changes) || proposal.changes.length > 8) throw invalid();
  const seen = new Set();
  const changes = proposal.changes.map(change => {
    if (!record(change) || Object.keys(change).some(key => !['path', 'value', 'reason'].includes(key))
        || typeof change.path !== 'string' || seen.has(change.path)
        || typeof change.reason !== 'string' || !change.reason.trim() || change.reason.length > 512) throw invalid();
    seen.add(change.path);
    const reference = references.find(entry => entry.path === change.path && entry.editable === true);
    if (!reference || !Object.hasOwn(reference, 'current')) throw invalid();
    const current = reference.current, value = change.value;
    if (!isConfigurationChangeValueAllowed(reference, value)) throw invalid();
    if (same(current, value)) throw invalid();
    return { path: change.path, current, value, reason: change.reason.trim(), label: reference.label,
      default: reference.default, appliesAt: reference.appliesAt };
  });
  return changes.length ? { changes } : null;
}
