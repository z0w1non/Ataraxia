// ロック中はホストで実行し、状態を取得できない場合は可視操作の干渉を避ける。
export const visualTestNames = Object.freeze([
  'smoke:electron', 'smoke:electron-runtime', 'smoke:packaged-electron',
  'integration:native-picker', 'integration:native-confirmation',
]);

export function selectVisualTestExecution(name, policy, lockState = 'unknown') {
  if (!visualTestNames.includes(name)) throw new TypeError('可視テストの入口が不正です。');
  if (typeof policy?.enabled !== 'boolean' || !['locked', 'unlocked', 'unknown'].includes(lockState)) {
    throw new TypeError('可視テスト方針またはロック状態が不正です。');
  }
  if (!policy.enabled) return 'host';
  return lockState === 'locked' ? 'host' : 'sandbox';
}

export function parseWindowsSessionLockState(output) {
  const value = typeof output === 'string' ? output.trim() : '';
  return ['locked', 'unlocked'].includes(value) ? value : 'unknown';
}
