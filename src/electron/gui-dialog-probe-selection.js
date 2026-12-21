// 実ツリーの代表検査でも、全ダイアログの名前と構造を先に確認する。
export function selectDialogAccessibilityProbes(records, mode = 'representative') {
  if (!['representative', 'full'].includes(mode) || !Array.isArray(records) || !records.length) {
    throw new TypeError('Invalid dialog accessibility probe mode or records.');
  }
  const ids = new Set();
  const signatures = new Set();
  const selected = [];
  for (const record of records) {
    if (typeof record?.id !== 'string' || !record.id || ids.has(record.id) || record.valid !== true
        || typeof record.signature !== 'string' || !record.signature) {
      throw new TypeError('Invalid dialog accessibility probe record.');
    }
    ids.add(record.id);
    if (mode === 'full' || record.confirmation === true || !signatures.has(record.signature)) selected.push(record.id);
    signatures.add(record.signature);
  }
  return selected;
}
