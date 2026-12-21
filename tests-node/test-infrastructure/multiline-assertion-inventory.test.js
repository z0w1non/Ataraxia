import test from 'node:test';
import assert from 'node:assert/strict';
import { inventorySourceAssertions, inventoryMultilineSourceAssertions, groupMultilineAssertionCandidates, groupSameFileAssertionCandidates } from '../../scripts/audit-test-assertions.js';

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
