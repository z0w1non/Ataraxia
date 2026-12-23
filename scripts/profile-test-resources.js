import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { lstat, mkdir, readFile, readdir, realpath, rm, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { discoverModuleSources, dependencyCacheKey } from '../tests-node/test-infrastructure/changed-module-dependencies.js';
import { parseWindowsResourceProfile, summarizeResourceProfiles, resourceProfileFingerprint, createResourceProfileContext } from '../tests-node/test-infrastructure/windows-resource-profile.js';
import { performanceContext, savePerformanceRecord } from '../tests-node/test-infrastructure/test-performance-store.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const [suite = 'regular', count = '5', ...extra] = process.argv.slice(2);
const runs = Number(count);
if (process.platform !== 'win32' || !process.env.WINDIR || !['regular', 'links', 'ui', 'media', 'conversation'].includes(suite)
    || !Number.isInteger(runs) || runs < 1 || runs > 20 || extra.length) {
  throw new TypeError('Windowsで regular、links、ui、media、conversation と1〜20回の測定回数を指定してください。');
}
const compiler = ['Framework64', 'Framework'].map((name) =>
  path.join(process.env.WINDIR, 'Microsoft.NET', name, 'v4.0.30319', 'csc.exe')).find(existsSync);
if (!compiler) throw new Error('Windows .NET Framework コンパイラがありません。');
const fingerprint = async () => {
  const source = dependencyCacheKey({ sources: await discoverModuleSources(root), changedPaths: [] });
  const files = [];
  async function visit(relative) {
    const info = await lstat(path.join(root, relative));
    if (info.isSymbolicLink()) throw new Error('計測対象にリンクが含まれます。');
    if (info.isDirectory()) {
      for (const entry of await readdir(path.join(root, relative))) await visit(relative + '/' + entry);
    } else if (info.isFile()) files.push([relative, await readFile(path.join(root, relative))]);
  }
  for (const entry of ['config.json', 'locales', 'assets', 'data/default-user', 'package.json', 'package-lock.json',
    'tests-node/test-suites.json', 'scripts/windows-test-resource-profiler.cs']) await visit(entry);
  return resourceProfileFingerprint(source, files);
};
const before = await fingerprint();
const parent = await realpath(os.tmpdir());
const id = randomUUID();
const directory = path.join(parent, 'ataraxia-resource-profile-' + id);
const marker = path.join(directory, '.owner');
await mkdir(directory);
await writeFile(marker, id, { flag: 'wx' });
const profiles = [];
let firstProfile;
let selection;
try {
  const executable = path.join(directory, 'profiler.exe');
  const build = spawnSync(compiler, ['/nologo', '/target:exe', '/optimize+', '/out:' + executable,
    path.join(root, 'scripts/windows-test-resource-profiler.cs')], { encoding: 'utf8', windowsHide: true });
  if (build.status !== 0) throw new Error('計測補助のコンパイルに失敗しました。' + (build.stdout || build.error?.message || ''));
  for (let index = 0; index <= runs; index++) {
    const child = spawnSync(executable, [process.execPath, suite, root], { cwd: root, encoding: 'utf8',
      windowsHide: true, maxBuffer: 32 * 1024 * 1024, env: { ...process.env, ATARAXIA_TEST_CACHE_STATE: 'unknown' } });
    const profile = parseWindowsResourceProfile(child.stdout ?? '');
    if (child.status !== 0 || !profile || profile.exit_code !== 0) {
      throw new Error('資源計測または検証が失敗しました。' + (child.stderr || child.stdout?.slice(-2000) || child.error?.message || ''));
    }
    const results = (child.stdout ?? '').split(/\r?\n/u).filter((line) => line.startsWith('NODE_SUITE_RESULT:'))
      .map((line) => JSON.parse(line.slice('NODE_SUITE_RESULT:'.length)));
    const hidden = (child.stdout ?? '').split(/\r?\n/u).filter((line) => line.startsWith('GUI_HIDDEN_EVIDENCE:'))
      .map((line) => JSON.parse(line.slice('GUI_HIDDEN_EVIDENCE:'.length)));
    const focusedConversation = suite === 'conversation' && hidden.length === 1
      && hidden[0].feature === 'conversation' && hidden[0].status === 'passed' && hidden[0].stable === true;
    if ((suite === 'conversation' ? !focusedConversation : !results.length)
        || results.some((result) => result.exit_code !== 0 || result.timed_out || result.output_truncated)) {
      throw new Error('検証結果が不足しています。');
    }
    const current = JSON.stringify(suite === 'conversation' ? [{ feature: 'conversation', exit_code: 0 }] : results);
    if (selection !== undefined && selection !== current) throw new Error('検証対象または件数が変化しました。');
    selection = current;
    if (index) profiles.push(profile);
    else firstProfile = profile;
    process.stdout.write('RESOURCE_OBSERVATION:' + JSON.stringify({ run: index, warmup: index === 0, ...profile }) + '\n');
  }
  if (await fingerprint() !== before) throw new Error('測定中にソースが変更されました。');
  const baseContext = { ...performanceContext(suite, 'resource-profile'), source_sha256: before };
  const context = createResourceProfileContext(baseContext);
  const firstContext = createResourceProfileContext(baseContext, 'first');
  for (const [profile, profileContext] of [[firstProfile, firstContext], ...profiles.map((entry) => [entry, context])]) {
    const saved = await savePerformanceRecord(root, { schema_version: 1, recorded_at: new Date().toISOString(),
      context: profileContext, status: 'passed', elapsed_ms: profile.elapsed_ms, system_busy_fraction: profile.system_busy_fraction,
      resource_profile: profile, files: [] });
    if (!saved) throw new Error('資源計測を保存できませんでした。');
  }
  process.stdout.write('RESOURCE_SUMMARY:' + JSON.stringify({ context, first: { context: firstContext, profile: firstProfile },
    ...summarizeResourceProfiles(profiles),
    busy: profiles.map((entry) => entry.system_busy_fraction), results: JSON.parse(selection) }) + '\n');
} finally {
  const entries = await readdir(directory, { withFileTypes: true });
  if (await realpath(directory) !== directory || await readFile(marker, 'utf8') !== id
      || entries.some((entry) => !entry.isFile() || entry.isSymbolicLink())) throw new Error('計測領域の所有確認に失敗しました。');
  for (const entry of entries) {
    const info = await lstat(path.join(directory, entry.name));
    if (info.isSymbolicLink() || info.nlink !== 1) throw new Error('リンクを含むため清掃を中止しました。');
  }
  await rm(directory, { recursive: true });
}
