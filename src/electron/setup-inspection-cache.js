// 表示用の前回結果。取得・実行時の検証や許可には使用しない。
export function createSetupInspectionCache(storage, now = Date.now) {
  const key = 'ataraxia.setup-inspection.v1';
  const lifetimes = { status: 5 * 60_000, quote: 24 * 60 * 60_000, revision: Infinity };
  let entries = {};
  try { entries = JSON.parse(storage?.getItem(key) ?? '{}') ?? {}; } catch { /* 保存領域が使えない場合はメモリを使う。 */ }
  const save = () => { try { storage?.setItem(key, JSON.stringify(entries)); } catch {} };
  const read = (kind, id) => {
    const entry = entries[kind + ':' + id];
    if (!entry || !Number.isFinite(entry.at) || entry.at > now()) return null;
    return { value: entry.value, fresh: now() - entry.at < lifetimes[kind] };
  };
  return {
    read,
    write(kind, id, value) { entries[kind + ':' + id] = { at: now(), value }; save(); },
    remove(kind, id) { delete entries[kind + ':' + id]; save(); },
    snapshot() { return read('status', 'inventory')?.value ?? null; },
  };
}
