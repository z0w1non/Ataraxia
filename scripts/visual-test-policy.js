// ホストのローカル時刻で判定する。平日は月曜から金曜までとする。
export const visualTestNames = Object.freeze([
  'smoke:electron', 'smoke:electron-runtime', 'smoke:packaged-electron',
  'integration:native-picker', 'integration:native-confirmation',
]);

export function selectVisualTestExecution(name, policy, now = new Date()) {
  if (!visualTestNames.includes(name)) throw new TypeError('可視テストの入口が不正です。');
  if (typeof policy?.enabled !== 'boolean' || !(now instanceof Date) || !Number.isFinite(now.getTime())) {
    throw new TypeError('可視テスト方針または時刻が不正です。');
  }
  if (!policy.enabled) return 'host';
  const weekday = now.getDay() >= 1 && now.getDay() <= 5;
  const hour = now.getHours();
  if (!weekday) return hour < 7 ? 'host' : 'sandbox';
  return (hour >= 7 && hour < 9) || hour >= 19 ? 'sandbox' : 'host';
}
