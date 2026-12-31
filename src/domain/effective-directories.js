// 標準探索先を設定値に書き込まず、OS のパス規則で重複を除く。
export function effectiveDirectories(standard, configured, pathApi) {
  const result = [];
  for (const directory of [...standard, ...configured]) {
    if (typeof directory !== 'string' || !pathApi.isAbsolute(directory)) continue;
    const resolved = pathApi.resolve(directory);
    if (!result.some(other => pathApi.relative(other, resolved) === '')) result.push(resolved);
  }
  return result;
}
