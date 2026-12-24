import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { createWaitTraceAccumulator, findWaitTraceSites } from '../../scripts/test-wait-trace-core.js';
import { traceTestWaits } from '../../scripts/trace-test-waits.js';

test('待機診断は候補の相対位置だけを採用しスタック本文を保持しない', () => {
  const root = path.resolve('synthetic-root');
  const source = path.join(root, 'tests-node', 'sample.test.js');
  const url = pathToFileURL(source).href;
  const sites = new Set(['tests-node/sample.test.js:12', 'tests-node/sample.test.js:20']);
  const stack = 'Error: private value\n    at sample (' + url + ':12:4)\n    at ' + source + ':20:3'
    + '\n    at ' + path.resolve(root, '..', 'outside.js') + ':12:4';
  assert.deepEqual(findWaitTraceSites(stack, root, sites), [...sites]);
});

test('待機診断は発火・取消・未完了と重複呼出しを区別する', () => {
  const trace = createWaitTraceAccumulator({ maxActive: 2 });
  trace.start(1, ['a', 'a', 'b'], 10);
  trace.start(2, ['a'], 11);
  trace.start(3, ['c'], 12);
  trace.fire(1, 17);
  trace.fire(1, 25);
  trace.destroy(1);
  assert.equal(trace.snapshot().sites.find((site) => site.key === 'a').pending, 1);
  trace.destroy(2);
  assert.deepEqual(trace.snapshot(), { dropped: 1, sites: [
    { key: 'a', fired: 1, cancelled: 1, pending: 0, totalDelayMs: 7, maxDelayMs: 7 },
    { key: 'b', fired: 1, cancelled: 0, pending: 0, totalDelayMs: 7, maxDelayMs: 7 },
  ] });
});

test('待機診断はテスト領域外と不正な対象を起動しない', async () => {
  for (const file of ['../outside.test.js', 'tests-node/../outside.test.js', 'src/example.test.js', 'tests-node/example.js']) {
    await assert.rejects(traceTestWaits(file), TypeError);
  }
});

test('待機診断の記録先と保存内容を所有領域に限定する', async () => {
  const source = await readFile(new URL('../../scripts/test-wait-trace-preload.js', import.meta.url), 'utf8');
  assert.match(source, /realpathSync\(directory\)/u);
  assert.match(source, /markerInfo\.isSymbolicLink\(\)/u);
  assert.match(source, /JSON\.stringify\(trace\.snapshot\(\)\)/u);
  assert.match(source, /flag: 'wx'/u);
});
