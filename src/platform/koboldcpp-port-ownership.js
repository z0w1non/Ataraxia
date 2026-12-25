import { execFile } from 'node:child_process';
import { win32 as windowsPath } from 'node:path';
import process from 'node:process';

const connectedStates = new Set(['ESTABLISHED', 'TIME_WAIT', 'CLOSE_WAIT', 'FIN_WAIT_1', 'FIN_WAIT_2', 'CLOSING', 'LAST_ACK', 'CLOSED', 'SYN_SENT', 'SYN_RECEIVED']);

function decodeNetstat(output) {
  if (typeof output === 'string') return output;
  if (!Buffer.isBuffer(output)) return null;
  for (const encoding of ['utf-8', 'shift_jis']) {
    try { return new TextDecoder(encoding, { fatal: true }).decode(output); } catch { /* Try the Windows Japanese code page. */ }
  }
  return null;
}

function isEmptyConnectionListing(output) {
  const lines = output.split(/\r?\n/u).map(line => line.trim()).filter(Boolean);
  if (lines.length < 2) return false;
  const english = lines[0] === 'Active Connections' && /^Proto\s+Local Address\s+Foreign Address\s+State\s+PID$/u.test(lines[1]);
  const japanese = lines[0] === 'アクティブな接続' && /^プロトコル\s+ローカル アドレス\s+外部アドレス\s+状態\s+PID$/u.test(lines[1]);
  return (english || japanese) && lines.slice(2).every(line => /^UDP\s+\S+:\d+\s+\S+\s+\d+$/iu.test(line));
}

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
  if (!tcpRows) return isEmptyConnectionListing(output) ? 'unbound' : 'unknown';
  if (!listeners.length) return 'unbound';
  if (!Number.isSafeInteger(rootPid) || rootPid < 1) return 'foreign';
  return listeners.every((pid) => pid === rootPid) ? 'owned' : 'foreign';
}

// Windows 標準の netstat を固定引数で呼び出す。取得不能時は成功として扱わない。
export function createKoboldCppPortOwnershipInspector({ platform = process.platform, run = execFile,
  systemRoot = process.env.SystemRoot || process.env.WINDIR } = {}) {
  return async ({ port, pid, signal, ownsPid } = {}) => {
    if (!Number.isSafeInteger(port) || port < 1 || port > 65535
        || (pid !== undefined && (!Number.isSafeInteger(pid) || pid < 1))) throw new TypeError('Invalid port ownership request.');
    signal?.throwIfAborted();
    if (platform !== 'win32' || typeof systemRoot !== 'string' || !/^[A-Za-z]:[\\/]/u.test(systemRoot)) return 'unknown';
    try {
      const output = await new Promise((resolve, reject) => run(windowsPath.join(systemRoot, 'System32', 'netstat.exe'),
        ['-ano'], { windowsHide: true, encoding: 'buffer', timeout: 5000, maxBuffer: 8 * 1024 * 1024, signal },
        (error, stdout) => error ? reject(error) : resolve(stdout)));
      signal?.throwIfAborted();
      const listing = decodeNetstat(output);
      const direct = classifyKoboldCppPortOwnership(listing, port, pid);
      if (direct !== 'foreign' || pid === undefined || typeof ownsPid !== 'function' || typeof listing !== 'string') return direct;
      // すべての待受が同じ PID であり、その PID が起動時の Job に属することを確認する。
      const candidates = new Set();
      for (const line of listing.split(/\r?\n/u)) {
        const fields = line.trim().split(/\s+/u);
        if (fields[0]?.toUpperCase() !== 'TCP' || fields[3]?.toUpperCase() !== 'LISTENING' || !/^\d+$/u.test(fields[4] ?? '')) continue;
        const candidate = Number(fields[4]);
        if (classifyKoboldCppPortOwnership(listing, port, candidate) === 'owned') candidates.add(candidate);
      }
      if (candidates.size !== 1) return direct;
      const owned = await ownsPid([...candidates][0], signal);
      signal?.throwIfAborted();
      return owned ? 'owned' : direct;
    } catch {
      signal?.throwIfAborted();
      return 'unknown';
    }
  };
}
