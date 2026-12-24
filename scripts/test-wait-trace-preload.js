import { createHook } from 'node:async_hooks';
import { lstatSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { performance } from 'node:perf_hooks';
import path from 'node:path';
import { threadId } from 'node:worker_threads';
import { createWaitTraceAccumulator, findWaitTraceSites } from './test-wait-trace-core.js';

// 明示的な診断実行だけで有効化する。通常テストには読み込まない。
const directory = process.env.ATARAXIA_WAIT_TRACE_DIRECTORY;
if (directory) {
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
      JSON.stringify(trace.snapshot()), { flag: 'wx' });
  });
}
