import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { discoverNodeTestFiles, getNodeTestSuiteOwners, selectNodeTestSuitesForChangedPaths } from './node-test-suite-selection.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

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

test('PowerShell legacy cases are all recorded once with explicit audit state', async () => {
  const { readLegacyCases, validateLegacyTestCrosswalk } = await import('./legacy-test-crosswalk.js');
  const source = await readFile(path.join(root, 'tests', 'run_tests.ps1'), 'utf8');
  const crosswalk = JSON.parse(await readFile(path.join(root, 'tests-node', 'legacy-test-crosswalk.json'), 'utf8'));
  const cases = readLegacyCases(source);
  assert.equal(cases.length, 392);
  assert.deepEqual(await validateLegacyTestCrosswalk(cases, crosswalk, root), {
    total: 392, unreviewed: 0, partial: 12, covered: 365, retired: 15,
  });
});

test('all partial legacy cases are assigned once to a concrete development-plan item', async () => {
  const crosswalk = JSON.parse(await readFile(path.join(root, 'tests-node', 'legacy-test-crosswalk.json'), 'utf8'));
  const plan = await readFile(path.join(root, 'docs', 'DEVELOPMENT_PLAN.md'), 'utf8');
  const allocation = plan.split(/\r?\n/u).filter((line) => /^\|\s*優先項目[1-5]\s*\|/u.test(line));
  const assignments = allocation.flatMap((line) => {
    const [, item, references] = line.match(/^\|\s*優先項目([1-5])\s*\|\s*([^|]+)\|/u) ?? [];
    return [...(references ?? '').matchAll(/LTC-\d{4}/gu)].map(([id]) => ({ id, item }));
  });
  const partialIds = crosswalk.cases.filter((entry) => entry.audit_state === 'partial').map((entry) => entry.id).sort();
  const assignedIds = assignments.map(({ id }) => id).sort();
  assert.deepEqual(assignedIds, partialIds, '部分対応を漏れなく一つの計画項目へ割り当ててください');
  assert.equal(new Set(assignedIds).size, assignedIds.length, '部分対応IDを複数項目へ重複割当てしないでください');
  assert.ok(assignments.every(({ item }) => /^[1-5]$/u.test(item)), '各IDの担当優先項目を特定してください');
});

test('legacy test references resolve to one focused suite and smoke sources resolve through the catalog', async () => {
  const catalog = JSON.parse(await readFile(path.join(root, 'tests-node', 'test-suites.json'), 'utf8'));
  const crosswalk = JSON.parse(await readFile(path.join(root, 'tests-node', 'legacy-test-crosswalk.json'), 'utf8'));
  const testFiles = await discoverNodeTestFiles(path.join(root, 'tests-node'));
  for (const entry of crosswalk.cases.filter((item) => item.audit_state !== 'retired')) {
    for (const reference of entry.test_refs ?? []) {
      const testFile = reference.path.slice('tests-node/'.length);
      assert.ok(testFiles.includes(testFile), `${entry.id} points to an undiscovered Node test`);
      const owners = getNodeTestSuiteOwners({ catalog, testFile });
      assert.equal(owners.length, 1, `${entry.id} must map to exactly one focused suite`);
    }
    for (const reference of entry.smoke_refs ?? []) {
      const suites = selectNodeTestSuitesForChangedPaths({ catalog, repositoryRoot: root, changedPaths: [reference.path] });
      assert.ok(suites.length > 0, `${entry.id} smoke source has no suite mapping`);
    }
  }
  const profileConnectionCase = crosswalk.cases.find((entry) => entry.id === 'LTC-0002');
  const profileConnectionSuites = [...new Set(profileConnectionCase.test_refs.flatMap(({ path: refPath }) =>
    getNodeTestSuiteOwners({ catalog, testFile: refPath.slice('tests-node/'.length) })))].sort();
  assert.deepEqual(profileConnectionSuites, ['application', 'platform']);
  for (const suite of catalog.suites.filter((item) => item.id !== 'all')) {
    for (const mapping of suite.source_tests ?? []) {
      const selected = selectNodeTestSuitesForChangedPaths({ catalog, repositoryRoot: root,
        changedPaths: [mapping.path] });
      assert.ok(selected.includes(suite.id), `${mapping.path} does not select its declared ${suite.id} suite`);
    }
    for (const mapping of suite.source_test_roots ?? []) {
      const selected = selectNodeTestSuitesForChangedPaths({ catalog, repositoryRoot: root,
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
    const selected = selectNodeTestSuitesForChangedPaths({ catalog, repositoryRoot: root, changedPaths: [changedPath] });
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
  assert.match(workflow, /Run PowerShell 7 migration reference suite/u);
  assert.match(workflow, /run_tests\.ps1/u);
  assert.doesNotMatch(workflow, /run_dual_powershell_tests|run_windows_powershell_51_compatibility/u);
  for (const id of ['LTC-0264', 'LTC-0265', 'LTC-0266', 'LTC-0267']) {
    assert.equal(byId.get(id).audit_state, 'retired', `${id}のWPF専用経路を復活させない`);
    assert.match(byId.get(id).gap, /Electron/u, `${id}の移行後の扱いを記録してください`);
  }
  assert.equal(byId.get('LTC-0263').audit_state, 'covered');
  assert.equal(byId.get('LTC-0263').test_refs.length, 2);
});

test('legacy case source changes cannot silently drift the crosswalk', async () => {
  const { readLegacyCases, validateLegacyTestCrosswalk } = await import('./legacy-test-crosswalk.js');
  const cases = readLegacyCases(await readFile(path.join(root, 'tests', 'run_tests.ps1'), 'utf8'));
  const crosswalk = JSON.parse(await readFile(path.join(root, 'tests-node', 'legacy-test-crosswalk.json'), 'utf8'));
  crosswalk.cases[0].source_line += 1;
  await assert.rejects(validateLegacyTestCrosswalk(cases, crosswalk, root), /stale/u);
});

test('partial and retired legacy cases require explicit reasons', async () => {
  const { readLegacyCases, validateLegacyTestCrosswalk } = await import('./legacy-test-crosswalk.js');
  const cases = readLegacyCases(await readFile(path.join(root, 'tests', 'run_tests.ps1'), 'utf8'));
  const baseline = JSON.parse(await readFile(path.join(root, 'tests-node', 'legacy-test-crosswalk.json'), 'utf8'));
  const partial = structuredClone(baseline);
  partial.cases[1].audit_state = 'partial';
  partial.cases[1].gap = 'one explicit missing behavior';
  assert.deepEqual(await validateLegacyTestCrosswalk(cases, partial, root), {
    total: 392, unreviewed: 0, partial: 13, covered: 364, retired: 15,
  });
  delete partial.cases[1].gap;
  await assert.rejects(validateLegacyTestCrosswalk(cases, partial, root), /gap or retirement reason/u);

  const retired = structuredClone(baseline);
  retired.cases[1].audit_state = 'retired';
  retired.cases[1].gap = 'user-facing behavior was intentionally removed';
  delete retired.cases[1].test_refs;
  assert.deepEqual(await validateLegacyTestCrosswalk(cases, retired, root), {
    total: 392, unreviewed: 0, partial: 12, covered: 364, retired: 16,
  });
});

test('covered GUI cases require an existing explicit integration smoke gate', async () => {
  const { readLegacyCases, validateLegacyTestCrosswalk } = await import('./legacy-test-crosswalk.js');
  const cases = readLegacyCases(await readFile(path.join(root, 'tests', 'run_tests.ps1'), 'utf8'));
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
  assert.deepEqual(await validateLegacyTestCrosswalk(cases, crosswalk, root), {
    total: 392, unreviewed: 0, partial: 12, covered: 365, retired: 15,
  });
  entry.smoke_refs[0].command = 'npm run smoke:audio-transcription-loopback';
  await assert.rejects(validateLegacyTestCrosswalk(cases, crosswalk, root), /smoke.*gate/u);
  entry.smoke_refs[0].command = 'npm run smoke:electron';
  entry.smoke_refs[0].gate = 'missing-gui-smoke-gate';
  await assert.rejects(validateLegacyTestCrosswalk(cases, crosswalk, root), /smoke.*gate/u);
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
