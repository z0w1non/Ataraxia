const diagnosticLogFallback = 'logs/ataraxia-startup.jsonl';

export function formatSnapshotCapacityFailure(error) {
  if (typeof error?.message !== 'string') return null;
  const lines = error.message.split('\n');
  const logPath = lines.find((line) => line.endsWith('ataraxia-startup.jsonl')) ?? diagnosticLogFallback;
  const logFailure = lines.includes('DIAGNOSTIC_LOG_WRITE_FAILED') ? ' 診断ログの書き込みにも失敗しました。' : '';
  if (lines.includes('SNAPSHOT_DISK_SPACE_INSUFFICIENT')) {
    return `保存先の空き容量が不足しているため、Workflowを開始できませんでした。診断ログ: ${logPath}${logFailure}`;
  }
  if (lines.includes('SNAPSHOT_CAPACITY_CHECK_FAILED')) {
    return `保存先の空き容量を確認できず、Workflowを開始できませんでした。診断ログ: ${logPath}${logFailure}`;
  }
  return null;
}
