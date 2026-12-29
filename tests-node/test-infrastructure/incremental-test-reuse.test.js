import test from 'node:test';
import assert from 'node:assert/strict';
import { createIncrementalTestKey, assessReusableTestResult, createCaseSelection, prepareIncrementalTests,
  selectReusableTests, incrementalEnvironment, prepareCaseSelection, buildIncrementalTestBatches } from './incremental-test-reuse.js';
import { fileURLToPath } from 'node:url';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';

test('GUIの純粋な構造検査は対象と依存の内容が一致する場合だけ候補になる', async () => {
  const root = fileURLToPath(new URL('../../', import.meta.url));
  const file = 'electron/gui-smoke-contrast-waits.test.js';
  const options = { root, files: [file], environment: 'test' };
  const candidates = await prepareIncrementalTests(options);
  const main = (await readFile(path.join(root, 'src/electron/main.js'), 'utf8')).replace(/\r\n/gu, '\n');
  const mainHash = createHash('sha256').update(main).digest('hex');
  if (mainHash !== 'b5cc90a67a84a605e4922378d010c9a13a57dfd536bd70278b490f7a1d08df08') {
    assert.deepEqual(candidates, []); // Main の変更後は再監査まで再利用しない。
    return;
  }
  assert.equal(candidates[0]?.count, 2);
  const saved = { [file]: { key: candidates[0].key, passed: 2, exitCode: 0 } };
  assert.equal(selectReusableTests([file], candidates, saved).passed, 2);
  const readSource = async (name) => (await readFile(path.join(root, name), 'utf8'))
    + (name === 'src/electron/gui-smoke-color-contrast.js' ? '\n// changed' : '');
  assert.deepEqual(await prepareIncrementalTests({ ...options, readSource }), []);
  assert.equal(selectReusableTests([file], candidates, { [file]: { ...saved[file], exitCode: 1 } }).passed, 0);
});

test('純粋な引用変換は内容一致時だけ再利用候補になり依存変更で失効する', async () => {
  const root = fileURLToPath(new URL('../../', import.meta.url));
  const file = 'domain/conversation-quote.test.js';
  const options = { root, files: [file], environment: 'test' };
  assert.equal((await prepareIncrementalTests(options))[0]?.count, 4);
  const readSource = async (name) => {
    const source = await readFile(path.join(root, name), 'utf8');
    return name === 'src/domain/conversation-quote.js' ? source + '\n// changed' : source;
  };
  assert.deepEqual(await prepareIncrementalTests({ ...options, readSource }), []);
});

test('純粋な検査の再利用キーは内容・環境・規則の変更を区別する', () => {
  const input = { files: new Map([['a', 'one'], ['b', 'two']]), environment: 'node-22', policy: 'v1' };
  const key = createIncrementalTestKey(input);
  assert.equal(key, createIncrementalTestKey({ ...input, files: new Map([...input.files].reverse()) }));
  for (const change of [{ environment: 'node-23' }, { policy: 'v2' }, { files: new Map([['a', 'changed']]) }]) {
    assert.notEqual(key, createIncrementalTestKey({ ...input, ...change }));
  }
});

test('成功数と指紋が一致した正常な記録だけを再利用する', () => {
  const entry = { key: 'abc', passed: 2, exitCode: 0 };
  assert.equal(assessReusableTestResult(entry, 'abc', 2), true);
  for (const value of [null, {}, { ...entry, key: 'old' }, { ...entry, passed: 1 }, { ...entry, exitCode: 1 }]) {
    assert.equal(assessReusableTestResult(value, 'abc', 2), false);
  }
});

test('ケース対応を確認できない変更はファイル全体へ広げる', () => {
  const rules = { 'src/a.js': ['a (1)'], 'src/b.js': ['b'] };
  assert.deepEqual(createCaseSelection(['src/a.js'], rules), ['a (1)']);
  assert.deepEqual(createCaseSelection(['src/b.js', 'src/a.js'], rules), ['a (1)', 'b']);
  assert.equal(createCaseSelection(['src/unknown.js'], rules), null);
  assert.equal(createCaseSelection([], rules), null);
});

test('未監査・変更・読み取り失敗は再利用せず、成功記録だけで選択する', async () => {
  const file = 'presentation/conversation-timestamp.test.js';
  assert.deepEqual(await prepareIncrementalTests({ files: [file, 'unknown.test.js'], environment: 'test',
    readSource: async () => 'changed' }), []);
  assert.deepEqual(await prepareIncrementalTests({ files: [file], environment: 'test',
    readSource: async () => { throw new Error('unavailable'); } }), []);
  const candidate = { file, key: 'abc', count: 2 };
  assert.deepEqual(selectReusableTests([file, 'other'], [candidate], {}).files, [file, 'other']);
  assert.deepEqual(selectReusableTests([file, 'other'], [candidate], {
    [file]: { key: 'abc', passed: 2, exitCode: 0 },
  }), { files: ['other'], reused: [candidate], passed: 2 });
  assert.equal(incrementalEnvironment({ NODE_OPTIONS: '--require extra' }), null);
});

test('GUI実行補助の変更だけを監査済みケースに対応付け、他の変更では全体へ戻す', async () => {
  const root = fileURLToPath(new URL('../../', import.meta.url));
  const files = ['test-infrastructure/gui-test-runner.test.js'];
  const selection = await prepareCaseSelection({ root, files,
    changedPaths: ['tests-node/test-infrastructure/gui-test-runner.js'] });
  assert.equal(selection.file, files[0]);
  assert.equal(selection.titles.length, 17);
  for (const dependency of ['changed-module-dependencies.js', 'source-dependency-audit.js']) {
    assert.equal(await prepareCaseSelection({ root, files, changedPaths: ['tests-node/test-infrastructure/gui-test-runner.js'],
      readSource: async (file) => (await readFile(path.join(root, file), 'utf8'))
        + (file.endsWith(`/${dependency}`) ? '\n// changed' : '') }), null);
  }
  assert.equal(await prepareCaseSelection({ root, files, changedPaths: ['unknown.js'] }), null);
});

test('ケース選択は対象ファイルだけを分離し他のファイルを完全実行する', () => {
  assert.deepEqual(buildIncrementalTestBatches(['a.test.js', 'b.test.js'], {
    file: 'b.test.js', titles: ['a (1)', 'b'],
  }), [
    { files: ['a.test.js'], pattern: null },
    { files: ['b.test.js'], pattern: '^(?:a \\(1\\)|b)$' },
  ]);
  assert.deepEqual(buildIncrementalTestBatches(['a.test.js'], null), [{ files: ['a.test.js'], pattern: null }]);
});
