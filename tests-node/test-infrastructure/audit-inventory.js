// 監査の一回の実行中だけ一覧を共有し、追跡状態とパス境界を維持する。
export function createAuditInventory(readFiles) {
  const snapshots = new Map();
  return ({ trackedOnly = false, prefixes = [] } = {}) => {
    const includeUntracked = !trackedOnly;
    if (!snapshots.has(includeUntracked)) snapshots.set(includeUntracked, [...readFiles(includeUntracked)]);
    return snapshots.get(includeUntracked).filter((file) => !prefixes.length
      || prefixes.some((prefix) => file === prefix || file.startsWith(prefix + '/')));
  };
}

// 読取失敗も含め、一つの監査時点の結果だけを共有する。
export function createAuditSourceReader(readSource) {
  const sources = new Map();
  return (file) => {
    if (!sources.has(file)) sources.set(file, Promise.resolve().then(() => readSource(file)));
    return sources.get(file);
  };
}
