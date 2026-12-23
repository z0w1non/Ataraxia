import test from 'node:test';
import assert from 'node:assert/strict';
import { splitNodeTestBatches } from './node-test-suite-selection.js';

test('Windowsの引数長を超えるsuiteは順序と名前条件を保って分割する', () => {
  const files = ['a'.repeat(30) + '.test.js', 'b'.repeat(30) + '.test.js', 'c'.repeat(30) + '.test.js'];
  const batches = splitNodeTestBatches([{ files, pattern: null }, { files: ['last.test.js'], pattern: 'selected' }],
    { executable: 'node.exe', maxCommandCharacters: 100 });
  assert.deepEqual(batches.flatMap((batch) => batch.files), [...files, 'last.test.js']);
  assert.equal(batches.at(-1).pattern, 'selected');
  assert.ok(batches.length > 2);
  assert.throws(() => splitNodeTestBatches([{ files: ['x'.repeat(120)], pattern: null }],
    { executable: 'node.exe', maxCommandCharacters: 100 }), /length/u);
});
import { existsSync } from 'node:fs';
import path from 'node:path';

test('the real core corpus support file selects its dataset contract', async () => {
  const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const catalog = JSON.parse(await readFile(path.join(repositoryRoot, 'tests-node/test-suites.json'), 'utf8'));
  const testFiles = await discoverNodeTestFiles(path.join(repositoryRoot, 'tests-node'));
  const changedPaths = ['tests-node/support/core-workflow-corpus.js'];
  assert.ok(selectNodeTestSuitesForChangedPaths({ catalog, repositoryRoot, changedPaths }).includes('domain'));
  assert.ok(selectNodeTestFilesForChangedPaths({ catalog, repositoryRoot, testFiles, changedPaths })
    .includes('domain/core-workflow-dataset-contract.test.js'));
  assert.ok(selectNodeTestFilesForChangedPaths({ catalog, repositoryRoot, testFiles, changedPaths })
    .includes('domain/core-workflow-benchmark-cli.test.js'));
});

test('保留レビュー索引の変更はCore評価の検証を選択する', async () => {
  const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const catalog = JSON.parse(await readFile(path.join(repositoryRoot, 'tests-node/test-suites.json'), 'utf8'));
  const testFiles = await discoverNodeTestFiles(path.join(repositoryRoot, 'tests-node'));
  const selected = selectNodeTestFilesForChangedPaths({ catalog, repositoryRoot, testFiles,
    changedPaths: ['tests/data/core-reviews/index.json'] });
  assert.ok(selected.includes('domain/core-workflow-dataset-contract.test.js'));
  assert.ok(selected.includes('domain/core-workflow-benchmark-cli.test.js'));
});
import { execFileSync } from 'node:child_process';

test('旧PowerShellテスト補助の変更はNode製品テストの未分類エラーにならない', async () => {
  const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const catalog = JSON.parse(await readFile(path.join(repositoryRoot, 'tests-node/test-suites.json'), 'utf8'));
  assert.deepEqual(selectNodeTestSuitesForChangedPaths({ catalog, repositoryRoot,
    changedPaths: ['tests/OwnedTestDirectory.ps1'] }), []);
  assert.throws(() => selectNodeTestSuitesForChangedPaths({ catalog, repositoryRoot,
    changedPaths: ['tests/unknown.js'] }), /No suite maps/);
});

test('統合テストの所有一時領域は変更ファイルの検出対象に含まれない', async () => {
  const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const fixture = 'tests-node/.ataraxia-test-fixtures/executor-process-00000000-0000-4000-8000-000000000000/projects/example.txt';
  assert.equal(execFileSync('git', ['check-ignore', '--no-index', fixture], {
    cwd: repositoryRoot, encoding: 'utf8',
  }).trim(), fixture);
  const catalog = JSON.parse(await readFile(path.join(repositoryRoot, 'tests-node/test-suites.json'), 'utf8'));
  assert.ok(selectNodeTestSuitesForChangedPaths({ catalog, repositoryRoot, changedPaths: ['.gitignore'] })
    .includes('test-infrastructure'));
});
import * as suiteSelection from './node-test-suite-selection.js';

test('反復する変更監査は検証済みカタログの独立したスナップショットを使う', () => {
  const catalog = { schema_version: 1, suites: [
    { id: 'all', roots: ['.'] },
    { id: 'domain', roots: ['domain'], source_tests: [{ path: 'src/domain/a.js', tests: ['domain/a.test.js'] }] },
  ] };
  const selector = suiteSelection.createNodeTestSuiteSelector(catalog);
  const options = { repositoryRoot: process.cwd(), changedPaths: ['src/domain/a.js'] };
  assert.deepEqual(selector.suitesForChanges(options), suiteSelection.selectNodeTestSuitesForChangedPaths({ catalog, ...options }));
  assert.deepEqual(selector.owners('domain/a.test.js'), ['domain']);
  catalog.suites[1].roots[0] = 'changed';
  catalog.suites[1].source_tests[0].path = 'src/domain/b.js';
  assert.deepEqual(selector.suitesForChanges(options), ['domain']);
  assert.deepEqual(selector.owners('domain/a.test.js'), ['domain']);
  assert.throws(() => suiteSelection.createNodeTestSuiteSelector({}), TypeError);
});

test('未知の変更は全件へ広げ、危険なパスや壊れた対応表は拒否する', () => {
  const catalog = { schema_version: 1, suites: [
    { id: 'all', roots: ['.'] }, { id: 'domain', roots: ['domain'], source_test_roots: [{ source: 'src/domain', tests: 'domain' }] },
  ] };
  const options = { catalog, repositoryRoot: process.cwd(), testFiles: ['domain/rule.test.js'] };
  const selected = suiteSelection.selectNodeTestsForChanges({ ...options, changedPaths: ['src/new-unknown.js'] });
  assert.equal(selected.fallback, true);
  assert.deepEqual(selected.files, ['domain/rule.test.js']);
  assert.throws(() => suiteSelection.selectNodeTestsForChanges({ ...options, changedPaths: ['src/new-unknown.js', '../outside.js'] }), /Unsafe/);
  assert.throws(() => suiteSelection.selectNodeTestsForChanges({ ...options, catalog: {}, changedPaths: ['src/new-unknown.js'] }));
});

test('変更元の削除は対応表があっても全件へ戻し危険なパスは先に拒否する', () => {
  const catalog = { schema_version: 1, suites: [
    { id: 'all', roots: ['.'] }, { id: 'domain', roots: ['domain'], source_test_roots: [{ source: 'src/domain', tests: 'domain' }] },
  ] };
  const options = { catalog, repositoryRoot: process.cwd(), testFiles: ['domain/rule.test.js'] };
  const selected = suiteSelection.selectNodeTestsForChanges({ ...options, changedPaths: ['src/domain/rule.js'], isPresent: () => false });
  assert.equal(selected.fallback, true);
  assert.deepEqual(selected.files, options.testFiles);
  let checked = false;
  assert.throws(() => suiteSelection.selectNodeTestsForChanges({ ...options, changedPaths: ['../outside.js'],
    isPresent: () => { checked = true; return false; } }), /Unsafe/);
  assert.equal(checked, false);
});

test('Windowsの引数長を抑えるためテストは作業ディレクトリからの相対パスで起動する', () => {
  assert.deepEqual(suiteSelection.buildNodeTestArguments(['electron/example.test.js', 'domain/example.test.js'], 'link case'),
    ['--test', '--test-reporter=tap', '--test-name-pattern=link case', 'tests-node/electron/example.test.js', 'tests-node/domain/example.test.js']);
});
import { readFile, readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { discoverNodeTestFiles, parseNodeTestArguments, parseNodeTestSuiteArguments, selectNodeTestFiles, selectNodeTestFilesForChangedPaths, selectNodeTestSuitesForChangedPaths } from './node-test-suite-selection.js';

test('明示的に割り当てた補助スクリプトは拡張子の除外規則より優先する', () => {
  const mapped = { schema_version: 1, suites: [
    { id: 'all', roots: ['.'] },
    { id: 'gui', roots: ['electron'], non_test_source_rules: [{ root: 'scripts', extensions: ['.ps1'] }],
      source_tests: [{ path: 'scripts/inspect.ps1', tests: ['electron/inspect.test.js'] }] },
  ] };
  const options = { catalog: mapped, repositoryRoot: process.cwd(), changedPaths: ['scripts/inspect.ps1'] };
  assert.deepEqual(selectNodeTestSuitesForChangedPaths(options), ['gui']);
  assert.deepEqual(selectNodeTestFilesForChangedPaths({ ...options, testFiles: ['electron/inspect.test.js'] }), ['electron/inspect.test.js']);
  assert.deepEqual(selectNodeTestSuitesForChangedPaths({ ...options, changedPaths: ['scripts/legacy.ps1'] }), []);
});

test('同じsuite内の重複したsource割当を拒否する', () => {
  const duplicate = { schema_version: 1, suites: [
    { id: 'all', roots: ['.'] },
    { id: 'gui', roots: ['electron'], source_tests: [
      { path: 'src/ui.js', tests: ['electron/a.test.js'] },
      { path: 'src/ui.js', tests: ['electron/b.test.js'] },
    ] },
  ] };
  assert.throws(() => selectNodeTestSuitesForChangedPaths({
    catalog: duplicate, repositoryRoot: process.cwd(), changedPaths: ['src/ui.js'],
  }), /duplicate source/u);
  duplicate.suites[1].source_tests = [
    { path: 'src/ui.js', tests: ['electron/a.test.js', 'electron/a.test.js'] },
  ];
  assert.throws(() => selectNodeTestSuitesForChangedPaths({
    catalog: duplicate, repositoryRoot: process.cwd(), changedPaths: ['src/ui.js'],
  }), /duplicate tests/u);
});

test('Windowsの変更パスはリポジトリルートの大文字小文字が異なっても同じ場所として扱う', { skip: process.platform !== 'win32' }, () => {
  const root = process.cwd();
  const alternateRoot = [...root].map((character) => character === character.toUpperCase()
    ? character.toLowerCase() : character.toUpperCase()).join('');
  const mapped = { schema_version: 1, suites: [
    { id: 'all', roots: ['.'] },
    { id: 'gui', roots: ['electron'], source_tests: [{ path: 'src/ui.js', tests: ['electron/ui.test.js'] }] },
  ] };
  const changedPaths = [path.join(alternateRoot, 'src/ui.js')];
  assert.deepEqual(selectNodeTestSuitesForChangedPaths({ catalog: mapped, repositoryRoot: root, changedPaths }), ['gui']);
  assert.deepEqual(selectNodeTestFilesForChangedPaths({ catalog: mapped, repositoryRoot: root, changedPaths,
    testFiles: ['electron/ui.test.js'] }), ['electron/ui.test.js']);
});

const catalog = {
  schema_version: 1,
  suites: [
    { id: 'all', roots: ['.'] },
    { id: 'domain', roots: ['domain', 'conversation'] },
    { id: 'application', roots: ['application', 'composition', 'projects'] },
    { id: 'electron', roots: ['electron', 'presentation'] },
    { id: 'platform', roots: ['platform'], excluded_roots: ['platform/infra.test.js'] },
    { id: 'test-infrastructure', roots: ['node-test-suite-selection.test.js', 'node-test-execution-partitions.test.js', 'tap-failure-summary.test.js', 'platform/infra.test.js'] },
  ],
};
const files = [
  'application/project.test.js', 'composition/root.test.js', 'conversation/store.test.js',
  'domain/rules.test.js', 'electron/ipc.test.js', 'electron/settings-search.test.js', 'node-test-execution-partitions.test.js',
  'electron/search-accessibility.test.js', 'electron/session-search-input.test.js', 'node-test-suite-selection.test.js',
  'platform/infra.test.js', 'platform/process.test.js', 'presentation/render.test.js', 'projects/data.test.js',
  'tap-failure-summary.test.js',
];

test('selects every Node test file exactly once across responsibility suites', () => {
  assert.deepEqual(selectNodeTestFiles({ catalog, testFiles: files, suiteId: 'all' }), [...files].sort());
  const assigned = catalog.suites.filter((suite) => suite.id !== 'all')
    .flatMap((suite) => selectNodeTestFiles({ catalog, testFiles: files, suiteId: suite.id }));
  assert.deepEqual([...assigned].sort(), [...files].sort());
  assert.equal(new Set(assigned).size, files.length);
});

test('legacy source extension rules classify PowerShell paths outside Node suites', () => {
  const legacyCatalog = {
    schema_version: 1,
    suites: [
      { id: 'all', roots: ['.'] },
      { id: 'test-infrastructure', roots: ['node-test-suite-selection.test.js'], non_test_source_rules: [
        { root: 'scripts', extensions: ['.ps1'] },
      ] },
    ],
  };
  assert.deepEqual(selectNodeTestSuitesForChangedPaths({ catalog: legacyCatalog, repositoryRoot: process.cwd(),
    changedPaths: ['scripts/Initialize-KoboldCpp.ps1'] }), []);
  assert.deepEqual(selectNodeTestFilesForChangedPaths({ catalog: legacyCatalog,
    testFiles: ['node-test-suite-selection.test.js'], repositoryRoot: process.cwd(),
    changedPaths: ['scripts/Initialize-KoboldCpp.ps1'] }), []);
});

test('retired PowerShell compatibility wrappers do not break changed-path selection', async () => {
  const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const catalog = JSON.parse(await readFile(path.join(repositoryRoot, 'tests-node/test-suites.json'), 'utf8'));
  const changedPaths = ['tests/run_dual_powershell_tests.ps1', 'tests/run_windows_powershell_51_compatibility.ps1'];
  assert.deepEqual(selectNodeTestSuitesForChangedPaths({ catalog, repositoryRoot, changedPaths }), []);
  assert.deepEqual(selectNodeTestFilesForChangedPaths({ catalog, repositoryRoot, testFiles: [], changedPaths }), []);
});

test('Node test catalog classifies every real test file exactly once', async () => {
  const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const testRoot = path.join(repositoryRoot, 'tests-node');
  const [realCatalog, realFiles] = await Promise.all([
    readFile(path.join(testRoot, 'test-suites.json'), 'utf8').then(JSON.parse),
    discoverNodeTestFiles(testRoot),
  ]);
  const filesBySuite = new Map(realCatalog.suites.filter((suite) => suite.id !== 'all').map((suite) => [
    suite.id, new Set(selectNodeTestFiles({ catalog: realCatalog, testFiles: realFiles, suiteId: suite.id })),
  ]));
  const selected = [...filesBySuite.values()].flatMap((files) => [...files]);
  assert.deepEqual([...selected].sort(), [...realFiles].sort());
  assert.equal(new Set(selected).size, realFiles.length);
  for (const suite of realCatalog.suites.filter((entry) => entry.id !== 'all')) {
    for (const mapping of suite.source_tests ?? []) {
      for (const file of mapping.tests) {
        assert.ok(realFiles.includes(file), `${mapping.path} maps to a missing test file: ${file}`);
        assert.ok(filesBySuite.get(suite.id).has(file),
          `${mapping.path} maps to a test file outside ${suite.id}`);
      }
    }
  }
  const electronSources = await readdir(path.join(repositoryRoot, 'src/electron'), { withFileTypes: true });
  const electronMappings = new Set(realCatalog.suites
    .filter((entry) => entry.id === 'electron-runtime' || entry.id.startsWith('gui-'))
    .flatMap((entry) => entry.source_tests.map((mapping) => mapping.path)));
  for (const entry of electronSources.filter((item) => item.isFile())) {
    assert.ok(electronMappings.has(`src/electron/${entry.name}`), `GUI source has no focused test mapping: ${entry.name}`);
  }
  const explicitSourcePaths = new Set(realCatalog.suites.flatMap((suite) => (suite.source_tests ?? []).map((entry) => entry.path)));
  for (const suite of realCatalog.suites.filter((entry) => entry.id !== 'all')) {
    for (const mapping of suite.source_test_roots ?? []) {
      const sourceDirectory = path.join(repositoryRoot, mapping.source);
      const entries = await readdir(sourceDirectory, { withFileTypes: true });
      for (const entry of entries.filter((item) => item.isFile() && item.name.endsWith('.js'))) {
        const sourcePath = `${mapping.source}/${entry.name}`;
        const derivedTest = `${mapping.tests}/${entry.name.replace(/\.js$/u, '.test.js')}`;
        assert.ok(realFiles.includes(derivedTest) || explicitSourcePaths.has(sourcePath),
          `${sourcePath} has no focused test mapping`);
        if (realFiles.includes(derivedTest)) {
          assert.ok(filesBySuite.get(suite.id).has(derivedTest),
            `${sourcePath} maps to a test outside ${suite.id}`);
        }
      }
    }
  }
  assert.deepEqual(selectNodeTestSuitesForChangedPaths({ catalog: realCatalog, repositoryRoot,
    changedPaths: ['locales/electron-ui-static-en.json'] }), ['gui-crosscutting', 'gui-foundation']);
  assert.deepEqual(selectNodeTestSuitesForChangedPaths({ catalog: realCatalog, repositoryRoot,
    changedPaths: ['config.json'] }), ['application', 'domain', 'gui-foundation', 'platform']);
  const configurationTests = selectNodeTestFilesForChangedPaths({ catalog: realCatalog, testFiles: realFiles, repositoryRoot,
    changedPaths: ['config.json'] });
  for (const file of ['application/role-execution-application.test.js', 'domain/core-workflow-intent.test.js',
    'domain/json-schema-validation.test.js', 'platform/role-prompt-resolver.test.js']) {
    assert.ok(configurationTests.includes(file), file);
  }
  assert.deepEqual(selectNodeTestFilesForChangedPaths({ catalog: realCatalog, testFiles: realFiles, repositoryRoot,
    changedPaths: ['data/default-user/sysprompt/executor.json'] }), ['platform/role-prompt-resolver.test.js']);
  assert.ok(selectNodeTestFilesForChangedPaths({ catalog: realCatalog, testFiles: realFiles, repositoryRoot,
    changedPaths: ['tests-node/electron/packaged-runtime-dependencies.js'] }).includes('electron/package-entrypoint.test.js'));
  assert.ok(selectNodeTestFilesForChangedPaths({ catalog: realCatalog, testFiles: realFiles, repositoryRoot,
    changedPaths: ['tests/data/rag-retrieval/development.json', 'tests/data/rag-retrieval/holdout.json'] })
    .includes('domain/workspace-retrieval-evaluation.test.js'));
  assert.deepEqual(selectNodeTestFilesForChangedPaths({ catalog: realCatalog, testFiles: realFiles, repositoryRoot,
    changedPaths: ['locales/electron-ui-static-en.json'] }), [
    'electron/english-locale-smoke-contract.test.js', 'electron/ui-localization.test.js',
  ]);
  for (const [source, expected] of [
    ['src/domain/json-repair.js', 'domain/json-repair.test.js'],
    ['src/application/project-application.js', 'application/project-application.test.js'],
    ['src/platform/node-path-adapter.js', 'platform/node-path-adapter.test.js'],
    ['src/application/conversation-store.js', 'conversation/conversation-store.test.js'],
    ['src/application/desktop-package-target.js', 'platform/electron-packaging.test.js'],
  ]) {
    assert.deepEqual(selectNodeTestFilesForChangedPaths({ catalog: realCatalog, testFiles: realFiles, repositoryRoot,
      changedPaths: [source] }), [expected]);
  }
  for (const [source, expected] of [
    ['scripts/diagnose-workflow.js', ['electron/package-entrypoint.test.js']],
    ['scripts/measure-core-workflow-benchmark.js', ['domain/core-workflow-benchmark-cli.test.js']],
    ['scripts/core-workflow-benchmark-arguments.js', ['domain/core-workflow-benchmark-arguments.test.js', 'domain/core-workflow-benchmark-cli.test.js']],
    ['tests-node/support/core-workflow-live-measurement.js', ['domain/command-workflow-scenario.test.js', 'domain/core-workflow-live-measurement.test.js', 'domain/security-workflow-scenario.test.js']],
    ['tests-node/support/implicit-information-answer-contract.js', ['domain/implicit-information-answer-contract.test.js']],
    ['tests-node/support/live-workflow-options.js', ['domain/live-workflow-options.test.js']],
    ['tests-node/fixtures/stored-zip.js', ['electron/conversation-import-file-adapter.test.js', 'platform/conversation-import-file-reader.test.js']],
    ['tests-node/fixtures/synthetic-epub.js', ['platform/epub-text-extractor.test.js', 'platform/workspace-change-adapter.test.js']],
    ['tests-node/fixtures/synthetic-pdf.js', ['application/knowledge-note-import-application.test.js', 'platform/pdf-text-extractor.test.js']],
    ['locales/en.json', ['electron/settings-navigation-redesign.test.js', 'electron/settings-search.test.js', 'electron/ui-localization.test.js', 'presentation/conversation-latest-action.test.js']],
    ['locales/ja.json', ['electron/settings-navigation-redesign.test.js', 'electron/settings-search.test.js', 'electron/ui-localization.test.js', 'presentation/conversation-latest-action.test.js']],
  ]) {
    assert.deepEqual(selectNodeTestFilesForChangedPaths({ catalog: realCatalog, testFiles: realFiles, repositoryRoot,
      changedPaths: [source] }), expected, `${source} must run the tests that consume that source`);
  }
  assert.deepEqual(selectNodeTestFilesForChangedPaths({ catalog: realCatalog, testFiles: realFiles, repositoryRoot,
    changedPaths: ['tests-node/electron/gui-smoke-report.js'] }), ['electron/gui-smoke-report.test.js']);
  assert.deepEqual(selectNodeTestFilesForChangedPaths({ catalog: realCatalog, testFiles: realFiles, repositoryRoot,
    changedPaths: ['tests-node/test-infrastructure/source-dependency-audit.js'] }),
  ['test-infrastructure/legacy-source-classification.test.js']);
  for (const [source, expectedSuites] of [
    ['config.json', ['application', 'domain', 'gui-foundation', 'platform']],
    ['assets/ui-icons/send.svg', ['gui-foundation']],
    ['assets/branding/ataraxia-app-icon.ico', ['platform']],
  ]) {
    assert.deepEqual(selectNodeTestSuitesForChangedPaths({ catalog: realCatalog, repositoryRoot,
      changedPaths: [source] }), expectedSuites, `${source} changes must select their product-contract suites`);
  }
});

test('default and focused Node suite commands both use the guarded runner', async () => {
  const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const manifest = JSON.parse(await readFile(path.join(repositoryRoot, 'package.json'), 'utf8'));
  const workflow = await readFile(path.join(repositoryRoot, '.github/workflows/node-platform-tests.yml'), 'utf8');
  assert.equal(manifest.scripts.test, 'node tests-node/run-test-and-prune.js');
  assert.equal(manifest.scripts['test:all'], `${manifest.scripts.test} --suite all --partition regular`);
  assert.equal(manifest.scripts['test:all:links'], `${manifest.scripts.test} --suite all --partition links`);
  assert.equal(manifest.scripts['test:node-suite'], manifest.scripts.test);
  assert.match(workflow, /run: npm run test:all\s/u, 'CI must retain the all-suite Node run');
  assert.match(workflow, /run: npm run test:electron-node\s/u,
    'CI must retain the full Electron Node runtime suite');
});

test('selects a complete responsibility group and validates suite identifiers', () => {
  assert.deepEqual(selectNodeTestFiles({ catalog, testFiles: files, suiteId: 'electron' }),
    ['electron/ipc.test.js', 'electron/search-accessibility.test.js', 'electron/session-search-input.test.js',
      'electron/settings-search.test.js', 'presentation/render.test.js']);
  assert.deepEqual(selectNodeTestFiles({ catalog, testFiles: files, suiteId: 'platform' }), ['platform/process.test.js']);
  assert.deepEqual(selectNodeTestFiles({ catalog, testFiles: files, suiteId: 'test-infrastructure' }),
    ['node-test-execution-partitions.test.js', 'node-test-suite-selection.test.js', 'platform/infra.test.js', 'tap-failure-summary.test.js']);
  assert.throws(() => selectNodeTestFiles({ catalog, testFiles: files, suiteId: 'unknown' }), /unknown suite/i);
});

test('parses only one explicit suite selector and rejects malformed arguments', () => {
  assert.deepEqual(parseNodeTestArguments([]), { suiteId: 'all', changedPaths: [], suiteExplicit: false,
    executionPartition: 'regular', partitionExplicit: false });
  assert.deepEqual(parseNodeTestArguments(['--suite', 'all']), { suiteId: 'all', changedPaths: [], suiteExplicit: true,
    executionPartition: 'regular', partitionExplicit: false });
  assert.deepEqual(parseNodeTestArguments(['--suite', 'all', '--partition', 'links']), { suiteId: 'all', changedPaths: [],
    suiteExplicit: true, executionPartition: 'links', partitionExplicit: true });
  assert.equal(parseNodeTestSuiteArguments([]), 'all');
  assert.equal(parseNodeTestSuiteArguments(['electron']), 'electron');
  assert.equal(parseNodeTestSuiteArguments(['--suite', 'domain']), 'domain');
  assert.equal(parseNodeTestSuiteArguments(['--suite=platform']), 'platform');
  assert.throws(() => parseNodeTestSuiteArguments(['--suite']), /exactly one/i);
  assert.throws(() => parseNodeTestSuiteArguments(['--suite', 'domain', '--suite', 'platform']), /exactly one/i);
  assert.throws(() => parseNodeTestSuiteArguments(['--test-name-pattern', 'foo']), /unsupported/i);
});

test('selects suites affected by changed product paths and rejects unmapped paths', () => {
  const mapped = { ...catalog, suites: catalog.suites.map((suite) => ({ ...suite,
    source_roots: suite.id === 'domain' ? ['src/domain'] : suite.id === 'application' ? ['src/application'] : [],
    non_test_roots: suite.id === 'test-infrastructure' ? ['README.md'] : [] })) };
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  assert.deepEqual(selectNodeTestSuitesForChangedPaths({ catalog: mapped, repositoryRoot: root, changedPaths: ['src/domain/rules.js'] }), ['domain']);
  assert.throws(() => selectNodeTestSuitesForChangedPaths({ catalog: mapped, repositoryRoot: root, changedPaths: ['unmapped/file.js'] }), /no suite/i);
  assert.throws(() => selectNodeTestSuitesForChangedPaths({ catalog: mapped, repositoryRoot: root, changedPaths: ['../outside.js'] }), /unsafe/i);
  assert.deepEqual(selectNodeTestSuitesForChangedPaths({ catalog: mapped, repositoryRoot: root, changedPaths: ['README.md'] }), []);
  assert.deepEqual(parseNodeTestArguments(['--changed-path', 'src/domain/rules.js']),
    { suiteId: 'all', changedPaths: ['src/domain/rules.js'], suiteExplicit: false,
      executionPartition: 'regular', partitionExplicit: false });
  assert.deepEqual(parseNodeTestArguments(['changed-path=src/domain/rules.js']),
    { suiteId: 'all', changedPaths: ['src/domain/rules.js'], suiteExplicit: false,
      executionPartition: 'regular', partitionExplicit: false });
  assert.throws(() => parseNodeTestArguments(['--changed-path', 'src/domain/a.js', 'domain']), /combined/i);
  assert.throws(() => parseNodeTestArguments(['--partition', 'all', '--partition', 'links']), /exactly one/i);
  assert.throws(() => parseNodeTestArguments(['--partition', 'all']), /partition/i);
  assert.throws(() => parseNodeTestArguments(['--partition', 'everything']), /partition/i);
});

test('maps Domain, Application, and Platform source files to same-responsibility test files', () => {
  const mapped = { ...catalog, suites: catalog.suites.map((suite) => ({ ...suite,
    source_roots: [],
    source_test_roots: suite.id === 'domain' ? [{ source: 'src/domain', tests: 'domain' }]
      : suite.id === 'application' ? [{ source: 'src/application', tests: 'application' }]
        : suite.id === 'platform' ? [{ source: 'src/platform', tests: 'platform' }] : [],
    source_tests: suite.id === 'application' ? [{ path: 'src/application/project-store.js', tests: ['projects/data.test.js'] }] : [],
  })) };
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  assert.deepEqual(selectNodeTestFilesForChangedPaths({ catalog: mapped, testFiles: files, repositoryRoot: root,
    changedPaths: ['src/domain/rules.js'] }), ['domain/rules.test.js']);
  assert.deepEqual(selectNodeTestFilesForChangedPaths({ catalog: mapped, testFiles: files, repositoryRoot: root,
    changedPaths: ['src/application/project.js'] }), ['application/project.test.js']);
  assert.deepEqual(selectNodeTestFilesForChangedPaths({ catalog: mapped, testFiles: files, repositoryRoot: root,
    changedPaths: ['src/application/project-store.js'] }), ['projects/data.test.js']);
  assert.deepEqual(selectNodeTestFilesForChangedPaths({ catalog: mapped, testFiles: files, repositoryRoot: root,
    changedPaths: ['src/platform/process.js'] }), ['platform/process.test.js']);
});

test('repositoryのnon-JavaScript入力は利用testへ対応するか明示除外する', async () => {
  const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const [realCatalog, testFiles] = await Promise.all([
    readFile(path.join(repositoryRoot, 'tests-node/test-suites.json'), 'utf8').then(JSON.parse),
    discoverNodeTestFiles(path.join(repositoryRoot, 'tests-node')),
  ]);
  assert.deepEqual(selectNodeTestFilesForChangedPaths({ catalog: realCatalog, testFiles, repositoryRoot,
    changedPaths: ['tests/data/core-workflow-benchmark.json'] }), ['domain/core-workflow-benchmark-cli.test.js',
    'domain/core-workflow-benchmark.test.js', 'domain/core-workflow-dataset-contract.test.js',
    'domain/core-workflow-intent.test.js', 'domain/live-workflow-options.test.js']);
  assert.deepEqual(selectNodeTestFilesForChangedPaths({ catalog: realCatalog, testFiles, repositoryRoot,
    changedPaths: ['tests/data/security-review-benchmark-2026-12.json'] }), [
    'domain/core-workflow-dataset-contract.test.js', 'domain/security-review-benchmark.test.js',
    'domain/security-workflow-scenario.test.js']);
  for (const [source, expected] of [
    ['assets/branding/ataraxia-app-icon.png', ['platform/electron-packaging.test.js']],
    ['assets/branding/ataraxia-greek-key-visual.png', ['test-infrastructure/documentation-contracts.test.js']],
    ['assets/splash/ataraxia-project-cover.png', ['test-infrastructure/documentation-contracts.test.js']],
  ]) {
    assert.deepEqual(selectNodeTestFilesForChangedPaths({ catalog: realCatalog, testFiles, repositoryRoot,
      changedPaths: [source] }), expected, `${source} must select its actual consuming test`);
  }
  for (const source of ['assets/branding/ataraxia-logo.png', 'configs/koboldcpp-settings.json.tmp']) {
    assert.deepEqual(selectNodeTestSuitesForChangedPaths({ catalog: realCatalog, repositoryRoot,
      changedPaths: [source] }), [], `${source} is explicitly outside current Node product inputs`);
  }
  const nonTestRoots = realCatalog.suites.flatMap((suite) => suite.non_test_roots ?? []);
  const isExcluded = (source) => nonTestRoots.some((root) => source === root || source.startsWith(`${root}/`));
  const candidates = execFileSync('git', ['ls-files', '--', 'assets', 'configs', 'data', 'locales'], {
    cwd: repositoryRoot, encoding: 'utf8',
  }).split(/\r?\n/u).filter((source) => source && existsSync(path.join(repositoryRoot, source)));
  assert.ok(candidates.length > 0, '監査するnon-JavaScript資産が必要です');
  for (const source of candidates) {
    const suites = selectNodeTestSuitesForChangedPaths({ catalog: realCatalog, repositoryRoot, changedPaths: [source] });
    assert.equal(suites.length > 0, !isExcluded(source), `${source} must have a focused suite or explicit non-test classification`);
  }
});

test('manual Electron test suites separate shell, GUI foundations, and feature responsibilities', async () => {
  const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const [realCatalog, testFiles] = await Promise.all([
    readFile(path.join(repositoryRoot, 'tests-node/test-suites.json'), 'utf8').then(JSON.parse),
    discoverNodeTestFiles(path.join(repositoryRoot, 'tests-node')),
  ]);
  const expectedSuites = ['electron-runtime', 'gui-foundation', 'gui-project-session', 'gui-integrations',
    'gui-conversation', 'gui-workflow-feedback', 'gui-crosscutting'];
  const actualSuites = realCatalog.suites.map((suite) => suite.id).filter((id) => expectedSuites.includes(id)).sort();
  assert.deepEqual(actualSuites, [...expectedSuites].sort());
  const cases = [
    ['gui-foundation', 'electron/settings-search.test.js', 'electron/project-delete-contract.test.js'],
    ['gui-project-session', 'electron/project-delete-contract.test.js', 'electron/settings-search.test.js'],
    ['gui-integrations', 'electron/knowledge-note-import-file-adapter.test.js', 'electron/expanded-composer.test.js'],
    ['gui-conversation', 'electron/expanded-composer.test.js', 'electron/mcp-tool-catalog-selection-race.test.js'],
    ['gui-workflow-feedback', 'electron/workflow-progress-feedback.test.js', 'electron/knowledge-note-import-file-adapter.test.js'],
    ['gui-crosscutting', 'electron/gui-smoke-evidence-contract.test.js', 'electron/settings-search.test.js'],
    ['electron-runtime', 'electron/main-composition.test.js', 'electron/settings-search.test.js'],
  ];
  for (const [suiteId, included, excluded] of cases) {
    const selected = selectNodeTestFiles({ catalog: realCatalog, testFiles, suiteId });
    assert.ok(selected.includes(included), `${suiteId} must include ${included}`);
    assert.ok(!selected.includes(excluded), `${suiteId} must exclude ${excluded}`);
  }
});

test('selects only the GUI contract files mapped to an edited Renderer component', () => {
  const granular = { ...catalog, suites: catalog.suites.map((suite) => ({ ...suite,
    source_roots: suite.id === 'electron' ? [] : suite.source_roots,
    source_tests: suite.id === 'electron' ? [
      { path: 'src/electron/settings-search.js', tests: ['electron/settings-search.test.js', 'electron/search-accessibility.test.js'] },
      { path: 'src/electron/session-search-input.js', tests: ['electron/session-search-input.test.js'] },
    ] : [],
  })) };
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  assert.deepEqual(selectNodeTestFilesForChangedPaths({ catalog: granular, testFiles: files, repositoryRoot: root,
    changedPaths: ['src/electron/settings-search.js'] }), ['electron/search-accessibility.test.js', 'electron/settings-search.test.js']);
  assert.deepEqual(selectNodeTestFilesForChangedPaths({ catalog: granular, testFiles: files, repositoryRoot: root,
    changedPaths: ['src/electron/session-search-input.js'] }), ['electron/session-search-input.test.js']);
  assert.deepEqual(selectNodeTestFilesForChangedPaths({ catalog: granular, testFiles: files, repositoryRoot: root,
    changedPaths: ['src/electron'] }), ['electron/search-accessibility.test.js', 'electron/session-search-input.test.js', 'electron/settings-search.test.js']);
});

test('a deleted test file selects its owning suite so remaining regression tests still run', () => {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const remaining = files.filter((file) => file !== 'domain/rules.test.js');
  assert.deepEqual(selectNodeTestFilesForChangedPaths({ catalog, testFiles: remaining, repositoryRoot: root,
    changedPaths: ['tests-node/domain/rules.test.js'] }), ['conversation/store.test.js']);
});

test('rejects missing or multiply-owned tests and unsafe catalog paths', () => {
  assert.throws(() => selectNodeTestFiles({ catalog: { ...catalog, suites: catalog.suites.slice(0, -1) },
    testFiles: files, suiteId: 'all' }), /unassigned/i);
  const overlapping = { ...catalog, suites: catalog.suites.map((suite) => suite.id === 'domain'
    ? { ...suite, roots: [...suite.roots, 'application'] } : suite) };
  assert.throws(() => selectNodeTestFiles({ catalog: overlapping, testFiles: files, suiteId: 'all' }), /multiple suites/i);
  const unsafe = { ...catalog, suites: catalog.suites.map((suite) => suite.id === 'domain'
    ? { ...suite, roots: ['../src'] } : suite) };
  assert.throws(() => selectNodeTestFiles({ catalog: unsafe, testFiles: files, suiteId: 'all' }), /unsafe/i);
  const driveRoot = { ...catalog, suites: catalog.suites.map((suite) => suite.id === 'domain'
    ? { ...suite, roots: ['C:/Windows'] } : suite) };
  assert.throws(() => selectNodeTestFiles({ catalog: driveRoot, testFiles: files, suiteId: 'all' }), /unsafe/i);
  assert.throws(() => selectNodeTestFiles({ catalog, testFiles: [...files, 'C:/outside.test.js'], suiteId: 'all' }), /unsafe/i);
  const incompleteAll = { ...catalog, suites: catalog.suites.map((suite) => suite.id === 'all'
    ? { ...suite, excluded_roots: ['domain/rules.test.js'] } : suite) };
  assert.throws(() => selectNodeTestFiles({ catalog: incompleteAll, testFiles: files, suiteId: 'all' }), /one 'all' suite/i);
});

test('GUI 実行入口は非表示スモークと全GUI suiteを接続し変更時に検査を選ぶ', async () => {
  const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const [runner, orchestration, hidden, realCatalog] = await Promise.all([
    readFile(path.join(repositoryRoot, 'tests-node/run-ui-tests.js'), 'utf8'),
    readFile(path.join(repositoryRoot, 'tests-node/test-infrastructure/gui-test-runner.js'), 'utf8'),
    readFile(path.join(repositoryRoot, 'tests-node/run-electron-hidden-ui-smoke.js'), 'utf8'),
    readFile(path.join(repositoryRoot, 'tests-node/test-suites.json'), 'utf8').then(JSON.parse),
  ]);
  const testFiles = await discoverNodeTestFiles(path.join(repositoryRoot, 'tests-node'));
  assert.match(runner, /id\.startsWith\('gui-'\)/u);
  assert.match(runner, /runGuiTestCommands/u);
  assert.match(orchestration, /run-electron-hidden-ui-smoke\.js/u);
  assert.match(hidden, /conversationBranch/iu);
  for (const source of ['tests-node/run-ui-tests.js', 'tests-node/run-electron-hidden-ui-smoke.js']) {
    assert.ok(selectNodeTestFilesForChangedPaths({ catalog: realCatalog, testFiles, repositoryRoot,
      changedPaths: [source] }).includes('node-test-suite-selection.test.js'));
  }
});
