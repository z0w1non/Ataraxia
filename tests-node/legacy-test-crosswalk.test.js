import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { discoverNodeTestFiles, createNodeTestSuiteSelector } from './node-test-suite-selection.js';
import { createLegacySourceSnapshot, validateLegacyTestCrosswalk as validateCrosswalk } from './legacy-test-crosswalk.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const readInventory = async () => JSON.parse(await readFile(path.join(root, 'tests-node/fixtures/legacy-powershell-test-inventory.json'), 'utf8'));
const sourceSnapshot = createLegacySourceSnapshot();
const validateCurrentCrosswalk = (cases, crosswalk) => validateCrosswalk(cases, crosswalk, root, { sourceSnapshot });

test('台帳のソース索引は同じ監査内で共有し新しい監査では変更を読み直す', async () => {
  const { createLegacySourceSnapshot } = await import('./legacy-test-crosswalk.js');
  let reads = 0;
  let source = "test('first', () => {});";
  const readSource = async () => { reads += 1; return source; };
  const snapshot = createLegacySourceSnapshot(readSource);
  assert.equal((await snapshot.declarationsAt('example')).has('first'), true);
  source = "test('second', () => {});";
  assert.equal((await snapshot.declarationsAt('example')).has('first'), true);
  assert.equal(reads, 1);
  assert.equal((await createLegacySourceSnapshot(readSource).declarationsAt('example')).has('second'), true);
  assert.equal(reads, 2);
});

test('台帳は同じ検証内で同一ソースを一度だけ読み無効宣言を拒否する', async () => {
  const { validateLegacyTestCrosswalk } = await import('./legacy-test-crosswalk.js');
  const cases = [{ line: 1, title: 'one' }, { line: 2, title: 'two' }];
  const crosswalk = { schema_version: 1, cases: cases.map((entry, index) => ({
    id: 'LTC-000' + (index + 1), source_line: entry.line, legacy_title: entry.title, audit_state: 'covered',
    test_refs: [{ path: 'tests-node/example.test.js', title: entry.title }],
  })) };
  let reads = 0;
  const readSource = async () => { reads++; return "test('one', () => {});\ntest('two', () => {});"; };
  assert.equal((await validateLegacyTestCrosswalk(cases, crosswalk, root, { readSource })).covered, 2);
  assert.equal(reads, 1);
  await assert.rejects(validateLegacyTestCrosswalk(cases, crosswalk, root, {
    readSource: async () => "test('one', () => {});\ntest.skip('two', () => {});",
  }), /absent or disabled/u);
});

test('移行根拠にはコメント・文字列・明示的に無効なテストを使えない', async () => {
  const { hasActiveLegacyTestDeclaration } = await import('./legacy-test-crosswalk.js');
  const title = 'sample';
  for (const source of ["// test('sample', () => {});", "/*\ntest('sample', () => {});\n*/",
    "const text = `\ntest('sample', () => {});\n`;", "test.skip('sample', () => {});",
    "test('sample', { skip: true }, () => {});", "test('sample', { todo: 'later' }, () => {});"]) {
    assert.equal(hasActiveLegacyTestDeclaration(source, title), false, source);
  }
  assert.equal(hasActiveLegacyTestDeclaration("test('sample', () => {});", title), true);
  assert.equal(hasActiveLegacyTestDeclaration("test('sample', { skip: !enabled }, () => {});", title), true);
  assert.equal(hasActiveLegacyTestDeclaration("test('sample-other', () => {});", title), false);
});

test('宣言索引は単独照合と一致しコメント・無効宣言・引用符を区別する', async () => {
  const { indexActiveLegacyTestDeclarations, hasActiveLegacyTestDeclaration } = await import('./legacy-test-crosswalk.js');
  const source = [
    "// test('comment', () => {});",
    "const text = `test('string', () => {});`;",
    "test('skipped', { skip: true }, () => {});",
    "test('todo', { todo: 'later' }, () => {});",
    'test("title with \' quote", () => {});',
    "test( 'active', { skip: !enabled }, () => {});",
    "test('duplicate', { skip: true }, () => {});",
    "test('duplicate', () => {});",
  ].join('\n');
  const index = indexActiveLegacyTestDeclarations(source);
  for (const title of ['comment', 'string', 'skipped', 'todo', "title with ' quote", 'active', 'duplicate', 'missing']) {
    assert.equal(index.has(title), hasActiveLegacyTestDeclaration(source, title), title);
  }
});

test('PowerShell legacy cases are all recorded once with explicit audit state', async () => {
  const crosswalk = JSON.parse(await readFile(path.join(root, 'tests-node', 'legacy-test-crosswalk.json'), 'utf8'));
  const cases = await readInventory();
  assert.equal(cases.length, 392);
  assert.deepEqual(await validateCurrentCrosswalk(cases, crosswalk), {
    total: 392, unreviewed: 0, partial: 0, covered: 343, retired: 49,
  });
});

test('廃止した移行残作業は理由と旧未達記録を保持する', async () => {
  const crosswalk = JSON.parse(await readFile(path.join(root, 'tests-node', 'legacy-test-crosswalk.json'), 'utf8'));
  const history = await readFile(path.join(root, 'docs', 'DEVELOPMENT_EXECUTION_HISTORY.md'), 'utf8');
  assert.match(history, /従来計画は終了。対象外9領域を分母から除くため/u);
  assert.equal(crosswalk.cases.filter((entry) => entry.audit_state === 'partial').length, 0);
  const waived = crosswalk.cases.filter((entry) => entry.gap?.includes('ユーザー指示により残作業を廃止'));
  assert.equal(waived.length, 10);
  assert.ok(waived.every((entry) => entry.audit_state === 'retired' && entry.gap.includes('廃止時点の未達記録')));
});

test('legacy test references resolve to one focused suite and smoke sources resolve through the catalog', async () => {
  const catalog = JSON.parse(await readFile(path.join(root, 'tests-node', 'test-suites.json'), 'utf8'));
  const selector = createNodeTestSuiteSelector(catalog);
  const crosswalk = JSON.parse(await readFile(path.join(root, 'tests-node', 'legacy-test-crosswalk.json'), 'utf8'));
  const testFiles = await discoverNodeTestFiles(path.join(root, 'tests-node'));
  for (const entry of crosswalk.cases.filter((item) => item.audit_state !== 'retired')) {
    for (const reference of entry.test_refs ?? []) {
      const testFile = reference.path.slice('tests-node/'.length);
      assert.ok(testFiles.includes(testFile), `${entry.id} points to an undiscovered Node test`);
      const owners = selector.owners(testFile);
      assert.equal(owners.length, 1, `${entry.id} must map to exactly one focused suite`);
    }
    for (const reference of entry.smoke_refs ?? []) {
      const suites = selector.suitesForChanges({ repositoryRoot: root, changedPaths: [reference.path] });
      assert.ok(suites.length > 0, `${entry.id} smoke source has no suite mapping`);
    }
  }
  const profileConnectionCase = crosswalk.cases.find((entry) => entry.id === 'LTC-0002');
  const profileConnectionSuites = [...new Set(profileConnectionCase.test_refs.flatMap(({ path: refPath }) =>
    selector.owners(refPath.slice('tests-node/'.length))))].sort();
  assert.deepEqual(profileConnectionSuites, ['application', 'platform']);
  for (const suite of catalog.suites.filter((item) => item.id !== 'all')) {
    for (const mapping of suite.source_tests ?? []) {
      const selected = selector.suitesForChanges({ repositoryRoot: root,
        changedPaths: [mapping.path] });
      assert.ok(selected.includes(suite.id), `${mapping.path} does not select its declared ${suite.id} suite`);
    }
    for (const mapping of suite.source_test_roots ?? []) {
      const selected = selector.suitesForChanges({ repositoryRoot: root,
        changedPaths: [mapping.source] });
      assert.ok(selected.includes(suite.id), `${mapping.source} does not select its declared ${suite.id} suite`);
    }
  }
  async function listSourceFiles(directory) {
    const result = [];
    for (const entry of await readdir(directory, { withFileTypes: true })) {
      const entryPath = path.join(directory, entry.name);
      if (entry.isDirectory()) result.push(...await listSourceFiles(entryPath));
      else if (entry.isFile()) result.push(entryPath);
    }
    return result;
  }
  for (const sourcePath of await listSourceFiles(path.join(root, 'src'))) {
    const changedPath = path.relative(root, sourcePath).split(path.sep).join('/');
    const selected = selector.suitesForChanges({ repositoryRoot: root, changedPaths: [changedPath] });
    assert.ok(selected.length > 0, `${changedPath} has no source-change test suite`);
  }
});

test('PowerShell/WPF専用のテスト起動・表示機構は移行理由を付けて個別に廃止記録する', async () => {
  const crosswalk = JSON.parse(await readFile(path.join(root, 'tests-node', 'legacy-test-crosswalk.json'), 'utf8'));
  const byId = new Map(crosswalk.cases.map((entry) => [entry.id, entry]));
  assert.equal(byId.get('LTC-0262').audit_state, 'retired');
  assert.match(byId.get('LTC-0262').gap, /PowerShell旧版は使用しない/u);
  assert.match(byId.get('LTC-0262').gap, /互換レーンと二重実行wrapperを廃止した/u);
  for (const file of ['run_dual_powershell_tests.ps1', 'run_windows_powershell_51_compatibility.ps1']) {
    assert.equal(await readFile(path.join(root, 'tests', file), 'utf8').then(() => true, () => false), false,
      `${file} must be removed because it starts the retired root launcher under Windows PowerShell 5.1`);
  }
  const workflow = await readFile(path.join(root, '.github', 'workflows', 'node-platform-tests.yml'), 'utf8');
  assert.doesNotMatch(workflow, /run_tests\.ps1|run_dual_powershell_tests|run_windows_powershell_51_compatibility/u);
  for (const id of ['LTC-0264', 'LTC-0265', 'LTC-0266', 'LTC-0267']) {
    assert.equal(byId.get(id).audit_state, 'retired', `${id}のWPF専用経路を復活させない`);
    assert.match(byId.get(id).gap, /Electron/u, `${id}の移行後の扱いを記録してください`);
  }
  assert.equal(byId.get('LTC-0263').audit_state, 'covered');
  assert.equal(byId.get('LTC-0263').test_refs.length, 2);
});

test('legacy case source changes cannot silently drift the crosswalk', async () => {
  const cases = await readInventory();
  const crosswalk = JSON.parse(await readFile(path.join(root, 'tests-node', 'legacy-test-crosswalk.json'), 'utf8'));
  crosswalk.cases[0].source_line += 1;
  await assert.rejects(validateCurrentCrosswalk(cases, crosswalk), /stale/u);
});

test('partial and retired legacy cases require explicit reasons', async () => {
  const cases = await readInventory();
  const baseline = JSON.parse(await readFile(path.join(root, 'tests-node', 'legacy-test-crosswalk.json'), 'utf8'));
  const partial = structuredClone(baseline);
  partial.cases[1].audit_state = 'partial';
  partial.cases[1].gap = 'one explicit missing behavior';
  assert.deepEqual(await validateCurrentCrosswalk(cases, partial), {
    total: 392, unreviewed: 0, partial: 1, covered: 342, retired: 49,
  });
  delete partial.cases[1].gap;
  await assert.rejects(validateCurrentCrosswalk(cases, partial), /gap or retirement reason/u);

  const retired = structuredClone(baseline);
  retired.cases[1].audit_state = 'retired';
  retired.cases[1].gap = 'user-facing behavior was intentionally removed';
  delete retired.cases[1].test_refs;
  assert.deepEqual(await validateCurrentCrosswalk(cases, retired), {
    total: 392, unreviewed: 0, partial: 0, covered: 342, retired: 50,
  });
});

test('covered GUI cases require an existing explicit integration smoke gate', async () => {
  const cases = await readInventory();
  const crosswalk = JSON.parse(await readFile(path.join(root, 'tests-node', 'legacy-test-crosswalk.json'), 'utf8'));
  const entry = crosswalk.cases[8];
  entry.audit_state = 'covered';
  entry.test_refs = [{
    path: 'tests-node/electron/media-prompt-language-gui-smoke-contract.test.js',
    title: 'メディア補助入力は実GUIからcaption・transcription adapterまで届く',
  }];
  entry.smoke_refs = [{
    command: 'npm run smoke:electron', path: 'src/electron/main.js',
    gate: 'workspaceAudioTranscriptShownAndExplicitlyInserted',
  }];
  assert.deepEqual(await validateCurrentCrosswalk(cases, crosswalk), {
    total: 392, unreviewed: 0, partial: 0, covered: 343, retired: 49,
  });
  entry.smoke_refs[0].command = 'npm run smoke:audio-transcription-loopback';
  await assert.rejects(validateCurrentCrosswalk(cases, crosswalk), /smoke.*gate/u);
  entry.smoke_refs[0].command = 'npm run smoke:electron';
  entry.smoke_refs[0].gate = 'missing-gui-smoke-gate';
  await assert.rejects(validateCurrentCrosswalk(cases, crosswalk), /smoke.*gate/u);
});

test('移行台帳のGUIスモークは実際の起動入口と報告経路へ接続される', async () => {
  const read = (name) => readFile(path.join(root, name), 'utf8');
  const [manifest, wrapper, gui, packaged, bootstrap, runtime, native] = await Promise.all([
    read('package.json'), read('tests-node/run-smoke-and-prune.js'), read('tests-node/run-electron-gui-smoke.js'),
    read('tests-node/run-packaged-electron-smoke.js'), read('src/electron/bootstrap.js'),
    read('src/electron/bootstrap-runtime.js'), read('tests-node/run-native-picker-smoke.js'),
  ]);
  assert.equal(JSON.parse(manifest).main, 'src/electron/bootstrap.js');
  assert.match(wrapper, /'run-electron-gui-smoke\.js'/u);
  assert.match(wrapper, /'run-packaged-electron-smoke\.js'/u);
  assert.match(gui, /from '\.\/electron\/gui-smoke-report\.js'/u);
  assert.match(packaged, /'run-electron-gui-smoke\.js'/u);
  assert.match(bootstrap, /import\('\.\/main\.js'\)/u);
  assert.match(runtime, /await loadMain\(\)/u);
  assert.match(native, /'native-picker-probe\.js'/u);
  assert.match(native, /from '\.\/native-picker-evidence\.js'/u);
});
