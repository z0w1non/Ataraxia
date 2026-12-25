import { execFile } from 'node:child_process';
import { win32 as windowsPath } from 'node:path';
import process from 'node:process';

const connectedStates = new Set(['ESTABLISHED', 'TIME_WAIT', 'CLOSE_WAIT', 'FIN_WAIT_1', 'FIN_WAIT_2', 'CLOSING', 'LAST_ACK', 'CLOSED', 'SYN_SENT', 'SYN_RECEIVED']);

// netstat の待受 PID だけを照合する。子孫や名前から所有権を推測しない。
export function classifyKoboldCppPortOwnership(output, port, rootPid) {
  if (typeof output !== 'string' || !Number.isSafeInteger(port) || port < 1 || port > 65535) return 'unknown';
  const listeners = [];
  let tcpRows = 0;
  for (const line of output.split(/\r?\n/u)) {
    if (!/^\s*TCP\s/iu.test(line)) continue;
    const fields = line.trim().split(/\s+/u);
    if (fields.length !== 5) return 'unknown';
    const [, address, , state, owner] = fields;
    const endpoint = /^(.*):(\d+)$/u.exec(address);
    if (!endpoint) return 'unknown';
    tcpRows++;
    if (Number(endpoint[2]) !== port || !['127.0.0.1', '0.0.0.0', '[::]'].includes(endpoint[1])) continue;
    if (connectedStates.has(state.toUpperCase())) continue;
    if (state.toUpperCase() !== 'LISTENING' || !/^\d+$/u.test(owner)) return 'unknown';
    const pid = Number(owner);
    if (!Number.isSafeInteger(pid) || pid < 1) return 'unknown';
    listeners.push(pid);
  }
  if (!tcpRows) return 'unknown';
  if (!listeners.length) return 'unbound';
  if (!Number.isSafeInteger(rootPid) || rootPid < 1) return 'foreign';
  return listeners.every((pid) => pid === rootPid) ? 'owned' : 'foreign';
}

// Windows 標準の netstat を固定引数で呼び出す。取得不能時は成功として扱わない。
export function createKoboldCppPortOwnershipInspector({ platform = process.platform, run = execFile,
  systemRoot = process.env.SystemRoot || process.env.WINDIR } = {}) {
  return async ({ port, pid, signal } = {}) => {
    if (!Number.isSafeInteger(port) || port < 1 || port > 65535
        || (pid !== undefined && (!Number.isSafeInteger(pid) || pid < 1))) throw new TypeError('Invalid port ownership request.');
    signal?.throwIfAborted();
    if (platform !== 'win32' || typeof systemRoot !== 'string' || !/^[A-Za-z]:[\\/]/u.test(systemRoot)) return 'unknown';
    try {
      const output = await new Promise((resolve, reject) => run(windowsPath.join(systemRoot, 'System32', 'netstat.exe'),
        ['-ano'], { windowsHide: true, timeout: 5000, maxBuffer: 8 * 1024 * 1024, signal },
        (error, stdout) => error ? reject(error) : resolve(stdout)));
      signal?.throwIfAborted();
      return classifyKoboldCppPortOwnership(output, port, pid);
    } catch {
      signal?.throwIfAborted();
      return 'unknown';
    }
  };
}
