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
