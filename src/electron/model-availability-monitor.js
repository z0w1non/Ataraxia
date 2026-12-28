// 接続確認を直列化し、古い接続先の結果が新しい状態を上書きしないようにする。
export function createModelAvailabilityMonitor({ check, onChange, onChecked = () => {}, schedule = setTimeout, cancel = clearTimeout, intervalMs = 10000 }) {
  let revision = 0, timer, disposed = false, available = false;
  const publish = value => { if (value !== available) { available = value; onChange(value); } };
  async function refresh(invalidate = false) {
    if (disposed) return;
    const current = ++revision;
    cancel(timer);
    if (invalidate) publish(false);
    let result = false;
    try { result = await check() === true; } catch { /* 接続失敗は未接続として扱う。 */ }
    if (disposed || revision !== current) return;
    publish(result);
    onChecked(result);
    timer = schedule(() => { void refresh(); }, intervalMs);
  }
  return { refresh, dispose() { disposed = true; ++revision; cancel(timer); } };
}

// 同じ未接続状態を画面更新や定期確認のたびに通知しない。
export function createModelUnavailableNotice(notify) {
  let notified = false;
  return ({ available, relevant, checked }) => {
    const show = checked && relevant && !available;
    if (show && !notified) notify();
    notified = show;
  };
}
