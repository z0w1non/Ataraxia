// モデルの提案は保存権限を持たない。公開済みの参照情報だけから確認用の差分を作る。
const invalid = () => Object.assign(new TypeError('Invalid configuration change proposal.'), { code: 'CONFIGURATION_PROPOSAL_INVALID' });
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);

// 外部接続、権限、起動設定は専用画面でのみ確定できる。
export function isConversationConfigurationPath(path) {
  return typeof path === 'string' && !/^(?:integrations|agent_harness|role_contracts)(?:\.|$)/u.test(path)
    && !/(?:^|\.)(?:startup_parameters|api_key|password|secret|credentials?)(?:\.|$)/iu.test(path);
}

// 自動適用の対象は表示・操作に限り、入力全体が直接の変更指示の場合だけ認識する。
const explicitDisplayPaths = new Set(['gui.theme', 'gui.density', 'gui.font_family', 'gui.font_scale', 'gui.auto_scroll', 'gui.reduce_motion']);
export function parseExplicitDisplaySettingRequest(input) {
  if (typeof input !== 'string' || input.length > 256) return null;
  const text = input.trim();
  const match = /^設定\s+([a-z_.]+)\s+を\s*(.+?)\s*に変更して(?:ください)?[。！!]?$/u.exec(text)
    ?? /^set\s+([a-z_.]+)\s+to\s+(.+)$/iu.exec(text);
  if (!match || !explicitDisplayPaths.has(match[1])) return null;
  try {
    const value = JSON.parse(match[2]);
    if (!['string', 'number', 'boolean'].includes(typeof value)) return null;
    return { path: match[1], value };
  } catch { return null; }
}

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
        || !isConversationConfigurationPath(change.path) || seen.has(change.path)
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
