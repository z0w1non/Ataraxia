import { readFileSync } from 'node:fs';
import process from 'node:process';

// Linuxのゾンビは実行を終了しているが、回収されるまで kill(pid, 0) が成功する。
export function isRunningProcess(pid, { platform = process.platform, kill = process.kill.bind(process),
  readStat = (id) => readFileSync('/proc/' + id + '/stat', 'utf8') } = {}) {
  if (!Number.isSafeInteger(pid) || pid < 1) return false;
  try { kill(pid, 0); }
  catch (error) { return error?.code !== 'ESRCH'; }
  if (platform === 'linux') {
    try {
      const stat = readStat(pid);
      const end = stat.lastIndexOf(')');
      if (end >= 0 && /^\s+[ZX](?:\s|$)/u.test(stat.slice(end + 1))) return false;
    } catch { /* 状態を確認できない場合は稼働中として扱う。 */ }
  }
  return true;
}
