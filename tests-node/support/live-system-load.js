// OS全体の累積CPU時間から区間の参考値を求める。外部処理への帰属はできない。
export function summarizeLiveSystemLoad(before, after) {
  const valid = (sample) => sample && Number.isSafeInteger(sample.cpu_count) && sample.cpu_count > 0
    && Number.isSafeInteger(sample.idle) && sample.idle >= 0 && Number.isSafeInteger(sample.total)
    && sample.total >= sample.idle;
  if (!valid(before) || !valid(after) || before.cpu_count !== after.cpu_count) return null;
  const total = after.total - before.total, idle = after.idle - before.idle;
  if (total <= 0 || idle < 0 || idle > total) return null;
  return { cpu_count: before.cpu_count, busy_fraction: (total - idle) / total, scope: 'system-wide' };
}
