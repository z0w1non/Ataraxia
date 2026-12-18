import { randomUUID } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { lstat, mkdir, readFile, readdir, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { grantWindowsAppContainerAccess } from '../src/platform/electron-windows-sandbox-access.js';
import { createProcessTreeTerminator } from '../src/platform/process-tree-termination.js';
import { verifyNativeConfirmationEvidence, verifyNativePickerEvidence } from './native-picker-evidence.js';
import { createSmokeChildRunner } from './smoke-child-runner.js';

if (process.platform !== 'win32') throw new Error('Native picker smoke requires Windows.');
const confirmation = process.argv.includes('--confirmation');
const require = createRequire(import.meta.url);
const repository = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tempRoot = await realpath(tmpdir());
const owner = randomUUID().replaceAll('-', '');
const target = path.join(tempRoot, `ataraxia-native-picker-${owner}`);
const marker = path.join(target, '.ataraxia-test-owner');
const fixture = path.join(target, 'synthetic.json');
const content = '{"synthetic":true}';
const events = [];
let child;
let actionError;
let failure;
let diagnostics = '';

async function rejectLinkedEntries(directory) {
  for (const entry of await readdir(directory)) {
    const entryPath = path.join(directory, entry);
    const info = await lstat(entryPath);
    if (info.isSymbolicLink()) throw new Error(`Linked entry prevents cleanup: ${entryPath}`);
    if (info.isDirectory()) await rejectLinkedEntries(entryPath);
  }
}

try {
  await mkdir(target);
  await writeFile(marker, owner, { flag: 'wx' });
  await mkdir(path.join(target, 'user-data'));
  await writeFile(fixture, content, { flag: 'wx' });
  await writeFile(path.join(target, 'synthetic.png'), Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aX9kAAAAASUVORK5CYII=', 'base64'), { flag: 'wx' });
  await mkdir(path.join(target, 'library', 'sample'), { recursive: true });
  await writeFile(path.join(target, 'library', 'sample', 'system.md'), 'Synthetic prompt', { flag: 'wx' });
  await writeFile(path.join(target, 'package.json'), JSON.stringify({ name: 'ataraxia-native-picker-smoke', main: 'main.cjs' }), { flag: 'wx' });
  const probeUrl = pathToFileURL(path.join(repository, 'tests-node', 'native-picker-probe.js')).href;
  await writeFile(path.join(target, 'main.cjs'), `import(${JSON.stringify(probeUrl)}).catch(error => {
    console.error(error); require('electron').app.exit(1);
  });\n`, { flag: 'wx' });
  const runAcl = (command, args) => spawnSync(command, args, { encoding: 'utf8', windowsHide: true });
  grantWindowsAppContainerAccess({ platform: 'win32', directory: target, rights: 'RX', run: runAcl });
  grantWindowsAppContainerAccess({ platform: 'win32', directory: path.join(target, 'user-data'), rights: 'M', run: runAcl });
  const runChild = createSmokeChildRunner();
  const result = await runChild(require('electron'), [target, '--ataraxia-native-picker-probe'], {
    cwd: repository, label: 'Windows native picker smoke', timeoutMs: 75000,
    env: { ...process.env, ATARAXIA_NATIVE_PICKER_ROOT: target, ATARAXIA_NATIVE_CONFIRMATION: confirmation ? '1' : '0' },
    stdio: ['ignore', 'pipe', 'pipe'],
    onSpawn(processHandle) {
      child = processHandle;
      const lines = createInterface({ input: child.stdout });
      const capture = (chunk) => { if (diagnostics.length < 4096) diagnostics += chunk.toString().slice(0, 4096 - diagnostics.length); };
      child.stderr.on('data', capture);
      lines.on('line', (line) => {
        if (!line.startsWith('ATARAXIA_PICKER:')) { capture(line + '\n'); return; }
        try {
          const event = JSON.parse(line.slice('ATARAXIA_PICKER:'.length));
          if (event.pid !== child.pid) throw new Error('Unexpected picker process.');
          if (event.event === 'open-confirmation' || event.event.startsWith('open-background-')
              || ['open-select', 'open-cancel', 'open-directory-select', 'open-directory-cancel'].includes(event.event)) {
            const action = event.event === 'open-confirmation' ? ({ discard: 'Select', close: 'Close', escape: 'Escape', default: 'Default', cancel: 'Cancel' }[event.action])
              : event.event.endsWith('select') ? 'Select' : 'Cancel';
            const picker = event.event.startsWith('open-background-') ? (event.event.includes('directory') ? 'BackgroundDirectory' : 'BackgroundFile')
              : event.event === 'open-confirmation' ? (event.locale === 'en' ? 'ConfirmationEn' : 'ConfirmationJa')
              : event.event.includes('directory') ? 'Directory' : 'File';
            const actionResult = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-STA', '-File',
              path.join(repository, 'scripts', 'Invoke-NativePickerSmokeAction.ps1'),
              '-TargetProcessId', String(child.pid), '-Action', action, '-Picker', picker, '-FixturePath', fixture],
            { encoding: 'utf8', windowsHide: true, timeout: 20000 });
            if (actionResult.status !== 0) throw new Error(`Native picker ${action} failed: ${actionResult.stderr || actionResult.error?.message || actionResult.status}`);
          } else events.push(event);
        } catch (error) {
          actionError = error;
          createProcessTreeTerminator()(child).catch((stopError) => {
            actionError = new AggregateError([error, stopError], 'Native picker process termination failed.');
          });
        }
      });
    },
  });
  if (actionError) throw actionError;
  if (result.code !== 0 || result.timedOut
      || !(confirmation ? verifyNativeConfirmationEvidence(events) : verifyNativePickerEvidence(events, content))) {
    throw new Error(`Native picker evidence failed: exit=${result.code}, timeout=${result.timedOut}, events=${JSON.stringify(events)}, diagnostics=${diagnostics}`);
  }
} catch (error) { failure = error; }

try {
  const actual = await realpath(target);
  const info = await lstat(target);
  if (path.relative(await realpath(tmpdir()), actual) !== path.basename(target)
      || !info.isDirectory() || info.isSymbolicLink() || await readFile(marker, 'utf8') !== owner
      || (child && child.exitCode === null && child.signalCode === null)) {
    throw new Error('Native picker fixture cleanup ownership or process-exit check failed.');
  }
  await rejectLinkedEntries(actual);
  await rm(actual, { recursive: true });
} catch (error) {
  failure = new AggregateError([failure, error].filter(Boolean), `Native picker cleanup failed; retained: ${target}`);
}
if (failure) throw failure;
console.log(confirmation ? 'NATIVE_CONFIRMATION_SMOKE: cancellation and discard verified; owned fixture removed.'
  : 'NATIVE_PICKER_SMOKE: file and directory selection and cancellation verified; owned fixture removed.');
