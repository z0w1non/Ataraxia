import { spawnSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { lstat, mkdir, readFile, readdir, realpath, rm, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { discoverModuleSources, dependencyCacheKey } from '../tests-node/test-infrastructure/changed-module-dependencies.js';
import { parseWindowsResourceProfile, summarizeResourceProfiles, resourceProfileFingerprint, createResourceProfileContext } from '../tests-node/test-infrastructure/windows-resource-profile.js';
import { performanceContext, savePerformanceRecord } from '../tests-node/test-infrastructure/test-performance-store.js';
import { createCommonProfileCorpus, verifyCommonProfileCorpus } from '../tests-node/test-infrastructure/common-profile-corpus.js';
import { snapshotFullProfileWorkload, requireMatchingFullWorkloads, validateFullProfileRun } from '../tests-node/test-infrastructure/full-profile-workload.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const rootForHarness = root;
const args = process.argv.slice(2);
const common = args[0] === '--paired-common';
const historicalAudit = args[0] === '--paired-historical-audit';
const full = args[0] === '--paired-full' || historicalAudit;
const paired = args[0] === '--paired' || common || full;
const [suite = 'regular', count = '5', ...extra] = paired ? args.slice(3) : args;
const runs = Number(count);
if (process.platform !== 'win32' || !process.env.WINDIR || !['regular', 'links', 'ui', 'media', 'conversation'].includes(suite)
    || !Number.isInteger(runs) || runs < 1 || runs > 20 || extra.length || paired && (args.length !== 5 || runs < 5)
    || common && suite !== 'regular' || full && !['regular', 'links'].includes(suite)) {
  throw new TypeError('Windowsで suite と測定回数を指定してください。交互測定は --paired 基準ルート 現在ルート suite 5以上 です。');
}
const roots = paired ? { baseline: await realpath(args[1]), current: await realpath(args[2]) } : { current: root };
if (paired && roots.baseline === roots.current) throw new Error('交互測定には別々の固定ルートが必要です。');
const compiler = ['Framework64', 'Framework'].map((name) =>
  path.join(process.env.WINDIR, 'Microsoft.NET', name, 'v4.0.30319', 'csc.exe')).find(existsSync);
if (!compiler) throw new Error('Windows .NET Framework コンパイラがありません。');

async function fingerprint(targetRoot) {
  const source = dependencyCacheKey({ sources: await discoverModuleSources(targetRoot), changedPaths: [] });
  const files = [];
  async function visit(relative) {
    const info = await lstat(path.join(targetRoot, relative));
    if (info.isSymbolicLink()) throw new Error('計測対象にリンクが含まれます。');
    if (info.isDirectory()) {
      for (const entry of await readdir(path.join(targetRoot, relative))) await visit(relative + '/' + entry);
    } else if (info.isFile()) files.push([relative, await readFile(path.join(targetRoot, relative))]);
  }
  for (const entry of ['config.json', 'locales', 'assets', 'data/default-user', 'package.json', 'package-lock.json',
    'tests-node/test-suites.json', 'scripts/windows-test-resource-profiler.cs']) await visit(entry);
  return resourceProfileFingerprint(source, files);
}

const fullWorkloads = {};
const snapshot = (side, target) => snapshotFullProfileWorkload(target, suite, {
  verifyDefinitions: true, historicalAuditBaseline: historicalAudit && side === 'baseline',
});
if (full) {
  for (const [side, target] of Object.entries(roots)) fullWorkloads[side] = await snapshot(side, target);
  requireMatchingFullWorkloads(fullWorkloads.baseline, fullWorkloads.current);
}
const sources = {};
for (const [side, target] of Object.entries(roots)) sources[side] = await fingerprint(target);
if (paired && !common) {
  const profilerSource = await readFile(path.join(root, 'scripts/windows-test-resource-profiler.cs'));
  for (const target of Object.values(roots)) {
    if (!profilerSource.equals(await readFile(path.join(target, 'scripts/windows-test-resource-profiler.cs')))) {
      throw new Error('両ルートの計測補助が一致しません。');
    }
  }
}
const parent = await realpath(os.tmpdir());
const id = randomUUID();
const directory = path.join(parent, 'ataraxia-resource-profile-' + id);
const marker = path.join(directory, '.owner');
await mkdir(directory);
await writeFile(marker, id, { flag: 'wx' });
const observations = Object.fromEntries(Object.keys(roots).map((side) => [side, []]));
const selections = {};
const events = [];
try {
  const corpus = common ? await createCommonProfileCorpus(roots.baseline, roots.current) : null;
  if (corpus) for (const [side, target] of Object.entries(roots)) await verifyCommonProfileCorpus(target, corpus, side);
  const corpusFile = path.join(directory, 'common-corpus.json');
  const corpusBytes = corpus ? Buffer.from(JSON.stringify(corpus)) : null;
  const corpusFileHash = corpusBytes && createHash('sha256').update(corpusBytes).digest('hex');
  if (corpus) await writeFile(corpusFile, corpusBytes, { flag: 'wx' });
  const executable = path.join(directory, 'profiler.exe');
  const build = spawnSync(compiler, ['/nologo', '/target:exe', '/optimize+', '/out:' + executable,
    path.join(root, 'scripts/windows-test-resource-profiler.cs')], { encoding: 'utf8', windowsHide: true });
  if (build.status !== 0) throw new Error('計測補助のコンパイルに失敗しました。' + (build.stdout || build.error?.message || ''));

  function runNative(executable, suite, root, env) {
    return spawnSync(executable, [process.execPath, suite, root], { cwd: root, encoding: 'utf8',
      windowsHide: true, maxBuffer: 32 * 1024 * 1024, env });
  }
  const definitions = {};
  function observe(side, index) {
    const root = roots[side];
    const start = performance.now();
    const child = runNative(executable, common ? 'common' : suite, root, { ...process.env, ATARAXIA_TEST_CACHE_STATE: 'unknown',
        ...(corpus ? { ATARAXIA_PROFILE_CORPUS_FILE: corpusFile, ATARAXIA_PROFILE_CORPUS_SHA256: corpusFileHash,
          ATARAXIA_PROFILE_CORPUS_RUNNER: path.join(rootForHarness, 'scripts/profile-common-test-runner.js') } : {}) });
    const end = performance.now();
    const profile = parseWindowsResourceProfile(child.stdout ?? '');
    if (child.status !== 0 || !profile || profile.exit_code !== 0) {
      throw new Error('資源計測または検証が失敗しました。' + (child.stderr || child.stdout?.slice(-2000) || child.error?.message || ''));
    }
    const results = (child.stdout ?? '').split(/\r?\n/u).filter((line) => line.startsWith('NODE_SUITE_RESULT:'))
      .map((line) => JSON.parse(line.slice('NODE_SUITE_RESULT:'.length)));
    if (full) {
      const evidence = (child.stdout ?? '').split(/\r?\n/u).filter((line) => line.startsWith('NODE_SUITE_EVIDENCE:'))
        .map((line) => JSON.parse(line.slice('NODE_SUITE_EVIDENCE:'.length)));
      const definition = validateFullProfileRun(fullWorkloads[side], results, evidence);
      if (definitions[side] && definitions[side] !== definition) throw new Error('全件のテスト定義が変化しました。');
      definitions[side] = definition;
    }
    const hidden = (child.stdout ?? '').split(/\r?\n/u).filter((line) => line.startsWith('GUI_HIDDEN_EVIDENCE:'))
      .map((line) => JSON.parse(line.slice('GUI_HIDDEN_EVIDENCE:'.length)));
    const focusedConversation = suite === 'conversation' && hidden.length === 1
      && hidden[0].feature === 'conversation' && hidden[0].status === 'passed' && hidden[0].stable === true;
    if ((suite === 'conversation' ? !focusedConversation : !results.length)
        || results.some((result) => result.exit_code !== 0 || result.timed_out || result.output_truncated)) {
      throw new Error('検証結果が不足しています。');
    }
    const selection = suite === 'conversation' ? [{ feature: 'conversation', exit_code: 0 }] : results;
    if (selections[side] && JSON.stringify(selections[side]) !== JSON.stringify(selection)) {
      throw new Error('検証対象または件数が変化しました。');
    }
    selections[side] = selection;
    observations[side].push(profile);
    if (paired) events.push({ side, run: index, warmup: index === 0, start_ms: start, end_ms: end });
    else process.stdout.write('RESOURCE_OBSERVATION:' + JSON.stringify({ run: index, warmup: index === 0, ...profile }) + '\n');
  }

  if (paired) {
    for (let index = 0; index <= runs; index++) {
      const order = index === 0 || index % 2 === 1 ? ['baseline', 'current'] : ['current', 'baseline'];
      for (const side of order) observe(side, index);
    }
  } else {
    for (let index = 0; index <= runs; index++) observe('current', index);
  }
  for (const [side, target] of Object.entries(roots)) {
    if (await fingerprint(target) !== sources[side]) throw new Error('測定中にソースが変更されました。');
    if (corpus) await verifyCommonProfileCorpus(target, corpus, side);
    if (full) {
      const after = await snapshot(side, target);
      requireMatchingFullWorkloads(fullWorkloads[side], after);
      if (fullWorkloads[side].raw_definition_sha256 !== after.raw_definition_sha256) throw new Error('測定中に実行定義が変化しました。');
    }
  }
  if (full && definitions.baseline !== definitions.current) throw new Error('全件のテスト定義が一致しません。');
  function makeLog(side) {
    const profiles = observations[side];
    const baseContext = { ...performanceContext(suite, 'resource-profile', { ...process.env,
      ATARAXIA_TEST_CACHE_STATE: 'unknown' }), source_sha256: sources[side],
      ...(full ? { full_workload_sha256: fullWorkloads[side].sha256, full_workload_input_count: fullWorkloads[side].input_count,
        full_workload_test_count: fullWorkloads[side].test_count, full_workload_partition: suite,
        full_workload_partition_file_count: fullWorkloads[side].partition_file_count, full_workload_definition_sha256: definitions[side] } : {}),
      ...(corpus ? { corpus_sha256: corpus.sha256, corpus_test_count: corpus.tests.length,
        corpus_input_count: corpus.inputs.length, baseline_test_count: corpus.baseline_test_count,
        current_test_count: corpus.current_test_count } : {}) };
    const context = createResourceProfileContext(baseContext);
    const firstContext = createResourceProfileContext(baseContext, 'first');
    const summary = { context, first: { context: firstContext, profile: profiles[0] },
      ...summarizeResourceProfiles(profiles.slice(1)), busy: profiles.slice(1).map((entry) => entry.system_busy_fraction),
      results: selections[side] };
    const lines = profiles.map((profile, run) => 'RESOURCE_OBSERVATION:' + JSON.stringify({ run, warmup: run === 0, ...profile }));
    lines.push('RESOURCE_SUMMARY:' + JSON.stringify(summary));
    if (paired) lines.push('RESOURCE_PAIRING:' + JSON.stringify({ session_id: id, side, sources, events }));
    return { lines, context, firstContext };
  }
  if (paired) {
    const bundle = Object.fromEntries(['baseline', 'current'].map((side) => [side, makeLog(side).lines.join('\n') + '\n']));
    process.stdout.write('RESOURCE_PAIRED_LOG:' + JSON.stringify(bundle) + '\n');
  } else {
    const { lines, context, firstContext } = makeLog('current');
    const profiles = observations.current;
    for (let index = 0; index < profiles.length; index++) {
      const profile = profiles[index], profileContext = index ? context : firstContext;
      const saved = await savePerformanceRecord(root, { schema_version: 1, recorded_at: new Date().toISOString(),
        context: profileContext, status: 'passed', elapsed_ms: profile.elapsed_ms, system_busy_fraction: profile.system_busy_fraction,
        resource_profile: profile, files: [] });
      if (!saved) throw new Error('資源計測を保存できませんでした。');
    }
    process.stdout.write(lines.at(-1) + '\n');
  }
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
