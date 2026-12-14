import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { discoverNodeTestFiles, parseNodeTestArguments, parseNodeTestSuiteArguments, selectNodeTestFiles, selectNodeTestFilesForChangedPaths, selectNodeTestSuitesForChangedPaths } from './node-test-suite-selection.js';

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

test('Node test catalog classifies every real test file exactly once', async () => {
  const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const testRoot = path.join(repositoryRoot, 'tests-node');
  const [realCatalog, realFiles] = await Promise.all([
    readFile(path.join(testRoot, 'test-suites.json'), 'utf8').then(JSON.parse),
    discoverNodeTestFiles(testRoot),
  ]);
  const selected = realCatalog.suites.filter((suite) => suite.id !== 'all')
    .flatMap((suite) => selectNodeTestFiles({ catalog: realCatalog, testFiles: realFiles, suiteId: suite.id }));
  assert.deepEqual([...selected].sort(), [...realFiles].sort());
  assert.equal(new Set(selected).size, realFiles.length);
  for (const suite of realCatalog.suites.filter((entry) => entry.id !== 'all')) {
    for (const mapping of suite.source_tests ?? []) {
      for (const file of mapping.tests) {
        assert.ok(realFiles.includes(file), `${mapping.path} maps to a missing test file: ${file}`);
        assert.ok(selectNodeTestFiles({ catalog: realCatalog, testFiles: realFiles, suiteId: suite.id }).includes(file),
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
          assert.ok(selectNodeTestFiles({ catalog: realCatalog, testFiles: realFiles, suiteId: suite.id }).includes(derivedTest),
            `${sourcePath} maps to a test outside ${suite.id}`);
        }
      }
    }
  }
  assert.deepEqual(selectNodeTestSuitesForChangedPaths({ catalog: realCatalog, repositoryRoot,
    changedPaths: ['locales/electron-ui-static-en.json'] }), ['gui-crosscutting', 'gui-foundation']);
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
  assert.deepEqual(selectNodeTestFilesForChangedPaths({ catalog: realCatalog, testFiles: realFiles, repositoryRoot,
    changedPaths: ['tests-node/electron/gui-smoke-report.js'] }), ['electron/gui-smoke-report.test.js']);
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
