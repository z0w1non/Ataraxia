import { execFile } from 'node:child_process';
import { win32 as windowsPath } from 'node:path';
import process from 'node:process';

// PID の親子関係は生成時刻も照合し、再利用された PID を所有とみなさない。
export function classifyKoboldCppPortOwnership({ listeners, processes }, rootPid) {
  if (!Array.isArray(listeners) || !Array.isArray(processes)
      || listeners.some((pid) => !Number.isSafeInteger(pid) || pid < 1)) return 'unknown';
  if (!listeners.length) return 'unbound';
  if (!Number.isSafeInteger(rootPid) || rootPid < 1) return 'foreign';
  const byId = new Map(processes.map((item) => [item?.pid, item]));
  const root = byId.get(rootPid);
  if (!root || !Number.isFinite(Date.parse(root.created))) return 'unknown';
  function belongsToRoot(pid) {
    const seen = new Set();
    while (!seen.has(pid)) {
      if (pid === rootPid) return true;
      seen.add(pid);
      const child = byId.get(pid), parent = byId.get(child?.parentPid);
      if (!child || !parent || !Number.isFinite(Date.parse(child.created)) || !Number.isFinite(Date.parse(parent.created))
          || Date.parse(parent.created) > Date.parse(child.created)) return false;
      pid = child.parentPid;
    }
    return false;
  }
  return listeners.every(belongsToRoot) ? 'owned' : 'foreign';
}

// Windows の待受所有者を OS から取得する。取得不能時は成功として扱わない。
export function createKoboldCppPortOwnershipInspector({ platform = process.platform, run = execFile,
  systemRoot = process.env.SystemRoot || process.env.WINDIR } = {}) {
  return async ({ port, pid, signal } = {}) => {
    if (!Number.isSafeInteger(port) || port < 1 || port > 65535
        || (pid !== undefined && (!Number.isSafeInteger(pid) || pid < 1))) throw new TypeError('Invalid port ownership request.');
    signal?.throwIfAborted();
    if (platform !== 'win32' || typeof systemRoot !== 'string' || !windowsPath.isAbsolute(systemRoot)) return 'unknown';
    const script = [
      "$ErrorActionPreference = 'Stop'",
      `$owners = @(Get-NetTCPConnection -ErrorAction Stop | Where-Object { $_.State -eq 'Listen' -and $_.LocalPort -eq ${port} -and $_.LocalAddress -in @('127.0.0.1','0.0.0.0','::') } | ForEach-Object { [int]$_.OwningProcess })`,
      `$rows = @(); if ($owners.Count -gt 0 -and ${pid === undefined ? '$false' : '$true'}) { $rows = @(Get-CimInstance Win32_Process -ErrorAction Stop | ForEach-Object { @{ pid = [int]$_.ProcessId; parentPid = [int]$_.ParentProcessId; created = if ($_.CreationDate) { $_.CreationDate.ToUniversalTime().ToString('o') } else { '' } } }) }`,
      '@{ listeners = $owners; processes = $rows } | ConvertTo-Json -Compress -Depth 4',
    ].join('; ');
    try {
      const output = await new Promise((resolve, reject) => run(windowsPath.join(systemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe'),
        ['-NoProfile', '-NonInteractive', '-Command', script], { windowsHide: true, timeout: 5000, maxBuffer: 8 * 1024 * 1024, signal },
        (error, stdout) => error ? reject(error) : resolve(stdout)));
      signal?.throwIfAborted();
      return classifyKoboldCppPortOwnership(JSON.parse(output), pid);
    } catch {
      signal?.throwIfAborted();
      return 'unknown';
    }
  };
}
