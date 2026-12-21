import test from 'node:test';
import assert from 'node:assert/strict';
import { inventorySourceAssertions, inventoryMultilineSourceAssertions, groupMultilineAssertionCandidates, groupSameFileAssertionCandidates } from '../../scripts/audit-test-assertions.js';
import { inventoryRepeatedFlowFragments } from '../../scripts/audit-test-assertions.js';
import { reviewAssertionFile } from '../../scripts/audit-test-assertions.js';

test('指定テストの文字列検査を行順に分割し省略数と重複候補を返す', async () => {
  const file = 'tests-node/electron/example.test.js';
  const source = ['assert.match(main, /one/u);', 'assert.match(main, /two/u);',
    'assert.match(main, /one/u);'].join(String.fromCharCode(10));
  const first = await reviewAssertionFile(file, { limit: 2, read: async () => source });
  assert.equal(first.total, 3);
  assert.equal(first.next_offset, 2);
  assert.deepEqual(first.same_file_groups[0].map((entry) => entry.line), [1, 3]);
  const last = await reviewAssertionFile(file, { offset: 2, limit: 2, read: async () => source });
  assert.equal(last.entries[0].line, 3);
  assert.equal(last.next_offset, null);
  for (const invalid of ['../projects/private.test.js', 'tests-node/../private.test.js', 'src/private.test.js']) {
    await assert.rejects(reviewAssertionFile(invalid, { read: async () => source }));
  }
  await assert.rejects(reviewAssertionFile(file, { limit: 201, read: async () => source }));
});

test('同じ関数文字列を検査する重複断片を候補として列挙する', () => {
  const source = [
    "test('a', () => { const flow = inspectA.toString(); for (const fragment of ['same', 'first']) assert.ok(flow.includes(fragment)); });",
    "test('b', () => { const flow = inspectA.toString(); for (const fragment of ['same']) assert.ok(flow.includes(fragment)); });",
    "test('c', () => { const flow = inspectB.toString(); for (const fragment of ['same']) assert.ok(flow.includes(fragment)); });",
  ].join('\n');
  assert.deepEqual(inventoryRepeatedFlowFragments('a.test.js', source), [
    { file: 'a.test.js', target: 'inspectA', literal: "'same'", lines: [1, 2] },
  ]);
});

test('複数行の文字列検査を候補として抽出し未閉鎖を確定しない', () => {
  const source = [
    '  assert.match(rendererSource,',
    "    /permission/u, '安全性');",
    '  assert.match(rendererSource,',
    "    /visible/u, '表示');",
    '  assert.match(rendererSource,',
    '    /unfinished/u',
  ].join('\n');
  const entries = inventoryMultilineSourceAssertions('synthetic.test.js', source);
  assert.equal(entries.length, 3);
  assert.equal(entries[0].kind, 'safety-review');
  assert.equal(entries[1].kind, 'behavior-review');
  assert.equal(entries[2].complete, false);
});

test('複数行候補の一致は場所を返し未閉鎖や異なる条件をまとめない', () => {
  const entry = (file, assertion, complete = true) => ({ file, line: 1, assertion, complete });
  const groups = groupMultilineAssertionCandidates([
    entry('a', 'assert.match(source,\n /one/u);'), entry('b', 'assert.match(source,\n  /one/u);'),
    entry('e', "assert.match(source,\n /one/u, '別の説明');"),
    entry('c', 'assert.match(source,\n /two/u);'), entry('d', 'assert.match(source,\n /one/u);', false),
  ]);
  assert.deepEqual(groups, [[{ file: 'a', line: 1 }, { file: 'b', line: 1 }, { file: 'e', line: 1 }]]);
});

test('GUI検査で使うmain・renderer・styles・flowの文字列候補を取りこぼさない', () => {
  const source = [
    'assert.match(main, /dialog/u);',
    'assert.match(renderer,',
    '  /aria-label/u);',
    'assert.match(styles, /width/u);',
    'assert.match(flow,',
    '  /click/u);',
    'assert.equal(mainResult, true);',
  ].join(String.fromCharCode(10));
  assert.deepEqual(inventorySourceAssertions('a.test.js', source).map((entry) => entry.line), [1, 4]);
  assert.deepEqual(inventoryMultilineSourceAssertions('a.test.js', source).map((entry) => entry.line), [2, 5]);
});

test('同じファイル内の表記一致だけを重複候補とし別ファイルは分ける', () => {
  const entries = [
    { file: 'a', line: 1, assertion: 'assert.match(main, /one/u);' },
    { file: 'a', line: 4, assertion: "assert.match(main, /one/u, '説明');" },
    { file: 'b', line: 2, assertion: 'assert.match(main, /one/u);' },
    { file: 'a', line: 6, assertion: 'assert.match(main, /two/u);' },
  ];
  assert.deepEqual(groupSameFileAssertionCandidates(entries), [[{ file: 'a', line: 1 }, { file: 'a', line: 4 }]]);
});
