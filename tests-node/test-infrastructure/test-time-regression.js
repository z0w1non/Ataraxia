const median = (values) => {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
};

export function parseTestProfiles(log) {
  const profiles = [];
  let context;
  for (const line of log.split(/\r?\n/u)) {
    if (line.startsWith('TEST_PROFILE_CONTEXT:')) {
      if (context) throw new Error('前の計測結果がありません。');
      context = JSON.parse(line.slice('TEST_PROFILE_CONTEXT:'.length));
    } else if (line.startsWith('TEST_FILE_TIMINGS:')) {
      if (!context) throw new Error('計測条件がありません。');
      const files = JSON.parse(line.slice('TEST_FILE_TIMINGS:'.length));
      if (!Array.isArray(files) || !files.length || files.some((entry) => typeof entry.file !== 'string'
          || !Number.isFinite(entry.elapsed_ms) || entry.elapsed_ms < 0 || typeof entry.passed !== 'boolean')
          || new Set(files.map(({ file }) => file)).size !== files.length) throw new Error('計測結果が不正です。');
      profiles.push({ context, files });
      context = null;
    }
  }
  if (context || !profiles.length) throw new Error('計測結果が不足しています。');
  return profiles;
}

export function compareTestProfiles(baseline, current, { minRuns = 3, minimumIncreaseMs = 100, ratio = 1.5 } = {}) {
  const hold = (reason) => ({ status: '保留', reason, regressions: [] });
  if (baseline.length < minRuns || current.length < minRuns) return hold('計測回数不足');
  const all = [...baseline, ...current];
  const context = JSON.stringify(all[0].context);
  const names = all[0].files.map(({ file }) => file).sort();
  if (all.some((profile) => JSON.stringify(profile.context) !== context
      || JSON.stringify(profile.files.map(({ file }) => file).sort()) !== JSON.stringify(names)
      || profile.files.some((entry) => !entry.passed))) return hold('条件・対象・成功状態が一致しません');
  const regressions = [];
  const beforeFiles = baseline.map((profile) => new Map(profile.files.map(({ file, elapsed_ms }) => [file, elapsed_ms])));
  const afterFiles = current.map((profile) => new Map(profile.files.map(({ file, elapsed_ms }) => [file, elapsed_ms])));
  for (const file of names) {
    const duration = (profiles) => median(profiles.map((profile) => profile.get(file)));
    const before = duration(beforeFiles);
    const after = duration(afterFiles);
    if (after - before >= minimumIncreaseMs && after >= before * ratio) {
      regressions.push({ file, before_ms: before, after_ms: after });
    }
  }
  return { status: regressions.length ? '増加' : '正常', regressions };
}
