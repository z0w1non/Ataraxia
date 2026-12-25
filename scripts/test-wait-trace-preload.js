import { createHook } from 'node:async_hooks';
import { lstatSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { performance } from 'node:perf_hooks';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { threadId } from 'node:worker_threads';
import { createWaitTraceAccumulator, findWaitTraceSites } from './test-wait-trace-core.js';
import { instrumentNodeWaitEntries } from './node-wait-entry-instrumentation.js';

// 明示的な診断実行だけで有効化する。通常テストには読み込まない。
const directory = process.env.ATARAXIA_WAIT_TRACE_DIRECTORY;
const entry = process.env.ATARAXIA_WAIT_TRACE_ENTRY;
// 専用スモークの子孫へ設定が継承されても、指定した実行入口だけを計測する。
if (directory && (!entry || process.argv[1] && path.resolve(process.argv[1]) === path.resolve(entry))) {
  const root = path.resolve(process.env.ATARAXIA_WAIT_TRACE_ROOT ?? '');
  const traceDirectory = realpathSync(directory);
  const marker = path.join(traceDirectory, '.owner');
  const markerInfo = lstatSync(marker);
  const owner = readFileSync(marker, 'utf8');
  if (traceDirectory !== path.resolve(directory) || !markerInfo.isFile() || markerInfo.isSymbolicLink()
      || !/^[0-9a-f]{32}$/u.test(owner)) throw new Error('待機診断の所有領域が不正です。');
  const manifest = JSON.parse(readFileSync(path.join(traceDirectory, 'wait-sites.json'), 'utf8'));
  if (!Array.isArray(manifest) || manifest.some((key) => typeof key !== 'string'
      || !/^(?:tests-node|src\/electron)\/[\w./-]+:\d+$/u.test(key) || key.includes('..'))) {
    throw new Error('待機診断の候補集合が不正です。');
  }
  const sites = new Set(manifest);
  const candidates = JSON.parse(readFileSync(path.join(traceDirectory, 'wait-entries.json'), 'utf8'));
  if (!Array.isArray(candidates) || candidates.some(({ file, line, helper, type, loop }) =>
    typeof file !== 'string' || !/^tests-node\/[\w./-]+\.js$/u.test(file) || file.includes('..')
    || !Number.isSafeInteger(line) || line < 1 || !(type === 'indirect' && typeof helper === 'string'
      || type === 'direct' && typeof loop === 'string') || !sites.has(file + ':' + line))) {
    throw new Error('待機呼出しの候補が不正です。');
  }
  const entered = new Set(), conditions = new Set();
  Object.defineProperty(globalThis, '__ataraxiaNodeWaitEntry', { configurable: true, value: (key) => {
    if (!sites.has(key)) throw new Error('待機呼出しの位置が不正です。');
    entered.add(key);
  } });
  Object.defineProperty(globalThis, '__ataraxiaNodeWaitCondition', { configurable: true, value: (key, value) => {
    if (!sites.has(key)) throw new Error('待機条件の位置が不正です。');
    conditions.add(key);
    return value;
  } });
  const candidateFiles = new Set(candidates.map(({ file }) => file));
  registerHooks({ load(url, context, nextLoad) {
    const result = nextLoad(url, context);
    if (result.format !== 'module' || !url.startsWith('file:') || result.source == null) return result;
    const file = path.relative(root, fileURLToPath(url)).split(path.sep).join('/');
    if (!candidateFiles.has(file)) return result;
    const source = typeof result.source === 'string' ? result.source : Buffer.from(result.source).toString('utf8');
    return { ...result, source: instrumentNodeWaitEntries(source, file, candidates) };
  } });
  const trace = createWaitTraceAccumulator();
  const hook = createHook({
    init(id, type) {
      if (type !== 'Timeout') return;
      const keys = findWaitTraceSites(new Error().stack, root, sites);
      trace.start(id, keys, performance.now());
    },
    before(id) { trace.fire(id, performance.now()); },
    destroy(id) { trace.destroy(id); },
  });
  hook.enable();
  process.once('exit', () => {
    hook.disable();
    writeFileSync(path.join(traceDirectory, 'wait-trace-' + process.pid + '-' + threadId + '.json'),
      JSON.stringify({ ...trace.snapshot(), entered: [...entered].sort(), conditions: [...conditions].sort() }), { flag: 'wx' });
  });
}
