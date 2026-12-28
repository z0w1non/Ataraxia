import { spawn } from 'node:child_process';
import process from 'node:process';
import { win32 } from 'node:path';

// 所有者をジョブに登録する補助プロセスは、その所有者のジョブの外で待機する。
export function establishWindowsProcessOwnership({ launcherPath, ownerPid = process.pid, executable = process.execPath,
  args = process.argv.slice(1), spawnProcess = spawn } = {}) {
  if (typeof launcherPath !== 'string' || !win32.isAbsolute(launcherPath) || typeof executable !== 'string'
      || !win32.isAbsolute(executable) || !/\.exe$/iu.test(executable) || !Array.isArray(args)
      || args.some(arg => typeof arg !== 'string' || arg.includes('\0'))
      || !Number.isSafeInteger(ownerPid) || ownerPid < 1 || ownerPid > 0xffffffff || typeof spawnProcess !== 'function') {
    throw new TypeError('Windows process ownership requires a launcher and owner.');
  }
  return new Promise((resolve, reject) => {
    const helper = spawnProcess(launcherPath, ['--ataraxia-own-process', String(ownerPid), executable, ...args], {
      // 補助は所有者の終了後もジョブを閉じ、必要なら再起動する。
      detached: true, windowsHide: true, shell: false, stdio: ['pipe', 'pipe', 'ignore'],
    });
    let output = '';
    const fail = () => reject(Object.assign(new Error('Windows process ownership could not be established.'), {
      code: 'PROCESS_OWNERSHIP_UNAVAILABLE',
    }));
    helper.once('error', fail);
    helper.once('exit', fail);
    helper.stdout.on('data', chunk => {
      output += chunk.toString('ascii');
      if (output.length > 128 || (output.includes('\n') && !/^ATARAXIA_OWNER_READY\r?\n$/u.test(output))) {
        fail(); return;
      }
      if (output.includes('\n')) {
        helper.removeListener('exit', fail);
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
