import test from 'node:test';
import assert from 'node:assert/strict';
import { inventoryWaitReferences, inventoryIndirectWaitReferences, inventoryDirectDelays, describeDelayCandidates, describeWaitReferences, parseWaitAuditArguments, findDisallowedFixedTestWaits, checkFixedTestWaits } from '../../scripts/audit-test-waits.js';
import { inventorySourceAssertions } from '../../scripts/audit-test-assertions.js';

test('待機候補は文字列と行末コメントを実行文と数えず実際のタイマーを残す', () => {
  const source = [
    `const example = 'await page.waitForTimeout(50)';`,
    'const value = 1; // setTimeout(fail, 50)',
    `const timer = setTimeout(() => fail('setInterval('), 5000);`,
  ].join('\n');
  assert.deepEqual(inventoryWaitReferences('tests-node/example.js', source),
    [{ file: 'tests-node/example.js', line: 3, kind: 'timer' }]);
});

test('待機棚卸しは位置と用途候補を返し、未確定な呼出しも残す', () => {
  const source = [
    '// setTimeout is mentioned here',
    'await new Promise(resolve => setTimeout(resolve, 30));',
    'const deadline = setTimeout(fail, 5000);',
    'await sleep(20);',
    'setInterval(poll, 100);',
    'await page.waitForTimeout(50);',
  ].join('\n');
  assert.deepEqual(inventoryWaitReferences('tests-node/example.js', source), [
    { file: 'tests-node/example.js', line: 2, kind: 'await-delay' },
    { file: 'tests-node/example.js', line: 3, kind: 'timer' },
    { file: 'tests-node/example.js', line: 4, kind: 'wait-helper' },
    { file: 'tests-node/example.js', line: 5, kind: 'interval' },
    { file: 'tests-node/example.js', line: 6, kind: 'fixed-wait-api' },
  ]);
});

test('通常テストとGUIスモークに固定待機APIや同期待機を追加しない', async () => {
  assert.deepEqual(await checkFixedTestWaits(), []);
});

test('直接遅延の棚卸しは待機時間と位置を示し、失敗期限を除外する', () => {
  const source = [
    '// await new Promise(resolve => setTimeout(resolve, 10));',
    'await new Promise((resolve) => setTimeout(resolve, 40));',
    'await new Promise(resolve => setTimeout(resolve, staleRecoveryWaitMs));',
    'const deadline = setTimeout(reject, 5000);',
    'await new Promise((resolve, reject) => setTimeout(reject, 5000));',
  ].join('\n');
  assert.deepEqual(inventoryDirectDelays('tests-node/example.js', source), [
    { file: 'tests-node/example.js', line: 2, duration: '40' },
    { file: 'tests-node/example.js', line: 3, duration: 'staleRecoveryWaitMs' },
  ]);
});

test('固定待機の混入検査は実行文を検出し説明文字列と失敗期限を除外する', () => {
  const source = [
    "const example = 'await page.waitForTimeout(50)';",
    'await page.waitForTimeout(50);',
    'const deadline = setTimeout(fail, 5000);',
    'Atomics.wait(view, 0, 0, 20);',
    '// await page.waitForTimeout(20);',
  ].join('\n');
  assert.deepEqual(findDisallowedFixedTestWaits('tests-node/example.js', source), [
    { file: 'tests-node/example.js', line: 2, kind: 'fixed-wait-api' },
    { file: 'tests-node/example.js', line: 4, kind: 'blocking-wait' },
  ]);
});

test('遅延候補は条件ループと単独待機を分け、移行判断の根拠を残す', () => {
  const source = [
    'async function inspect() {',
    '  while (Date.now() < deadline) {',
    '    if (ready()) return true;',
    '    await new Promise(resolve => setTimeout(resolve, 20));',
    '  }',
    '  await new Promise(resolve => setTimeout(resolve, leaseWaitMs));',
    '}',
  ].join('\n');
  const entries = describeDelayCandidates('tests-node/example.js', source);
  assert.deepEqual(entries.map(({ line, duration, classification, condition, migration }) =>
    ({ line, duration, classification, condition, migration })), [
    { line: 4, duration: '20', classification: '条件付き待機候補', condition: 'ready()', migration: '状態通知の有無を確認' },
    { line: 6, duration: 'leaseWaitMs', classification: '単独待機・要確認', condition: null, migration: '実時間の必要性を確認' },
  ]);
});

test('閉じた関数を待機の目的に流用せず、後判定ループも候補に含める', () => {
  const source = [
    'async function previous() {',
    '}',
    'do {',
    '  await new Promise(resolve => setTimeout(resolve, 20));',
    '} while (!ready());',
    'await new Promise(resolve => setTimeout(resolve, 30));',
  ].join('\n');
  const entries = describeDelayCandidates('tests-node/example.js', source);
  assert.equal(entries[0].classification, '条件付き待機候補');
  assert.equal(entries[0].purpose, null);
  assert.equal(entries[1].purpose, null);
});

test('一行の条件ループ内の直接遅延も棚卸しする', () => {
  const source = '  while (!ready() && Date.now() < end) await new Promise((resolve) => setTimeout(resolve, 25));';
  assert.deepEqual(inventoryDirectDelays('tests-node/example.js', source),
    [{ file: 'tests-node/example.js', line: 1, duration: '25' }]);
  const [entry] = describeDelayCandidates('tests-node/example.js', source);
  assert.equal(entry.classification, '条件付き待機候補');
  assert.match(entry.loop, /!ready\(\)/u);
});

test('タイマーの用途候補は期限・製品仕様・待機・不明を区別する', () => {
  const source = [
    'const deadline = setTimeout(() => reject(error), 5000);',
    'const debounceTimer = setTimeout(save, 250);',
    'await new Promise(resolve => setTimeout(resolve, 20));',
    'setTimeout(callback, 100);',
  ].join('\n');
  assert.deepEqual(describeWaitReferences('src/example.js', source).map(({ classification }) => classification),
    ['失敗期限候補', '製品時間仕様候補', '直接遅延・要確認', '用途不明']);
});

test('待機監査は検査と棚卸しの競合を拒否する', () => {
  assert.deepEqual(parseWaitAuditArguments(['--classify', '--details']), { mode: 'classify', details: true });
  assert.deepEqual(parseWaitAuditArguments(['--check-fixed']), { mode: 'check-fixed', details: false });
  for (const args of [['--check-fixed', '--classify'], ['--details', '--details'], ['--unknown']]) {
    assert.throws(() => parseWaitAuditArguments(args));
  }
});

test('間接待機の棚卸しは呼出しと定義を区別し、未確認の経路を残す', () => {
  const source = [
    '// await waitForState(predicate);',
    'async function waitForState(predicate) {',
    '  return predicate();',
    '}',
    'await waitForState(ready, Boolean, { timeout: 5000 });',
    'await port.waitUntilReady(options);',
    'const wait = "waitForState(predicate)";',
    'const mock = { waitUntilReady: async () => {} };',
  ].join('\n');
  assert.deepEqual(inventoryIndirectWaitReferences('tests-node/example.js', source), [
    { file: 'tests-node/example.js', line: 5, helper: 'waitForState', classification: '呼出し候補・要確認' },
    { file: 'tests-node/example.js', line: 6, helper: 'port.waitUntilReady', classification: '呼出し候補・要確認' },
  ]);
  assert.deepEqual(parseWaitAuditArguments(['--review-indirect']), { mode: 'review-indirect', details: false });
  assert.throws(() => parseWaitAuditArguments(['--review-indirect', '--check-fixed']));
});

test('文字列検査の棚卸しは安全性・構造・振る舞いの確認候補を分ける', () => {
  const result = inventorySourceAssertions('tests-node/example.test.js', [
    '// assert.match(source, /policy/)',
    'assert.match(source, /permission/);',
    'assert.match(html, /aria-label/);',
    'assert.equal(source.includes("result"), true);',
    'assert.equal(result, true);',
  ].join('\n'));
  assert.deepEqual(result.map(({ line, kind }) => [line, kind]), [
    [2, 'safety-review'], [3, 'structure-review'], [4, 'behavior-review'],
  ]);
});
