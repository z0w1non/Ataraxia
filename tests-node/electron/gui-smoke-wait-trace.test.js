import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { randomUUID } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createTestUserDataEnvironment } from '../test-infrastructure/test-user-data-environment.js';
import { installGuiWaitTrace, installRendererGuiWaitTrace, instrumentGuiWaitLoops, mapGuiWaitOutcome, mapGuiWaitSource } from '../../src/electron/gui-smoke-wait-trace.js';
import { waitForGuiSmokeState, waitForGuiDomState, createGuiSmokeBooleanWait } from '../../src/electron/gui-smoke-state-wait.js';
import { createGuiWaitForwarding, createGuiWaitLoopConditions, summarizeGuiWaitTrace } from '../../scripts/gui-wait-trace-manifest.js';

test('実行用コードの対応は前後行が一意に一致した場合だけ採用する', () => {
  const context = ['begin', 'dialog', 'before', 'waitFor()', 'after', 'status', 'finish'];
  const source = context.join('\n');
  const site = { key: 'src/electron/main.js:9', context };
  assert.equal(mapGuiWaitSource(source, [site])[4], site.key);
  assert.deepEqual(mapGuiWaitSource(source, [site, { ...site, key: 'src/electron/main.js:10' }]), {});
  assert.deepEqual(mapGuiWaitSource('waitFor()', [site]), {});
});

test('レンダラー診断はタイマーの呼出し位置だけを記録し復元する', () => {
  const schedule = () => 42;
  const sandbox = vm.createContext({ setTimeout: schedule, setInterval: schedule });
  vm.runInContext('(' + installRendererGuiWaitTrace.toString() + ')()', sandbox);
  assert.equal(vm.runInContext('setTimeout(() => {}, 10)', sandbox, { filename: 'ataraxia-gui-wait-7.js' }), 42);
  const trace = vm.runInContext('globalThis.__ataraxiaGuiWaitTrace.take()', sandbox);
  assert.deepEqual([...trace.frames], ['7:1']);
  assert.equal(trace.dropped, false);
  vm.runInContext('globalThis.__ataraxiaGuiWaitTrace.dispose()', sandbox);
  assert.equal(sandbox.setTimeout, schedule);
});

test('明示したループ条件は一度だけ評価され、厳密な待機行に対応する', async () => {
  const lines = [
    '(async () => {',
    'let count = 0;',
    'let checks = 0;',
    'while ((globalThis.__ataraxiaGuiWaitTrace?.condition ?? Boolean)(++count < 3 && ++checks > 0)) {',
    'await new Promise((resolve) => setTimeout(resolve, 0));',
    '}',
    'return [count, checks];',
    '})()',
  ];
  const site = { key: 'src/electron/main.js:9', context: lines.slice(1, 8) };
  const mapping = mapGuiWaitSource(lines.join('\n'), [site]);
  assert.equal(mapping[4], site.key);
  assert.equal(mapping[5], site.key);
  const sandbox = vm.createContext({ setTimeout, setInterval });
  vm.runInContext('(' + installRendererGuiWaitTrace.toString() + ')()', sandbox);
  try {
    const result = await vm.runInContext(lines.join('\n'), sandbox, { filename: 'ataraxia-gui-wait-8.js' });
    assert.deepEqual([...result], [3, 2]);
    const trace = vm.runInContext('globalThis.__ataraxiaGuiWaitTrace.take()', sandbox);
    assert.deepEqual([...new Set([...trace.outcomes].map(({ frames, phase }) => frames[0] + ':' + phase))],
      ['8:4:condition-true', '8:4:condition-false']);
  } finally {
    vm.runInContext('globalThis.__ataraxiaGuiWaitTrace.dispose()', sandbox);
  }
});

test('シリアライズした待機は状態本文を残さず初回・再評価・期限を記録する', async () => {
  const phases = [];
  const sandbox = vm.createContext({ setTimeout, clearTimeout, queueMicrotask, DOMException,
    __ataraxiaGuiWaitTrace: { begin: () => (phase) => phases.push(phase) } });
  vm.runInContext('const wait = ' + waitForGuiSmokeState.toString(), sandbox);
  const immediate = await vm.runInContext('wait(() => "private-value", Boolean)', sandbox);
  assert.equal(immediate.matched, true);
  let value = false;
  const later = vm.runInContext('wait', sandbox)(() => value, Boolean, {
    timeoutMs: 1000, intervalMs: null,
    subscribe(notify) { queueMicrotask(() => { value = true; notify(); }); return () => {}; },
  });
  assert.equal((await later).matched, true);
  assert.equal((await vm.runInContext('wait(() => false, Boolean, { timeoutMs: 1, intervalMs: 5 })', sandbox)).matched, false);
  assert.deepEqual(phases, ['initial-match', 'initial-miss', 'reevaluated-match', 'initial-miss', 'timeout']);
});

test('待機呼出しの結果は一意に照合した位置だけを出力する', async (t) => {
  const root = fileURLToPath(new URL('../../', import.meta.url));
  const workspace = createTestUserDataEnvironment(root);
  t.after(() => workspace.cleanup());
  const id = randomUUID().replaceAll('-', ''), directory = path.join(workspace.root, 'g-' + id);
  mkdirSync(directory);
  writeFileSync(path.join(directory, '.ataraxia-test-owner'), id, { flag: 'wx' });
  const manifest = path.join(directory, 'gui-wait-manifest.json');
  const context = ['const first = 1;', 'const second = 2;', 'const third = 3;',
    'return wait(() => true);', '}', 'const fourth = 4;', 'const fifth = 5;'];
  writeFileSync(manifest, JSON.stringify({ sites: [{ key: 'src/electron/main.js:9', context }] }), { flag: 'wx' });
  const sandbox = vm.createContext({ setTimeout, setInterval, clearTimeout, clearInterval, queueMicrotask, DOMException });
  const contents = { executeJavaScript: async (source) => vm.runInContext(source, sandbox) };
  const output = [];
  const dispose = installGuiWaitTrace(contents, manifest, id, workspace.root, (line) => output.push(line));
  try {
    const source = [
      'const stateWait = ' + waitForGuiSmokeState.toString() + ';',
      'const wait = (' + createGuiSmokeBooleanWait.toString() + ')(stateWait, { root: null });',
      'function operation() {', ...context.slice(0, 5), ...context.slice(5), 'operation();',
    ].join('\n');
    assert.equal(await contents.executeJavaScript(source), true);
    const hits = output.map((line) => JSON.parse(line.slice('GUI_WAIT_TRACE_HIT:'.length)));
    assert.deepEqual(hits.flatMap((hit) => hit.outcomes ?? []), [{ key: 'src/electron/main.js:9', phase: 'initial-match' }]);
  } finally { dispose(); }
});

test('DOM待機と取消は状態を記録せず終了理由を区別する', async () => {
  const phases = [];
  const sandbox = vm.createContext({ setTimeout, clearTimeout, queueMicrotask, DOMException,
    __ataraxiaGuiWaitTrace: { begin: () => (phase) => phases.push(phase) } });
  vm.runInContext('const domWait = ' + waitForGuiDomState.toString(), sandbox);
  vm.runInContext('const stateWait = ' + waitForGuiSmokeState.toString(), sandbox);
  let check, ready = false, disconnected = false;
  class Observer {
    constructor(callback) { check = callback; }
    observe() {}
    disconnect() { disconnected = true; }
  }
  const result = vm.runInContext('domWait', sandbox)(() => ready, { root: {}, Observer });
  ready = true;
  check();
  assert.equal(await result, true);
  assert.equal(disconnected, true);
  const controller = new AbortController();
  controller.abort(new Error('cancelled'));
  await assert.rejects(vm.runInContext('stateWait', sandbox)(() => false, Boolean, { signal: controller.signal }), /cancelled/u);
  assert.deepEqual(phases, ['initial-miss', 'reevaluated-match', 'aborted']);
});

test('GUI診断結果は候補外の位置を拒否し重複を除く', () => {
  const manifest = { populationSha256: 'a', filesSha256: 'b', sites: [{ key: 'src/electron/main.js:9' }] };
  const hit = 'GUI_WAIT_TRACE_HIT:' + JSON.stringify({ keys: ['src/electron/main.js:9'], dropped: false });
  assert.equal(summarizeGuiWaitTrace(hit + '\n' + hit, manifest).observedKeys.length, 1);
  assert.throws(() => summarizeGuiWaitTrace('GUI_WAIT_TRACE_HIT:{"keys":["unknown"],"dropped":false}', manifest));
});

test('非連続の一致や記号だけの一致では観測位置を確定しない', () => {
  const site = { key: 'src/electron/main.js:9', context: ['before', 'state', '}', 'waitFor()', '}', 'done', 'end'] };
  assert.deepEqual(mapGuiWaitSource('before\nstate\n}\nwaitFor()\n}\nother\nend', [site]), {});
});

test('待機結果は同期スタックの最も近い対応位置にだけ帰属する', () => {
  const maps = new Map([[1, { 3: 'src/electron/main.js:9', 8: 'src/electron/main.js:10' }]]);
  assert.equal(mapGuiWaitOutcome(['1:2', '1:3', '1:8'], maps), 'src/electron/main.js:9');
  assert.equal(mapGuiWaitOutcome(['2:3'], maps), undefined);
  assert.throws(() => mapGuiWaitOutcome(['1:3', 'invalid'], maps), /位置/u);
});

test('診断の失敗は元の実行エラーを覆わず、終了時に元のメソッドを復元する', async (t) => {
  const root = fileURLToPath(new URL('../../', import.meta.url));
  const workspace = createTestUserDataEnvironment(root);
  t.after(() => workspace.cleanup());
  const id = randomUUID().replaceAll('-', ''), directory = path.join(workspace.root, 'g-' + id);
  mkdirSync(directory);
  writeFileSync(path.join(directory, '.ataraxia-test-owner'), id, { flag: 'wx' });
  const manifest = path.join(directory, 'gui-wait-manifest.json');
  writeFileSync(manifest, JSON.stringify({ sites: [{ key: 'src/electron/main.js:9',
    context: ['begin', 'dialog', 'before', 'waitFor()', 'after', 'status', 'finish'] }] }), { flag: 'wx' });
  const originalError = new Error('original'), output = [];
  const method = async (source) => {
    if (source.includes('sourceURL=')) throw originalError;
    if (source.includes('.take()')) throw new Error('diagnostic');
    return true;
  };
  const contents = { executeJavaScript: method };
  const dispose = installGuiWaitTrace(contents, manifest, id, workspace.root, (line) => output.push(line));
  await assert.rejects(contents.executeJavaScript('throw new Error()'), (error) => error === originalError);
  assert.match(output[0], /"dropped":true/u);
  dispose();
  assert.equal(contents.executeJavaScript, method);
});

test('局所の状態待機は述語を渡した呼出し行にだけ結果を帰属する', async () => {
  const file = 'src/electron/gui-smoke-example.js';
  const lines = [
    'async function operation(waitForState) {',
    '  const waitFor = async (predicate) => {',
    '    const result = await waitForState(predicate, Boolean);',
    '    return result.state;',
    '  };',
    '  const first = await waitFor(() => true);',
    '  const second = await waitFor(() => true);',
    '  return first && second;',
    '}',
    'operation(waitForState);',
  ];
  const candidates = [
    { line: 3, helper: 'waitForState' },
    { line: 6, helper: 'waitFor' },
    { line: 7, helper: 'waitFor' },
  ];
  const source = lines.join('\n');
  const forwarding = createGuiWaitForwarding(file, source, candidates);
  const delegate = file + ':3';
  assert.deepEqual([...forwarding.get(delegate)], [file + ':6', file + ':7']);
  const sites = candidates.map(({ line }) => ({
    key: file + ':' + line,
    context: Array.from({ length: 7 }, (_, index) => lines[line - 4 + index]?.trim() ?? ''),
  }));
  const mapping = mapGuiWaitSource(source, sites);
  const sandbox = vm.createContext({ setTimeout, clearTimeout, setInterval, clearInterval, queueMicrotask });
  vm.runInContext('(' + installRendererGuiWaitTrace.toString() + ')()', sandbox);
  vm.runInContext('const waitForState = ' + waitForGuiSmokeState.toString(), sandbox);
  try {
    assert.equal(await vm.runInContext(source, sandbox, { filename: 'ataraxia-gui-wait-1.js' }), true);
    const { outcomes } = vm.runInContext('__ataraxiaGuiWaitTrace.take()', sandbox);
    const mapped = [...outcomes].map(({ frames, phase }) => [mapGuiWaitOutcome(frames, new Map([[1, mapping]]), forwarding), phase]);
    assert.deepEqual(mapped, [[file + ':6', 'initial-match'], [file + ':7', 'initial-match']]);
    assert.equal(mapGuiWaitOutcome(['1:3', '2:6'], new Map([[1, mapping], [2, mapping]]), forwarding), delegate);
  } finally { vm.runInContext('__ataraxiaGuiWaitTrace.dispose()', sandbox); }
});

test('委譲関係は異なる束縛と直接の状態待機を混同しない', () => {
  const file = 'src/electron/gui-smoke-example.js';
  const source = [
    'async function first(waitForState) {',
    '  const waitFor = async (predicate) => waitForState(predicate, Boolean);',
    '  return waitFor(() => true);',
    '}',
    'async function second(waitForState) {',
    '  const waitFor = async (predicate) => waitForState(predicate, Boolean);',
    '  return waitFor(() => true);',
    '}',
    'async function direct(waitForState) {',
    '  return waitForState(() => true, Boolean);',
    '}',
  ].join('\n');
  const candidates = [
    { line: 2, helper: 'waitForState' }, { line: 3, helper: 'waitFor' },
    { line: 6, helper: 'waitForState' }, { line: 7, helper: 'waitFor' },
    { line: 10, helper: 'waitForState' },
  ];
  assert.equal(createGuiWaitForwarding(file, source, candidates).size, 0);
});

test('待機ループの条件は即時不成立でも一度だけ評価される', async () => {
  const file = 'src/electron/gui-smoke-example.js';
  const lines = [
    'async function run() {',
    '  let calls = 0;',
    '  const check = () => (++calls, false);',
    '  while (check()) {',
    '    await new Promise((resolve) => setTimeout(resolve, 1));',
    '  }',
    '  return calls;',
    '}',
    'run();',
  ];
  const source = lines.join('\n');
  const conditions = createGuiWaitLoopConditions(file, source, [{ line: 5 }]);
  const key = file + ':5', loop = conditions.get(key);
  assert.equal(loop.offset, -1);
  const sites = [{ key, loop }], originalMapping = { 5: key };
  const result = instrumentGuiWaitLoops(source, sites, originalMapping);
  assert.equal(result.source.split('\n').length, lines.length);
  assert.equal(result.mapping[4], key);
  const sandbox = vm.createContext({ setTimeout, clearTimeout, setInterval, clearInterval });
  vm.runInContext('(' + installRendererGuiWaitTrace.toString() + ')()', sandbox);
  try {
    assert.equal(await vm.runInContext(result.source, sandbox, { filename: 'ataraxia-gui-wait-1.js' }), 1);
    const trace = vm.runInContext('__ataraxiaGuiWaitTrace.take()', sandbox);
    assert.deepEqual([...trace.outcomes].map(({ frames, phase }) =>
      [mapGuiWaitOutcome([...frames], new Map([[1, result.mapping]])), phase]), [[key, 'condition-false']]);
    assert.equal(trace.frames.length, 0);
  } finally { vm.runInContext('__ataraxiaGuiWaitTrace.dispose()', sandbox); }
});

test('条件式の副作用と複合式の意味を保ち曖昧な対応は変更しない', async () => {
  const file = 'src/electron/gui-smoke-example.js';
  const lines = [
    'async function run() {',
    '  const seen = [];',
    '  while (seen.push("first"), seen.push("second"), false) {',
    '    await new Promise((resolve) => setTimeout(resolve, 1));',
    '  }',
    '  return seen;',
    '}',
    'run();',
  ];
  const source = lines.join('\n'), key = file + ':4';
  const loop = createGuiWaitLoopConditions(file, source, [{ line: 4 }]).get(key);
  assert.ok(loop);
  const sites = [{ key, loop }];
  const unchanged = instrumentGuiWaitLoops(source, sites, { 4: key, 9: key });
  assert.equal(unchanged.source, source);
  assert.equal(instrumentGuiWaitLoops(source.replace('false)', 'true)'), sites, { 4: key }).mapping[3], undefined);
  const result = instrumentGuiWaitLoops(source, sites, { 4: key });
  const sandbox = vm.createContext({ setTimeout, clearTimeout, setInterval, clearInterval });
  vm.runInContext('(' + installRendererGuiWaitTrace.toString() + ')()', sandbox);
  try {
    assert.deepEqual([...(await vm.runInContext(result.source, sandbox))], ['first', 'second']);
  } finally { vm.runInContext('__ataraxiaGuiWaitTrace.dispose()', sandbox); }
});

test('実行用テンプレートの静的な条件だけを採用する', () => {
  const file = 'src/electron/main.js';
  const tick = String.fromCharCode(96);
  const source = [
    'async function run() {',
    '  await view.executeJavaScript(' + tick + '(async () => {',
    '    while (ready) {',
    '      await new Promise((resolve) => setTimeout(resolve, 1));',
    '    }',
    '    while (state === ' + '$' + '{value}) {',
    '      await new Promise((resolve) => setTimeout(resolve, 1));',
    '    }',
    '  })()' + tick + ');',
    '}',
  ].join('\n');
  const loops = createGuiWaitLoopConditions(file, source, [{ line: 4 }, { line: 7 }]);
  assert.ok(loops.has(file + ':4'));
  assert.equal(loops.has(file + ':7'), false);
});
