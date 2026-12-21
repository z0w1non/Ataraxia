import { readConfigurationSection } from '../configuration-fixture.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const repositoryRoot = new URL('../../', import.meta.url);
const legacyRuntimeReference = /\b(?:powershell(?:\.exe)?|pwsh(?:\.exe)?|PresentationFramework|WindowsBase)\b|System\.Windows\.Presentation/iu;

async function listRuntimeFiles(directoryUrl) {
  const entries = await readdir(directoryUrl, { withFileTypes: true });
  const nested = await Promise.all(entries.map(async (entry) => {
    const entryUrl = new URL(`${entry.name}${entry.isDirectory() ? '/' : ''}`, directoryUrl);
    if (entry.isDirectory()) return listRuntimeFiles(entryUrl);
    return /\.(?:cjs|js|json|mjs)$/iu.test(entry.name) ? [entryUrl] : [];
  }));
  return nested.flat();
}

test('Node/Electron製品入口とJavaScript実装にPowerShell/WPF実行依存を持ち込まない', async () => {
  const packageJson = JSON.parse(await readFile(new URL('package.json', repositoryRoot), 'utf8'));
  const runtimeFiles = await Promise.all(['src/', 'scripts/'].map((directory) =>
    listRuntimeFiles(new URL(directory, repositoryRoot))));
  const violations = [];

  for (const fileUrl of runtimeFiles.flat()) {
    const source = await readFile(fileUrl, 'utf8');
    // Windows Sandbox の起動専用コマンドだけはゲストの bootstrap に使用する。
    const auditedSource = fileUrl.href === new URL('scripts/run-gui-sandbox.js', repositoryRoot).href
      ? source.replace('// Windows PowerShell 5.1 は BOM のない UTF-8 を既定のコードページで読む。', '')
        .replace(/cmd\.exe \/c powershell\.exe -NoProfile -ExecutionPolicy Bypass -File C:\\\\AtaraxiaInput\\\\bootstrap\.ps1 > C:\\\\AtaraxiaOutput\\\\bootstrap\.log 2>&1/u, '')
        .replace("spawnSync('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File',", '')
      : source;
    if (legacyRuntimeReference.test(auditedSource)) violations.push(fileUrl.pathname);
  }
  for (const [name, command] of Object.entries(packageJson.scripts ?? {})) {
    if (legacyRuntimeReference.test(command)) violations.push(`package.json#scripts.${name}`);
  }

  assert.equal(packageJson.main, 'src/electron/bootstrap.js', 'Electron bootstrapを製品GUI入口にしてください');
  assert.equal(packageJson.scripts.start, 'electron .', 'GUI起動はElectronから開始してください');
  assert.deepEqual(violations, [], `製品JavaScriptの旧基盤参照を除去してください: ${violations.join(', ')}`);
});

test('NovelWriter専用の入口と既定roleを持たず、汎用Electron GUI・Node CLIを維持する', async () => {
  const [packageJson, roleContracts, promptFiles, cli, bootstrap] = await Promise.all([
    readFile(new URL('package.json', repositoryRoot), 'utf8').then(JSON.parse),
    readConfigurationSection('role_contracts').then(JSON.parse),
    readdir(new URL('data/default-user/sysprompt/', repositoryRoot)),
    readFile(new URL('scripts/ataraxia-cli.js', repositoryRoot), 'utf8'),
    readFile(new URL('src/electron/bootstrap.js', repositoryRoot), 'utf8'),
  ]);
  const defaultRoles = roleContracts.generic_agent.roles;
  const specializedNames = [
    ...Object.keys(packageJson.scripts ?? {}), ...Object.values(packageJson.scripts ?? {}),
    ...defaultRoles.flatMap(({ id, system_prompt }) => [id, system_prompt]), ...promptFiles,
  ].filter((value) => /novel|fiction/iu.test(value));
  assert.equal(packageJson.scripts.start, 'electron .');
  assert.equal(packageJson.scripts.cli, 'node scripts/ataraxia-cli.js');
  assert.match(cli, /Ataraxia/u);
  assert.match(bootstrap, /electron/u);
  assert.ok(defaultRoles.some(({ id }) => id === 'planner')
    && defaultRoles.some(({ id }) => id === 'executor')
    && defaultRoles.some(({ id }) => id === 'researcher'));
  assert.deepEqual(specializedNames, [], 'default product entrypoints, roles, and prompts must remain task-neutral');
});
