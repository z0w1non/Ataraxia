import { readdir, readFile, realpath, writeFile } from 'node:fs/promises';
import { realpathSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { collectWaitPopulation, summarizeWaitPopulation, readWaitReview, readDirectWaitReview, readGuiDelegatedWaitReview, summarizeWaitReviews } from './audit-test-waits.js';
import { createSmokeChildRunner } from '../tests-node/smoke-child-runner.js';
import { createTestUserDataEnvironment } from '../tests-node/test-infrastructure/test-user-data-environment.js';
import { createNodeTestExecutionEnvironment } from '../tests-node/node-test-execution-partitions.js';
import { isWaitTraceSmoke, summarizeWaitTraceReports, summarizeReviewedWaitTrace } from './test-wait-trace-core.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const digest = (value) => createHash('sha256').update(value).digest('hex');

// 候補位置が変わらない編集も検出する。対象は候補を含むファイルと計測器に限定する。
async function fingerprintWaitFiles(population) {
  const files = [...new Set([...population.map(({ file }) => file), 'scripts/audit-test-waits.js', 'scripts/trace-test-waits.js',
    'scripts/test-wait-trace-core.js', 'scripts/test-wait-trace-preload.js', 'scripts/node-wait-entry-instrumentation.js'])].sort();
  const hashes = [];
  for (const file of files) hashes.push([file, digest(await readFile(path.join(root, file)))]);
  return digest(JSON.stringify(hashes));
}

// 一つの通常テストを逐次実行し、候補位置で生成されたタイマーだけを集計する。
export async function traceTestWaits(file, { smoke = false } = {}) {
  if (typeof file !== 'string' || (smoke ? !isWaitTraceSmoke(file)
    : !/^tests-node\/[\w./-]+\.test\.js$/u.test(file) || file.includes('..'))) {
    throw new TypeError('待機診断にはtests-node配下のテストファイルを指定してください。');
  }
  const target = path.resolve(root, file);
  if (await realpath(target) !== target) throw new Error('待機診断の対象がリンクされています。');
  const population = await collectWaitPopulation();
  const fingerprint = summarizeWaitPopulation(population).sha256;
  const filesFingerprint = await fingerprintWaitFiles(population);
  const testFingerprint = digest(await readFile(target));
  const sites = new Set(population.map(({ file: source, line }) => source + ':' + line));
  const isolated = createTestUserDataEnvironment(root, process.env, { compact: true,
    ...(process.platform === 'win32' ? { temporaryParent: realpathSync(tmpdir()) } : {}) });
  let unconfirmed = false;
  try {
    await writeFile(path.join(isolated.root, 'wait-sites.json'), JSON.stringify([...sites]), { flag: 'wx' });
    await writeFile(path.join(isolated.root, 'wait-entries.json'), JSON.stringify(population.filter(({ file, type, loop }) =>
      file.startsWith('tests-node/') && (type === 'indirect' || type === 'direct' && loop))), { flag: 'wx' });
    const env = createNodeTestExecutionEnvironment({ ...isolated.env,
      ATARAXIA_WAIT_TRACE_DIRECTORY: isolated.root, ATARAXIA_WAIT_TRACE_ROOT: root }, 'regular');
    delete env.NODE_OPTIONS;
    delete env.NODE_TEST_CONTEXT;
    const run = createSmokeChildRunner();
    const preload = pathToFileURL(path.join(root, 'scripts/test-wait-trace-preload.js')).href;
    // 専用スモークの指定入口だけを計測し、Electron等の子へ起動オプションを継承しない。
    if (smoke) {
      env.ATARAXIA_WAIT_TRACE_ENTRY = target;
    }
    const args = smoke ? [path.join(root, 'tests-node/run-smoke-and-prune.js'), path.basename(target)]
      : ['--import', preload, '--test', '--test-reporter=tap', target];
    const result = await run(process.execPath, args, { cwd: root, env, stdio: 'pipe', timeoutMs: smoke ? 300000 : 120000, label: '待機診断',
      onSpawn(child) { child.stdout.resume(); child.stderr.resume(); } });
    const traces = (await readdir(isolated.root)).filter((name) => /^wait-trace-\d+-\d+\.json$/u.test(name));
    const totals = new Map(), entered = new Set(), conditions = new Set();
    let dropped = 0;
    for (const name of traces) {
      const trace = JSON.parse(await readFile(path.join(isolated.root, name), 'utf8'));
      dropped += trace.dropped;
      if (!Array.isArray(trace.entered) || trace.entered.some((key) => !sites.has(key))
          || !Array.isArray(trace.conditions) || trace.conditions.some((key) => !sites.has(key))) {
        throw new Error('待機呼出しの記録が候補集合と一致しません。');
      }
      for (const key of trace.entered) entered.add(key);
      for (const key of trace.conditions) conditions.add(key);
      for (const entry of trace.sites) {
        if (!sites.has(entry.key)) throw new Error('待機診断の位置が候補集合と一致しません。');
        const previous = totals.get(entry.key) ?? { fired: 0, cancelled: 0, pending: 0, totalDelayMs: 0, maxDelayMs: 0 };
        for (const key of ['fired', 'cancelled', 'pending', 'totalDelayMs']) previous[key] += entry[key];
        previous.maxDelayMs = Math.max(previous.maxDelayMs, entry.maxDelayMs);
        totals.set(entry.key, previous);
      }
    }
    const after = await collectWaitPopulation();
    const stable = fingerprint === summarizeWaitPopulation(after).sha256
      && filesFingerprint === await fingerprintWaitFiles(after) && testFingerprint === digest(await readFile(target));
    return { file, exitCode: result.code, timedOut: result.timedOut, populationSha256: fingerprint,
      filesSha256: filesFingerprint, testSha256: testFingerprint, stable,
      processes: new Set(traces.map((name) => name.split('-')[2])).size, contexts: traces.length,
      dropped, scope: 'Nodeのタイマー初回発火。複数呼出し位置の時間は加算不可。GUIレンダラーは未観測。',
      entered: [...entered].sort(), conditions: [...conditions].sort(),
      observed: [...totals].sort(([a], [b]) => a.localeCompare(b, 'en')).map(([key, value]) => ({ key, ...value })),
      unobservedLocations: [...sites].filter((key) => !totals.has(key)).length };
  } catch (error) {
    unconfirmed = error?.code === 'PROCESS_TREE_TERMINATION_UNCONFIRMED';
    throw error;
  } finally {
    if (unconfirmed) process.stderr.write('子の終了未確認のため所有領域を保持します ' + isolated.root + '\n');
    else isolated.cleanup();
  }
}

// 保存済みの成功記録を現行の原文・計測器・対象テストに照合する。
export async function summarizeCurrentWaitTraces(input) {
  const population = await collectWaitPopulation();
  const fingerprint = summarizeWaitPopulation(population).sha256;
  const summary = summarizeWaitTraceReports(population, fingerprint, input);
  const filesFingerprint = await fingerprintWaitFiles(population);
  for (const report of Array.isArray(input) ? input : [input]) {
    const target = path.resolve(root, report.file);
    if (await realpath(target) !== target || report.filesSha256 !== filesFingerprint
      || report.testSha256 !== digest(await readFile(target))) throw new TypeError('待機記録の対象が変更されています。');
  }
  const reviews = [await readWaitReview(population, true), await readWaitReview(population, false),
    await readDirectWaitReview(population), await readGuiDelegatedWaitReview(population)];
  const reviewed = summarizeWaitReviews(population, reviews);
  return { population, summary, reviews, reviewed };
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  if (process.argv.length === 3 && process.argv[2] === '--summary-stdin') {
    const chunks = [];
    let bytes = 0;
    for await (const chunk of process.stdin) {
      bytes += chunk.length;
      if (bytes > 2 * 1024 * 1024) throw new RangeError('待機記録が上限を超えています。');
      chunks.push(chunk);
    }
    const input = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    const { summary, reviews, reviewed } = await summarizeCurrentWaitTraces(input);
    process.stdout.write(JSON.stringify({ ...summary, review: summarizeReviewedWaitTrace(summary, reviews, reviewed) }) + '\n');
  } else {
    if (process.argv.length !== 4 || !['--file', '--smoke'].includes(process.argv[2])) throw new TypeError('--file、--smoke または --summary-stdin を指定してください。');
    const result = await traceTestWaits(process.argv[3], { smoke: process.argv[2] === '--smoke' });
    process.stdout.write(JSON.stringify(result) + '\n');
    if (result.exitCode !== 0 || result.timedOut || !result.stable || !result.processes || result.dropped) process.exitCode = 1;
  }
}
