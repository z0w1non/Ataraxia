export function createViteTrialSchedule(rounds = 3) {
  if (!Number.isSafeInteger(rounds) || rounds < 3 || rounds > 20) throw new RangeError('比較回数が不正です。');
  return Array.from({ length: rounds }, (_, index) => {
    const modes = index % 2 ? ['vite', 'current'] : ['current', 'vite'];
    return modes.map((mode) => ({ round: index + 1, mode }));
  }).flat();
}

export function parseViteTrialResult(output) {
  const prefix = 'VITE_TRIAL_RESULT:';
  const lines = output.split(/\r?\n/u).filter((line) => line.startsWith(prefix));
  if (lines.length !== 1) throw new Error('測定結果が欠落または重複しています。');
  const result = JSON.parse(lines[0].slice(prefix.length));
  if (['startup_ms', 'css_update_ms', 'js_update_ms', 'build_ms'].some((key) =>
    !Number.isFinite(result[key]) || result[key] <= 0)
      || ['offline_start', 'communication_restricted', 'public_scope_restricted'].some((key) =>
        typeof result.gates?.[key] !== 'boolean')) throw new Error('測定結果が不正です。');
  return result;
}
