import { spawnSync } from 'node:child_process';
import { cp, lstat, mkdir, readFile, readdir, realpath, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { grantWindowsAppContainerAccess } from '../src/platform/electron-windows-sandbox-access.js';
import { createSmokeChildRunner } from './smoke-child-runner.js';
import { captureSystemLoadSnapshot } from '../scripts/development-work-measurement.js';
import { createTestUserDataEnvironment } from './test-infrastructure/test-user-data-environment.js';
import { systemBusyFraction } from './test-infrastructure/test-performance-observation.js';
import { assessReactMigration, createLegacySessionViewSource } from './test-infrastructure/react-migration-comparison.js';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);

async function verifySourceTree(target) {
  const info = await lstat(target);
  if (info.isSymbolicLink() || await realpath(target) !== target) throw new Error('比較元にリンクがあります。');
  if (info.isDirectory()) for (const name of await readdir(target)) await verifySourceTree(path.join(target, name));
  else if (!info.isFile()) throw new Error('比較元に通常ファイル以外があります。');
}

async function main() {
  const isolated = createTestUserDataEnvironment(repo);
  let unconfirmed = false;
  try {
    const appRoot = path.join(isolated.root, 'app');
    await mkdir(appRoot);
    for (const name of ['src', 'assets', 'locales', 'data/default-user', 'package.json']) {
      const source = path.join(repo, name);
      await verifySourceTree(source);
      const destination = path.join(appRoot, name);
      await mkdir(path.dirname(destination), { recursive: true });
      await cp(source, destination, { recursive: true, force: false, errorOnExist: true });
    }
    const config = JSON.parse(await readFile(path.join(repo, 'config.json'), 'utf8'));
    config.interface_language = 'Japanese';
    config.gui.theme = 'light';
    for (const key of ['model_directories', 'transcription_model_directories', 'embedding_model_directories']) {
      config.koboldcpp.paths[key] = [path.join(isolated.root, 'synthetic-models')];
    }
    await writeFile(path.join(appRoot, 'config.json'), JSON.stringify(config));
    const renderer = path.join(appRoot, 'src/electron/project-ui.js');
    const reactSource = await readFile(renderer, 'utf8');
    const legacySource = createLegacySessionViewSource(reactSource);
    if (process.platform === 'win32') grantWindowsAppContainerAccess({ directory: isolated.root, rights: 'M',
      run: (command, args) => spawnSync(command, args, { encoding: 'utf8', windowsHide: true }) });
    const samples = [];
    for (let round = 1; round <= 3; round++) {
      for (const mode of round % 2 ? ['legacy', 'react'] : ['react', 'legacy']) {
        await writeFile(renderer, mode === 'legacy' ? legacySource : reactSource);
        const run = mode + '-' + round;
        const runRoot = path.join(isolated.root, 'runs', run);
        await mkdir(path.join(runRoot, 'roaming'), { recursive: true });
        await mkdir(path.join(runRoot, 'local'));
        const before = captureSystemLoadSnapshot();
        let output = '', errors = '';
        const completion = await createSmokeChildRunner()(require('electron'), [path.join(repo, 'tests-node/react-migration-electron.cjs')], {
          cwd: appRoot, timeoutMs: 120000, label: 'React移行比較', stdio: 'pipe',
          env: { ...isolated.env, APPDATA: path.join(runRoot, 'roaming'), LOCALAPPDATA: path.join(runRoot, 'local'),
            ATARAXIA_REACT_BENCH_ROOT: isolated.root, ATARAXIA_REACT_BENCH_RUN: run },
          onSpawn(child) {
            child.stdout.setEncoding('utf8').on('data', (chunk) => { output = (output + chunk).slice(-65536); });
            child.stderr.setEncoding('utf8').on('data', (chunk) => { errors = (errors + chunk).slice(-4096); });
          },
        });
        if (completion.code === 125) unconfirmed = true;
        const busy = systemBusyFraction(before, captureSystemLoadSnapshot());
        const lines = output.split(/\r?\n/u).filter((line) => line.startsWith('REACT_MIGRATION_RESULT:'));
        if (completion.code !== 0 || lines.length !== 1) throw new Error('比較実行失敗 ' + completion.code + '\n' + errors);
        samples.push({ ...JSON.parse(lines[0].slice('REACT_MIGRATION_RESULT:'.length)), mode, round, busy, passed: true });
      }
    }
    console.log(JSON.stringify({ samples, assessment: assessReactMigration(samples) }, null, 2));
  } catch (error) {
    if (error.code === 'PROCESS_TREE_TERMINATION_UNCONFIRMED') unconfirmed = true;
    throw error;
  } finally {
    if (unconfirmed) console.error('終了未確認のため比較領域を保持します ' + isolated.root);
    else {
      try { isolated.cleanup(); }
      catch (error) { throw new Error('比較領域を清掃できません ' + isolated.root, { cause: error }); }
    }
  }
}

main().catch((error) => { console.error(error.message); process.exitCode = 1; });
