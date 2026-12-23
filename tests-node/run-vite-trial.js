import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cp, mkdir, readFile, realpath, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { setTimeout as observeFor } from 'node:timers/promises';
import { grantWindowsAppContainerAccess } from '../src/platform/electron-windows-sandbox-access.js';
import { createSmokeChildRunner } from './smoke-child-runner.js';
import { createTestUserDataEnvironment } from './test-infrastructure/test-user-data-environment.js';
import { systemBusyFraction } from './test-infrastructure/test-performance-observation.js';
import { captureSystemLoadSnapshot } from '../scripts/development-work-measurement.js';
import { assessViteTrial } from '../scripts/evaluate-vite-trial.js';
import { createViteTrialDocument } from '../scripts/vite-trial-config.js';
import { createViteTrialSchedule, parseViteTrialResult } from '../scripts/vite-trial-protocol.js';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const renderer = `import { connectExpandedComposer } from './expanded-composer.js';
const byId = (id) => document.getElementById(id);
if (!globalThis.__trialConnected) {
  byId('conversation-request').disabled = false;
  const entry = document.createElement('li');
  entry.textContent = '合成会話';
  byId('conversation-entries').append(entry);
  connectExpandedComposer({ draft: byId('conversation-request'), expandButton: byId('expand-composer'),
    dialog: byId('expanded-composer-dialog'), editor: byId('expanded-composer-editor'),
    closeButton: byId('expanded-composer-close') });
  globalThis.__trialConnected = true;
}
globalThis.__trialRevision = 0;
if (import.meta.hot) import.meta.hot.accept();
`;

async function createScreen(root) {
  const screen = path.join(root, 'screen');
  await mkdir(screen);
  const html = createViteTrialDocument(await readFile(path.join(repo, 'src/electron/index.html'), 'utf8'));
  const css = (await readFile(path.join(repo, 'src/electron/styles.css'), 'utf8'))
    .replaceAll('../../assets/', './assets/') + '\n:root { --ataraxia-trial-revision: 0; }\n';
  const files = [['index.html', html], ['styles.css', css], ['trial-renderer.js', renderer]];
  for (const name of ['expanded-composer.js', 'dialog-focus-return.js']) {
    files.push([name, await readFile(path.join(repo, 'src/electron', name), 'utf8')]);
  }
  const assets = [...new Set([...css.matchAll(/\.\/assets\/([a-z-]+)\/([a-z0-9_-]+\.svg)/gu)]
    .map((match) => 'assets/' + match[1] + '/' + match[2]))];
  for (const name of assets) {
    const target = path.join(screen, name);
    await mkdir(path.dirname(target), { recursive: true });
    const bytes = await readFile(path.join(repo, name));
    await writeFile(target, bytes);
    files.push([name, bytes]);
  }
  const hash = createHash('sha256');
  for (const [name, bytes] of [...files].sort(([a], [b]) => a.localeCompare(b))) {
    hash.update(JSON.stringify([name, Buffer.byteLength(bytes)])).update(bytes);
  }
  for (const [name, bytes] of files.slice(0, 5)) await writeFile(path.join(screen, name), bytes);
  await writeFile(path.join(root, 'outside-sentinel.txt'), '合成境界確認');
  return { screen, hash: hash.digest('hex') };
}

// 観測窓はCPU累積値の差を得るために使用する。
async function observeAmbient() {
  const before = captureSystemLoadSnapshot();
  await observeFor(250);
  return systemBusyFraction(before, captureSystemLoadSnapshot());
}

async function main() {
  const supplied = process.argv[2];
  if (!supplied || !path.isAbsolute(supplied)) throw new Error('取得済み試験領域の絶対パスを指定してください。');
  const dependencyRoot = await realpath(supplied);
  const cacheRoot = await realpath(path.join(repo, 'node_modules/.cache'));
  const match = /^ataraxia-ui-trial-([a-f0-9-]{36})$/u.exec(path.basename(dependencyRoot));
  if (!match || path.dirname(dependencyRoot) !== cacheRoot
      || (await readFile(path.join(dependencyRoot, '.ataraxia-trial-owner'), 'utf8')).trim() !== match[1]) {
    throw new Error('取得済み試験領域の所有権を確認できません。');
  }
  const dependencyRequire = createRequire(path.join(dependencyRoot, 'package.json'));
  const viteEntry = pathToFileURL(dependencyRequire.resolve('vite')).href;
  const versions = [dependencyRequire('vite/package.json').version, process.versions.node];
  const isolated = createTestUserDataEnvironment(repo);
  let unconfirmed = false;
  try {
    const { hash } = await createScreen(isolated.root);
    const conditions = createHash('sha256').update(JSON.stringify([hash, versions, process.platform, process.arch,
      'electron-hidden-sequential-v1'])).digest('hex');
    if (process.platform === 'win32') {
      grantWindowsAppContainerAccess({ directory: isolated.root, rights: 'M',
        run: (command, args) => spawnSync(command, args, { encoding: 'utf8', windowsHide: true }) });
    }
    const trials = [];
    const allGates = { offline_start: true, communication_restricted: true, public_scope_restricted: true };
    for (const { round, mode } of createViteTrialSchedule()) {
      await createScreenReset(isolated.root);
      const baseline = await observeAmbient();
      const workStart = captureSystemLoadSnapshot();
      let output = '', errors = '';
      const run = await createSmokeChildRunner()(require('electron'), [path.join(repo, 'tests-node/vite-trial-electron.cjs')], {
        cwd: repo, timeoutMs: 120000, label: 'Vite表示比較', stdio: 'pipe',
        env: { ...isolated.env, ATARAXIA_TRIAL_ROOT: isolated.root, ATARAXIA_TRIAL_MODE: mode,
          ATARAXIA_TRIAL_VITE: viteEntry, ATARAXIA_TRIAL_ROUND: String(round) },
        onSpawn(child) {
          child.stdout.setEncoding('utf8').on('data', (chunk) => { output = (output + chunk).slice(-65536); });
          child.stderr.setEncoding('utf8').on('data', (chunk) => { errors = (errors + chunk).slice(-4096); });
        },
      });
      if (run.code === 125) unconfirmed = true;
      const workEnd = captureSystemLoadSnapshot();
      const post = await observeAmbient();
      if (run.code !== 0) throw new Error('表示比較が失敗しました。終了コード ' + run.code + '\n' + errors);
      const { gates, ...measurements } = parseViteTrialResult(output);
      for (const key of Object.keys(allGates)) allGates[key] &&= gates[key];
      trials.push({ round, mode, conditions_sha256: conditions, ...measurements, passed: true,
        baseline_busy_fraction: baseline, system_busy_fraction: systemBusyFraction(workStart, workEnd),
        post_busy_fraction: post });
    }
    console.log(JSON.stringify({ trials, gates: allGates, assessment: assessViteTrial({ trials, gates: allGates }) }, null, 2));
  } catch (error) {
    if (error.code === 'PROCESS_TREE_TERMINATION_UNCONFIRMED') unconfirmed = true;
    throw error;
  } finally {
    if (unconfirmed) console.error('子プロセス終了未確認のため保持します ' + isolated.root);
    else {
      try { isolated.cleanup(); }
      catch (error) { throw new Error('試験領域を清掃できません ' + isolated.root, { cause: error }); }
    }
  }
}

async function createScreenReset(root) {
  const screen = path.join(root, 'screen');
  try {
    await mkdir(screen);
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
    await writeFile(path.join(screen, 'styles.css'), (await readFile(path.join(repo, 'src/electron/styles.css'), 'utf8'))
      .replaceAll('../../assets/', './assets/') + '\n:root { --ataraxia-trial-revision: 0; }\n');
    await writeFile(path.join(screen, 'trial-renderer.js'), renderer);
  }
}

main().catch((error) => { console.error(error.message); process.exitCode = 1; });
