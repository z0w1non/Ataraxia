import test from 'node:test';
import assert from 'node:assert/strict';
import { inventoryWaitReferences, inventoryDirectDelays, findDisallowedFixedTestWaits, checkFixedTestWaits } from '../../scripts/audit-test-waits.js';
import { inventorySourceAssertions } from '../../scripts/audit-test-assertions.js';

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
