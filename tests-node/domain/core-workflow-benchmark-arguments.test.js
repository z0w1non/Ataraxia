import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { parseCoreBenchmarkArguments, resolveBenchmarkFilePath } from '../../scripts/core-workflow-benchmark-arguments.js';

test('Core評価引数は閾値境界と排他的な指定を検証する', () => {
  assert.equal(parseCoreBenchmarkArguments(['--minimum-accuracy-percent', '0']).minimum, 0);
  assert.equal(parseCoreBenchmarkArguments(['--minimum-accuracy-percent', '100']).minimum, 100);
  for (const value of ['101', '-1', '1.5', 'abc']) {
    assert.throws(() => parseCoreBenchmarkArguments(['--minimum-accuracy-percent', value]), /0から100/u);
  }
  assert.throws(() => parseCoreBenchmarkArguments(['--all', '--benchmark-file', 'a.json']), /同時に指定/u);
  assert.throws(() => parseCoreBenchmarkArguments(['--unexpected']), /不明な引数/u);
});

test('Core評価集合は指定ディレクトリ直下のJSONに限定する', () => {
  const root = path.resolve('synthetic-root');
  assert.equal(resolveBenchmarkFilePath(root, 'a.json'), path.join(root, 'tests', 'data', 'a.json'));
  for (const name of ['../outside.json', '..\\outside.json', 'a.txt', 'nested/a.json']) {
    assert.throws(() => resolveBenchmarkFilePath(root, name), TypeError, name);
  }
});
