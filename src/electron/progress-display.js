// 合計が確定している場合だけ百分率を返す。
export function progressPercent(current, total, complete = false) {
  if (!Number.isFinite(current) || !Number.isFinite(total) || total <= 0) return null;
  return complete ? 100 : Math.min(99, Math.max(0, Math.floor(current * 100 / total)));
}

export function updateProgressDisplay(meter, amount, current, total) {
  const percent = progressPercent(current, total);
  if (meter) {
    meter.hidden = percent === null;
    meter.max = 100;
    if (percent !== null) meter.value = percent;
  }
  if (amount) {
    amount.hidden = percent === null;
    amount.textContent = percent === null ? '' : percent + '%';
  }
  return percent;
}
