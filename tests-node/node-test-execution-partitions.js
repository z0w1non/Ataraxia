const linkOperationTests = Object.freeze([
  Object.freeze({ file: 'application/cli-session-integration.test.js',
    title: 'Node CLI runs a persisted Session through the shared Role, Workflow and Workspace Applications' }),
  Object.freeze({ file: 'application/session-snapshot-store.test.js',
    title: 'persists base and completed manifests with verified task, state, and workspace blob references' }),
  Object.freeze({ file: 'application/session-snapshot-store.test.js',
    title: 'restores a legacy absolute Windows workspace path from a verified snapshot as a portable relative path' }),
  Object.freeze({ file: 'platform/model-file-system-adapter.test.js',
    title: 'model inventory skips a real directory symlink or junction without traversing it' }),
  Object.freeze({ file: 'platform/node-file-system-adapter.test.js',
    title: 'copies snapshot blobs atomically with a byte ceiling and removes partial files on failure' }),
  Object.freeze({ file: 'platform/node-user-data-path.test.js',
    title: 'test user data cleanup rejects a real directory link without deleting its target' }),
  Object.freeze({ file: 'platform/node-user-data-path.test.js',
    title: 'テスト領域の作成はリンク先にディレクトリを作らない' }),
]);

function escapeRegex(value) { return value.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&'); }

export function selectNodeTestsForExecutionPartition({ partition = 'regular', testFiles } = {}) {
  if (!['regular', 'links'].includes(partition)) throw new TypeError(`Unknown Node test execution partition: ${partition}`);
  if (!Array.isArray(testFiles) || testFiles.some((file) => typeof file !== 'string')) {
    throw new TypeError('Node test execution partition requires a test file list.');
  }
  const selectedLinks = linkOperationTests.filter(({ file }) => testFiles.includes(file));
  const titles = selectedLinks.map(({ title }) => escapeRegex(title));
  if (partition === 'links') {
    return Object.freeze({ files: [...new Set(selectedLinks.map(({ file }) => file))].sort(),
      namePattern: titles.length ? `(?:${titles.join('|')})$` : '(?!)', selectedTestCount: selectedLinks.length });
  }
  return Object.freeze({ files: [...testFiles],
    namePattern: null,
    selectedTestCount: null });
}

export function shouldRunNodeLinkOperationCase(environment = process.env) {
  return environment?.ATARAXIA_TEST_EXECUTION_PARTITION === 'links';
}

export function createNodeTestExecutionEnvironment(environment, partition) {
  if (!environment || typeof environment !== 'object' || !['regular', 'links'].includes(partition)) {
    throw new TypeError('A test environment and valid execution partition are required.');
  }
  return { ...environment, ATARAXIA_TEST_EXECUTION_PARTITION: partition };
}

export const NODE_TEST_LINK_OPERATION_CASES = linkOperationTests;
export function resolveNodeTestSuiteTimeout({ suiteIds, sandboxGuest = false, fileCount = 0 }) {
  if (sandboxGuest) {
    if (!Number.isSafeInteger(fileCount) || fileCount < 0) throw new TypeError('テスト件数が不正です。');
    // Windows Sandboxでは210ファイル中115件に120秒を要した。起動変動を含め2秒/件を上限に見積もる。
    return Math.min(1_200_000, Math.max(120_000, fileCount * 2000));
  }
  return suiteIds.includes('all') ? 120_000 : 20_000;
}
