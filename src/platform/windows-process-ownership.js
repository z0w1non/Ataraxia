import { spawn } from 'node:child_process';
import process from 'node:process';
import { win32 } from 'node:path';

const ownershipStartupTimeoutMs = 20_000;

// 所有者をジョブに登録する補助プロセスは、その所有者のジョブの外で待機する。
export function establishWindowsProcessOwnership({ launcherPath, ownerPid = process.pid, executable = process.execPath,
  args = process.argv.slice(1), spawnProcess = spawn, startupTimeoutMs = ownershipStartupTimeoutMs } = {}) {
  if (typeof launcherPath !== 'string' || !win32.isAbsolute(launcherPath) || typeof executable !== 'string'
      || !win32.isAbsolute(executable) || !/\.exe$/iu.test(executable) || !Array.isArray(args)
      || args.some(arg => typeof arg !== 'string' || arg.includes('\0'))
      || !Number.isSafeInteger(ownerPid) || ownerPid < 1 || ownerPid > 0xffffffff || typeof spawnProcess !== 'function'
      || !Number.isSafeInteger(startupTimeoutMs) || startupTimeoutMs < 1 || startupTimeoutMs > 120_000) {
    throw new TypeError('Windows process ownership requires a launcher and owner.');
  }
  return new Promise((resolve, reject) => {
    const helper = spawnProcess(launcherPath, ['--ataraxia-own-process', String(ownerPid), executable, ...args], {
      // 補助は所有者の終了後もジョブを閉じ、必要なら再起動する。
      detached: true, windowsHide: true, shell: false, stdio: ['pipe', 'pipe', 'ignore'],
    });
    let output = '', settled = false;
    const fail = (terminate = false) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      // 起動した補助だけを回収する。ジョブ登録済みなら所有者も終了する。
      if (terminate) helper.kill?.();
      reject(Object.assign(new Error('Windows process ownership could not be established.'), {
        code: 'PROCESS_OWNERSHIP_UNAVAILABLE',
      }));
    };
    const timer = setTimeout(() => fail(true), startupTimeoutMs);
    helper.once('error', () => fail());
    helper.once('exit', () => fail());
    helper.stdin?.on?.('error', () => {});
    helper.stdout.on('data', chunk => {
      if (settled) return;
      output += chunk.toString('ascii');
      if (output.length > 128 || (output.includes('\n') && !/^ATARAXIA_OWNER_READY\r?\n$/u.test(output))) {
        fail(true); return;
      }
      if (output.includes('\n')) {
        settled = true;
        clearTimeout(timer);
        helper.stdout.destroy();
        helper.stdin.unref?.();
        helper.unref();
        resolve(Object.freeze({ relaunch: () => new Promise((done, rejectWrite) => {
          helper.stdin.write('RELAUNCH\n', error => error ? rejectWrite(error) : done());
        }) }));
      }
    });
  });
}
