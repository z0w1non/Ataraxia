import { spawnSync } from 'node:child_process';
import electronPath from 'electron';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { rolldown } from 'rolldown';
import { grantWindowsAppContainerAccess } from '../../src/platform/electron-windows-sandbox-access.js';
import { createSmokeChildRunner } from '../../tests-node/smoke-child-runner.js';
import { createTestUserDataEnvironment } from '../../tests-node/test-infrastructure/test-user-data-environment.js';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const isolated = createTestUserDataEnvironment(repo);
let unconfirmed = false;
try {
  const html = await readFile(path.join(repo, 'src/electron/index.html'), 'utf8');
  const csp = /<meta http-equiv="Content-Security-Policy"[^>]+>/u.exec(html)?.[0];
  if (!csp) throw new Error('現行CSPを取得できません。');
  for (const variant of ['native', 'mantine']) {
    const directory = path.join(isolated.root, variant);
    await mkdir(directory);
    const bundle = await rolldown({ input: path.join(repo, `scripts/trials/ui-${variant}-renderer.js`),
      platform: 'browser', onwarn(warning, handler) { if (warning.code !== 'MODULE_LEVEL_DIRECTIVE') handler(warning); },
      transform: { define: { 'process.env.NODE_ENV': "'production'" } } });
    try { await bundle.write({ file: path.join(directory, 'renderer.js'), format: 'iife', minify: true }); }
    finally { await bundle.close(); }
    await writeFile(path.join(directory, 'styles.css'), await readFile(path.join(repo, 'src/electron/styles.css')));
    if (variant === 'mantine') await writeFile(path.join(directory, 'mantine.css'),
      await readFile(path.join(repo, 'node_modules/@mantine/core/styles.css')));
    await writeFile(path.join(directory, 'index.html'), `<!doctype html><html><head><meta charset="UTF-8">${csp}<link rel="stylesheet" href="./styles.css">`
      + (variant === 'mantine' ? '<link rel="stylesheet" href="./mantine.css">' : '')
      + '</head><body><main id="root"></main><script src="./renderer.js"></script></body></html>');
  }
  if (process.platform === 'win32') grantWindowsAppContainerAccess({ directory: isolated.root, rights: 'M',
    run: (command, args) => spawnSync(command, args, { encoding: 'utf8', windowsHide: true }) });
  let output = '', errors = '';
  const result = await createSmokeChildRunner()(electronPath, [path.join(repo, 'scripts/trials/ui-trial-electron.cjs')], {
    cwd: repo, timeoutMs: 120000, label: '共通部品の表示比較', stdio: 'pipe',
    env: { ...isolated.env, ATARAXIA_UI_TRIAL_ROOT: isolated.root },
    onSpawn(child) {
      child.stdout.setEncoding('utf8').on('data', (chunk) => { output = (output + chunk).slice(-65536); });
      child.stderr.setEncoding('utf8').on('data', (chunk) => { errors = (errors + chunk).slice(-4096); });
    },
  });
  if (result.code === 125) unconfirmed = true;
  const line = output.split(/\r?\n/u).find((entry) => entry.startsWith('UI_TRIAL_RESULT:'));
  if (result.code !== 0 || !line) throw new Error('表示比較が失敗しました。終了コード ' + result.code + '\n' + errors);
  console.log(JSON.stringify(JSON.parse(line.slice('UI_TRIAL_RESULT:'.length)), null, 2));
} catch (error) {
  if (error.code === 'PROCESS_TREE_TERMINATION_UNCONFIRMED') unconfirmed = true;
  throw error;
} finally {
  if (unconfirmed) console.error('終了未確認のため保持します ' + isolated.root);
  else isolated.cleanup();
}
