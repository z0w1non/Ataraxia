import { readdir, readFile, realpath, writeFile } from 'node:fs/promises';
import { realpathSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { collectWaitPopulation, summarizeWaitPopulation } from './audit-test-waits.js';
import { createSmokeChildRunner } from '../tests-node/smoke-child-runner.js';
import { createTestUserDataEnvironment } from '../tests-node/test-infrastructure/test-user-data-environment.js';
import { createNodeTestExecutionEnvironment } from '../tests-node/node-test-execution-partitions.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// 一つの通常テストを逐次実行し、候補位置で生成されたタイマーだけを集計する。
export async function traceTestWaits(file) {
  if (typeof file !== 'string' || !/^tests-node\/[\w./-]+\.test\.js$/u.test(file) || file.includes('..')) {
    throw new TypeError('待機診断にはtests-node配下のテストファイルを指定してください。');
  }
  const target = path.resolve(root, file);
  if (await realpath(target) !== target) throw new Error('待機診断の対象がリンクされています。');
  const population = await collectWaitPopulation();
  const fingerprint = summarizeWaitPopulation(population).sha256;
  const sites = new Set(population.map(({ file: source, line }) => source + ':' + line));
  const isolated = createTestUserDataEnvironment(root, process.env, { compact: true,
    ...(process.platform === 'win32' ? { temporaryParent: realpathSync(tmpdir()) } : {}) });
  let unconfirmed = false;
  try {
    await writeFile(path.join(isolated.root, 'wait-sites.json'), JSON.stringify([...sites]), { flag: 'wx' });
    const env = createNodeTestExecutionEnvironment({ ...isolated.env,
      ATARAXIA_WAIT_TRACE_DIRECTORY: isolated.root, ATARAXIA_WAIT_TRACE_ROOT: root }, 'regular');
    delete env.NODE_OPTIONS;
    delete env.NODE_TEST_CONTEXT;
    const run = createSmokeChildRunner();
    const result = await run(process.execPath, ['--import', pathToFileURL(path.join(root, 'scripts/test-wait-trace-preload.js')).href,
      '--test', '--test-reporter=tap', target], { cwd: root, env, stdio: 'pipe', timeoutMs: 120000, label: '待機診断',
      onSpawn(child) { child.stdout.resume(); child.stderr.resume(); } });
    const traces = (await readdir(isolated.root)).filter((name) => /^wait-trace-\d+-\d+\.json$/u.test(name));
    const totals = new Map();
    let dropped = 0;
    for (const name of traces) {
      const trace = JSON.parse(await readFile(path.join(isolated.root, name), 'utf8'));
      dropped += trace.dropped;
      for (const entry of trace.sites) {
        if (!sites.has(entry.key)) throw new Error('待機診断の位置が候補集合と一致しません。');
        const previous = totals.get(entry.key) ?? { fired: 0, cancelled: 0, pending: 0, totalDelayMs: 0, maxDelayMs: 0 };
        for (const key of ['fired', 'cancelled', 'pending', 'totalDelayMs']) previous[key] += entry[key];
        previous.maxDelayMs = Math.max(previous.maxDelayMs, entry.maxDelayMs);
        totals.set(entry.key, previous);
      }
    }
    const stable = fingerprint === summarizeWaitPopulation(await collectWaitPopulation()).sha256;
    return { file, exitCode: result.code, timedOut: result.timedOut, populationSha256: fingerprint, stable,
      processes: new Set(traces.map((name) => name.split('-')[2])).size, contexts: traces.length,
      dropped, scope: 'Nodeのタイマー初回発火。複数呼出し位置の時間は加算不可。GUIレンダラーは未観測。',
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

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  if (process.argv.length !== 4 || process.argv[2] !== '--file') throw new TypeError('--file を指定してください。');
  const result = await traceTestWaits(process.argv[3]);
  process.stdout.write(JSON.stringify(result) + '\n');
  if (result.exitCode !== 0 || result.timedOut || !result.stable || !result.processes || result.dropped) process.exitCode = 1;
}
