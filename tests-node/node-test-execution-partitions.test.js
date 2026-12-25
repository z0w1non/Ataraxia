import test from 'node:test';
import { resolveNodeTestSuiteTimeout } from './node-test-execution-partitions.js';

test('Sandbox内のGUI suiteには仮想環境用の有限期限を使う', () => {
  assert.equal(resolveNodeTestSuiteTimeout({ suiteIds: ['gui-combined'], sandboxGuest: true }), 120_000);
  assert.equal(resolveNodeTestSuiteTimeout({ suiteIds: ['gui-combined'], sandboxGuest: false }), 20_000);
  assert.equal(resolveNodeTestSuiteTimeout({ suiteIds: ['all'], sandboxGuest: false }), 120_000);
});
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { NODE_TEST_LINK_OPERATION_CASES, selectNodeTestsForExecutionPartition,
  shouldRunNodeLinkOperationCase, createNodeTestExecutionEnvironment } from './node-test-execution-partitions.js';

const files = [
  'application/cli-session-integration.test.js',
  'application/session-snapshot-store.test.js',
  'platform/model-file-system-adapter.test.js',
  'platform/node-file-system-adapter.test.js',
  'platform/node-user-data-path.test.js',
  'application/ordinary.test.js',
];

test('通常partitionからリンク操作ケースだけを除外し、専用partitionへ限定する', () => {
  const regular = selectNodeTestsForExecutionPartition({ partition: 'regular', testFiles: files });
  const links = selectNodeTestsForExecutionPartition({ partition: 'links', testFiles: files });
  assert.deepEqual(links.files, files.slice(0, 5));
  assert.equal(regular.namePattern, null);
  assert.match(links.namePattern, /\)\$$/u);
});

test('専用partitionは実ファイルシステムでリンクを作る6ケースだけを指定する', () => {
  const { namePattern } = selectNodeTestsForExecutionPartition({ partition: 'links', testFiles: files });
  const matched = [
    'Node CLI runs a persisted Session through the shared Role, Workflow and Workspace Applications',
    'persists base and completed manifests with verified task, state, and workspace blob references',
    'restores a legacy absolute Windows workspace path from a verified snapshot as a portable relative path',
    'model inventory skips a real directory symlink or junction without traversing it',
    'copies snapshot blobs atomically with a byte ceiling and removes partial files on failure',
    'test user data cleanup rejects a real directory link without deleting its target',
  ];
  for (const title of matched) assert.equal(new RegExp(namePattern, 'u').test(title), true, title);
  assert.equal(new RegExp(namePattern, 'u').test('ordinary deterministic test'), false);
});

test('未知partitionを拒否する', () => {
  assert.throws(() => selectNodeTestsForExecutionPartition({ partition: 'elevated-everything', testFiles: files }), /partition/u);
});

test('リンク操作は専用partitionが明示された場合だけ有効にする', () => {
  assert.equal(shouldRunNodeLinkOperationCase({}), false);
  assert.equal(shouldRunNodeLinkOperationCase({ ATARAXIA_TEST_EXECUTION_PARTITION: 'regular' }), false);
  assert.equal(shouldRunNodeLinkOperationCase({ ATARAXIA_TEST_EXECUTION_PARTITION: 'links' }), true);
});

test('子テスト環境は継承されたリンク許可を通常partitionへ持ち込まない', () => {
  const inherited = { ATARAXIA_TEST_EXECUTION_PARTITION: 'links', OTHER: 'retained' };
  assert.deepEqual(createNodeTestExecutionEnvironment(inherited, 'regular'), {
    ATARAXIA_TEST_EXECUTION_PARTITION: 'regular', OTHER: 'retained',
  });
  assert.equal(inherited.ATARAXIA_TEST_EXECUTION_PARTITION, 'links');
  assert.equal(createNodeTestExecutionEnvironment({}, 'links').ATARAXIA_TEST_EXECUTION_PARTITION, 'links');
  assert.throws(() => createNodeTestExecutionEnvironment({}, 'unknown'), /partition/u);
});

test('Electron Node suiteは継承環境を通常partitionに固定して子テストを起動する', async () => {
  const root = path.dirname(fileURLToPath(import.meta.url));
  const runner = await readFile(path.join(root, 'run-electron-node-suite.js'), 'utf8');
  assert.match(runner, /createTestUserDataEnvironment\(repositoryRoot\)/u);
  assert.match(runner, /createNodeTestExecutionEnvironment\(testUserData\.env, 'regular'\)/u);
  assert.equal([...runner.matchAll(/env: electronTestEnvironment/gu)].length, 2,
    'runtime確認と全batchに同じ制限を適用する');
});

test('リンクpartitionの各ケース名は実在するtest declarationと一致する', async () => {
  const root = path.dirname(fileURLToPath(import.meta.url));
  for (const { file, title } of NODE_TEST_LINK_OPERATION_CASES) {
    const source = await readFile(path.join(root, file), 'utf8');
    assert.ok(source.includes(`test('${title}'`), `Missing link test case: ${title}`);
  }
});

test('開発手順は通常suiteとリンク操作suiteを別々の権限で実行する', async () => {
  const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const [instructions, policy] = await Promise.all([
    readFile(path.join(repositoryRoot, 'AGENTS.md'), 'utf8'),
    readFile(path.join(repositoryRoot, 'tests-node', 'EVIDENCE_RETENTION.md'), 'utf8'),
  ]);
  assert.match(instructions, /npm run test:all[\s\S]{0,100}npm run test:all:links/u);
  assert.match(instructions, /通常suiteは(?:通常権限|昇格せず)|昇格は必要なリンク専用の所有合成領域に限り/u);
  assert.match(instructions, /(?:リンク専用(?:suite)?だけ|昇格は必要なリンク専用の所有合成領域に限り)[^。]*`require_escalated`/u);
  assert.match(policy, /GUID付きtest fixture内にhardlink/u);
  assert.match(policy, /npm run test:all:links/u);
  assert.match(policy, /通常suite全体を昇格しない/u);
});
