import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { lstat, mkdir, readFile, readdir, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildWindowsHiddenConsoleLauncher } from '../src/platform/windows-hidden-console-launcher-build.js';
import { createWindowsHiddenConsoleSpawn } from '../src/platform/windows-hidden-console-spawn.js';
import { createKoboldCppProcessPort } from '../src/platform/koboldcpp-process-port.js';

if (process.platform !== 'win32') throw new Error('Windows is required.');
const root = path.join(await realpath(tmpdir()), 'ataraxia-console-smoke-' + randomUUID());
const token = randomUUID();
await mkdir(root);
await writeFile(path.join(root, '.owner'), token, { flag: 'wx' });
try {
  const launcher = buildWindowsHiddenConsoleLauncher({ outputPath: path.join(root, 'launcher.exe') });
  const compiler = path.join(process.env.WINDIR, 'Microsoft.NET', 'Framework64', 'v4.0.30319', 'csc.exe');
  const probe = path.join(root, 'probe.exe');
  const result = spawnSync(compiler, ['/nologo', '/target:exe', '/out:' + probe,
    fileURLToPath(new URL('./fixtures/windows/ConsoleVisibilityProbe.cs', import.meta.url))],
  { windowsHide: true, shell: false, encoding: 'utf8' });
  if (result.status !== 0) throw new Error('Console probe compilation failed.');
  const child = createWindowsHiddenConsoleSpawn({ launcherPath: launcher, spawnProcess: spawn })(probe,
    ['a b "quoted" \\'], { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
  let stdout = '', stderr = '';
  child.stdout.on('data', (chunk) => { stdout += chunk; });
  child.stderr.on('data', (chunk) => { stderr += chunk; });
  const code = await new Promise((resolve, reject) => { child.once('error', reject); child.once('close', resolve); });
  assert.equal(code, 7);
  assert.equal((stdout.match(/console=True,visible=False/gu) ?? []).length, 2, stdout);
  assert.ok(stdout.includes('argument=a b "quoted" \\'), stdout);
  assert.ok(stderr.includes('probe-stderr'));
  // 実ランチャーの Win32 エラーが診断 Port まで届くことを確認する。
  const port = createKoboldCppProcessPort({
    spawnImpl: createWindowsHiddenConsoleSpawn({ launcherPath: launcher, spawnProcess: spawn }),
  });
  const missing = await port.startProcess({ executablePath: path.join(root, 'missing.exe'), args: [], cwd: root });
  await new Promise((resolve, reject) => { missing.raw.once('close', resolve); missing.raw.once('error', reject); });
  assert.deepEqual(missing.getStartupDiagnostics(), { reason: 'executable_missing', exitCode: 1 });
  if (process.argv.includes('--compare-direct')) {
    const direct = spawn(probe, ['synthetic'], { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    let directOutput = '';
    direct.stdout.on('data', (chunk) => { directOutput += chunk; });
    direct.stderr.resume();
    await new Promise((resolve, reject) => { direct.once('error', reject); direct.once('close', resolve); });
    console.log('Direct launch console states: ' + JSON.stringify(directOutput.match(/console=\w+,visible=\w+/gu)));
  }
  console.log('Windows hidden console smoke passed.');
} finally {
  const entries = await readdir(root, { withFileTypes: true });
  if (await realpath(root) !== root || await readFile(path.join(root, '.owner'), 'utf8') !== token
      || entries.some((entry) => !entry.isFile() || entry.isSymbolicLink())) throw new Error('Cleanup ownership mismatch.');
  for (const entry of entries) {
    const info = await lstat(path.join(root, entry.name));
    if (info.nlink !== 1 || info.isSymbolicLink()) throw new Error('Cleanup refused a linked file.');
  }
  await rm(root, { recursive: true });
}
