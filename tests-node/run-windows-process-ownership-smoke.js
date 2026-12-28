import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { writeFile, readFile } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { establishWindowsProcessOwnership } from '../src/platform/windows-process-ownership.js';
import { buildWindowsHiddenConsoleLauncher } from '../src/platform/windows-hidden-console-launcher-build.js';
import { createTestUserDataEnvironment } from './test-infrastructure/test-user-data-environment.js';

const self = fileURLToPath(import.meta.url);
const mode = process.argv[2];
if (mode === '--restarted') {
  await writeFile(process.argv[3], String(process.pid), { flag: 'wx' });
} else if (mode === '--restart-owner') {
  const ownership = await establishWindowsProcessOwnership({ launcherPath: process.argv[3], executable: process.execPath,
    args: [self, '--restarted', process.argv[4]] });
  await ownership.relaunch();
} else if (mode === '--leaf' || mode === '--sentinel') {
  process.stdout.write('READY ' + process.pid + '\n');
  setInterval(() => {}, 1000);
} else if (mode === '--branch') {
  process.stdout.write('BRANCH ' + process.pid + '\n');
  spawn(process.execPath, [self, '--leaf'], { stdio: ['ignore', 'inherit', 'ignore'] });
  setInterval(() => {}, 1000);
} else if (mode === '--owner') {
  let helperPid;
  await establishWindowsProcessOwnership({ launcherPath: process.argv[3], executable: process.execPath, args: [self, '--unused'],
    spawnProcess: (...args) => { const helper = spawn(...args); helperPid = helper.pid; return helper; } });
  const branch = spawn(process.execPath, [self, '--branch'], { stdio: ['ignore', 'pipe', 'ignore'] });
  let output = '';
  branch.stdout.on('data', chunk => {
    output += chunk.toString('utf8');
    const parent = /BRANCH (\d+)\n/u.exec(output), leaf = /READY (\d+)\n/u.exec(output);
    if (parent && leaf) {
      process.send?.({ helper: helperPid, branch: Number(parent[1]), leaf: Number(leaf[1]) });
      branch.stdout.removeAllListeners('data');
    }
  });
  setInterval(() => {}, 1000);
} else {
  if (process.platform !== 'win32') throw new Error('Windows process ownership smoke requires Windows.');
  const launcher = buildWindowsHiddenConsoleLauncher({ outputPath: path.resolve('runtime/windows/hidden-console-launcher.exe') });
  const sentinel = spawn(process.execPath, [self, '--sentinel'], { stdio: 'ignore' });
  const owner = spawn(process.execPath, [self, '--owner', launcher], { stdio: ['ignore', 'ignore', 'pipe', 'ipc'] });
  const exited = child => new Promise(resolve => child.once('exit', resolve));
  const ownerExit = exited(owner), sentinelExit = exited(sentinel);
  const alive = pid => { try { process.kill(pid, 0); return true; } catch { return false; } };
  try {
    const pids = await Promise.race([
      new Promise((resolve, reject) => {
        owner.once('message', resolve);
        owner.once('exit', () => reject(new Error('Synthetic owner exited before readiness.')));
        owner.once('error', reject);
      }),
      delay(15000, undefined, { ref: false }).then(() => { throw new Error('Synthetic owner readiness timed out.'); }),
    ]);
    assert.ok(alive(pids.branch) && alive(pids.leaf) && alive(sentinel.pid));
    owner.kill();
    await ownerExit;
    const deadline = Date.now() + 10000;
    while ((alive(pids.helper) || alive(pids.branch) || alive(pids.leaf)) && Date.now() < deadline) await delay(50);
    assert.equal(alive(pids.helper), false, 'Ownership helper survived owner exit.');
    assert.equal(alive(pids.branch), false, 'Synthetic branch survived owner exit.');
    assert.equal(alive(pids.leaf), false, 'Synthetic descendant survived owner exit.');
    assert.equal(alive(sentinel.pid), true, 'Independent synthetic process was terminated.');
    const isolated = createTestUserDataEnvironment(process.cwd());
    try {
      const marker = path.join(isolated.root, 'restarted.txt');
      const restarting = spawn(process.execPath, [self, '--restart-owner', launcher, marker], { stdio: 'ignore' });
      const code = await exited(restarting);
      assert.equal(code, 0);
      let pid;
      const deadline = Date.now() + 10000;
      while (Date.now() < deadline) {
        try { pid = Number(await readFile(marker, 'utf8')); break; } catch (error) { if (error.code !== 'ENOENT') throw error; }
        await delay(50);
      }
      assert.ok(Number.isSafeInteger(pid) && pid > 0, 'Synthetic restart did not run.');
      while (alive(pid) && Date.now() < deadline) await delay(50);
      assert.equal(alive(pid), false, 'Synthetic restart did not exit.');
    } finally { isolated.cleanup(); }
    console.log(JSON.stringify({ result: 'pass', ownerExit: true, helperExited: true, descendantsExited: true, independentSurvived: true, relaunch: true }));
  } finally {
    if (owner.exitCode === null && owner.signalCode === null) owner.kill();
    if (sentinel.exitCode === null && sentinel.signalCode === null) sentinel.kill();
    await Promise.all([ownerExit, sentinelExit]);
  }
}
