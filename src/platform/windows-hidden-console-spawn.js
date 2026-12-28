import { execFile, spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import process from 'node:process';
import { createNodePathAdapter } from './node-path-adapter.js';

const win32 = createNodePathAdapter({ platform: 'win32' }).pathApi;

export function createWindowsHiddenConsoleSpawn({ launcherPath, spawnProcess = spawn, reportChildPid = false, checkJobMember = execFile, ownerPid = process.pid } = {}) {
  if (typeof launcherPath !== 'string' || !win32.isAbsolute(launcherPath) || typeof spawnProcess !== 'function') {
    throw new TypeError('An absolute Windows hidden-console launcher path is required.');
  }
  if (!Number.isSafeInteger(ownerPid) || ownerPid < 1 || ownerPid > 0xffffffff) throw new TypeError('Invalid owner process ID.');
  return (executable, args, options) => {
    if (typeof executable !== 'string' || !win32.isAbsolute(executable) || !Array.isArray(args)) {
      throw new TypeError('An absolute executable path and argument array are required.');
    }
    const jobId = reportChildPid ? randomUUID() : null;
    const child = spawnProcess(launcherPath, [...(reportChildPid ? ['--ataraxia-report-child-pid', '--ataraxia-job-id', jobId] : []),
      '--ataraxia-owner-pid', String(ownerPid), executable, ...args],
      { ...options, shell: false, windowsHide: true });
    if (reportChildPid) {
      // 一式実行ファイルが起動した子孫も、起動時の Job に属する場合だけ許可する。
      child.ataraxiaOwnsPid = (pid, signal) => {
        if (!Number.isSafeInteger(pid) || pid < 1) return Promise.resolve(false);
        return new Promise(resolve => checkJobMember(launcherPath, ['--ataraxia-check-job-member', jobId, String(pid)],
          { windowsHide: true, timeout: 5000, signal }, error => resolve(!error)));
      };
      child.ataraxiaListenerPid = new Promise((resolve) => {
        let first = '';
        const finish = (pid) => { child.stderr?.removeListener('data', receive); resolve(pid); };
        const receive = (chunk) => {
          first += Buffer.from(chunk).toString('ascii').slice(0, 128);
          if (!first.includes('\n') && first.length < 128) return;
          const match = /^ATARAXIA_CHILD_PID:([1-9]\d{0,9})\r?\n/u.exec(first);
          const pid = match ? Number(match[1]) : null;
          finish(Number.isSafeInteger(pid) && pid !== child.pid ? pid : null);
        };
        if (!child.stderr) { resolve(null); return; }
        child.stderr.on('data', receive);
        child.once('exit', () => finish(null));
        child.once('error', () => finish(null));
      });
    }
    return child;
  };
}
