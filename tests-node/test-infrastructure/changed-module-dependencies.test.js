import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { readFile } from 'node:fs/promises';
import { createModuleSpecifierReader } from './changed-module-dependencies.js';

test('TypeScriptの型だけの依存をJavaScript利用元とテストまで追跡する', () => {
  const sources = new Map([
    ['src/domain/contracts.ts', 'export interface Contract { value: number }'],
    ['src/domain/service.js', "/** @typedef {import('./contracts.js').Contract} Contract */\nexport const value = 1;"],
    ['tests-node/domain/service.test.js', "import { value } from '../../src/domain/service.js';"],
    ['tests-node/domain/other.test.js', 'export const other = 1;'],
  ]);
  assert.deepEqual(findDependentTests({ sources, changedPaths: ['src/domain/contracts.ts'] }), ['domain/service.test.js']);
});

test('逆依存の解析結果は同じ内容だけ共有し変更後は再解析する', () => {
  let parses = 0;
  const read = createModuleSpecifierReader((source) => { parses += 1; return [source]; });
  assert.deepEqual(read('first'), ['first']);
  assert.deepEqual(read('first'), ['first']);
  assert.deepEqual(read('second'), ['second']);
  assert.equal(parses, 2);
});

test('監査済みの文字列fixtureは全件復帰を起こし変更時だけ再監査する', async () => {
  const file = 'tests-node/test-infrastructure/legacy-source-classification.test.js';
  const source = await readFile(new URL('./legacy-source-classification.test.js', import.meta.url), 'utf8');
  assert.deepEqual(findUnboundedRuntimeImports(new Map([[file, source]])), []);
  assert.deepEqual(findUnboundedRuntimeImports(new Map([[file, source + '\\n']])), [file]);
});

test('監査した固定ローダーと文字列fixtureも変更時は再監査する', async () => {
  for (const file of ['electron/project-bridge.test.js', 'run-electron-runtime-smoke.js', 'run-electron-gui-smoke.js',
    'run-electron-hidden-ui-smoke.js', 'run-electron-node-suite.js', 'test-infrastructure/test-detection-evaluation.test.js',
    'react-migration-electron.cjs', 'run-react-migration-comparison.js', 'run-vite-trial.js', 'vite-trial-electron.cjs']) {
    const source = await readFile(new URL('../' + file, import.meta.url), 'utf8');
    const path = 'tests-node/' + file;
    assert.deepEqual(findUnboundedRuntimeImports(new Map([[path, source]])), []);
    assert.deepEqual(findUnboundedRuntimeImports(new Map([[path, source + '\\n']])), [path]);
  }
});

test('関連変更の一括選択は局所テストを合併し共有変更を含むと全件を維持する', () => {
  const sources = new Map([
    ['src/a.js', 'export const a = 1;'],
    ['src/b.js', 'export const b = 2;'],
    ['tests-node/a.test.js', "import { a } from '../src/a.js';"],
    ['tests-node/b.test.js', "import { b } from '../src/b.js';"],
  ]);
  const first = findDependentTests({ sources, changedPaths: ['src/a.js'] });
  const second = findDependentTests({ sources, changedPaths: ['src/b.js'] });
  const grouped = findDependentTests({ sources, changedPaths: ['src/a.js', 'src/b.js'] });
  assert.deepEqual(grouped, [...new Set([...first, ...second])].sort());
  const all = ['a.test.js', 'b.test.js', 'other.test.js'];
  const selection = { suites: ['domain'], files: grouped, fallback: false };
  assert.deepEqual(widenForSharedChangedDependencies(selection, all, ['src/electron/styles.css']).files, all);
});

test('共有変更は全件へ戻し局所変更は選択を維持する', () => {
  const sources = new Map([
    ['src/shared.js', 'export const value = 1;'],
    ['src/a.js', "import { value } from './shared.js';"],
    ['src/b.js', "import { value } from './shared.js';"],
    ['src/local.js', 'export const local = 1;'],
  ]);
  const shared = findSharedChangedDependencies({ sources, changedPaths: ['src/shared.js', 'src/local.js'] });
  assert.deepEqual(shared, ['src/shared.js']);
  const selection = { suites: ['domain'], files: ['a.test.js'], fallback: false };
  assert.equal(widenForSharedChangedDependencies(selection, ['a.test.js', 'b.test.js'], []), selection);
  assert.deepEqual(widenForSharedChangedDependencies(selection, ['a.test.js', 'b.test.js'], shared),
    { suites: ['all'], files: ['a.test.js', 'b.test.js'], fallback: true });
  assert.deepEqual(findSharedChangedDependencies({ sources, changedPaths: ['locales/ja.json', 'src/electron/styles.css', 'src/electron/project-ipc.js'] }),
    ['locales/ja.json', 'src/electron/project-ipc.js', 'src/electron/styles.css']);
});

test('GUI検査補助は監査済みの二つの利用元だけなら局所選択し追加利用元で全件へ戻す', () => {
  const target = 'src/electron/gui-smoke-settings-drawers.js';
  const source = "import { inspect } from './gui-smoke-settings-drawers.js';";
  const sources = new Map([[target, 'export const inspect = 1;'],
    ['src/electron/main.js', source], ['src/electron/gui-smoke-feature-port.js', source]]);
  assert.deepEqual(findSharedChangedDependencies({ sources, changedPaths: [target] }), []);
  sources.set('src/electron/another.js', source);
  assert.deepEqual(findSharedChangedDependencies({ sources, changedPaths: [target] }), [target]);
  const other = 'src/electron/other.js';
  sources.set(other, 'export const inspect = 1;');
  sources.set('src/electron/main.js', source + " import './other.js';");
  sources.set('src/electron/gui-smoke-feature-port.js', source + " import './other.js';");
  assert.deepEqual(findSharedChangedDependencies({ sources, changedPaths: [other] }), [other]);
});

test('実行時に解決する未確定の製品依存は全件検証の理由として報告する', () => {
  const sources = new Map([
    ['src/domain/loader.js', ['const module = await ', 'import', '(modulePath);'].join('')],
    ['src/domain/fixed.js', "await import('./fixed-dependency.js');"],
    ['tests-node/example.test.js', "await import('./fixed.js');"],
  ]);
  assert.deepEqual(findUnboundedRuntimeImports(sources), ['src/domain/loader.js']);
  const selection = { suites: ['domain'], files: ['a.test.js'], fallback: false };
  assert.deepEqual(widenForUnboundedRuntimeImports(selection, ['a.test.js', 'b.test.js'], ['src/domain/loader.js']),
    { suites: ['all'], files: ['a.test.js', 'b.test.js'], fallback: true });
  assert.equal(widenForUnboundedRuntimeImports(selection, ['a.test.js'], []), selection);
  sources.set('src/domain/loader.js', "await import('./fixed.js');");
  assert.deepEqual(findUnboundedRuntimeImports(sources), []);
  sources.set('tests-node/example.test.js', ['await ', 'import', '(modulePath);'].join(''));
  assert.deepEqual(findUnboundedRuntimeImports(sources), ['tests-node/example.test.js']);
  sources.clear();
  sources.set('src/platform/lmstudio-sdk-tokenizer-adapter.js', ['create', 'Require', '(runtimePath);'].join(''));
  assert.deepEqual(findUnboundedRuntimeImports(sources), ['src/platform/lmstudio-sdk-tokenizer-adapter.js']);
});
import { buildModuleImporters, discoverModuleSources, findDependentTests, describeTestSelection, dependencyCacheKey, findDependentTestsWithCache, findUnboundedRuntimeImports, widenForUnboundedRuntimeImports,
  assessTestSelection, findSharedChangedDependencies, widenForSharedChangedDependencies } from './changed-module-dependencies.js';
import { discoverNodeTestFiles } from '../node-test-suite-selection.js';

test('明示対応と逆依存の選択理由を重複なく保持する', () => {
  assert.deepEqual(describeTestSelection(['a.test.js', 'b.test.js'], ['b.test.js', 'c.test.js']), [
    { file: 'a.test.js', reasons: ['明示対応'] },
    { file: 'b.test.js', reasons: ['明示対応', '逆依存'] },
    { file: 'c.test.js', reasons: ['逆依存'] },
  ]);
});

test('変更選択の比較は期待テストの欠落と全件に対する選択数を報告する', () => {
  assert.deepEqual(assessTestSelection({ selected: ['a', 'b', 'b'], expected: ['b', 'c'], inventoryCount: 5 }),
    { selected_count: 2, inventory_count: 5, missing: ['c'], passed: false });
  assert.equal(assessTestSelection({ selected: ['a'], expected: ['a'], inventoryCount: 5 }).passed, true);
});

test('依存解析の指紋は順序に依存せず内容変更・追加・削除・対象変更を区別する', () => {
  const sources = new Map([['src/a.js', 'a'], ['src/b.js', 'b']]);
  const key = (entries, changed = ['src/a.js']) => dependencyCacheKey({ sources: new Map(entries), changedPaths: changed });
  const entries = [...sources];
  assert.equal(key(entries), key(entries.toReversed()));
  assert.notEqual(key(entries), key([['src/a.js', 'changed'], entries[1]]));
  assert.notEqual(key(entries), key(entries.slice(1)));
  assert.notEqual(key(entries), key([...entries, ['src/c.js', 'c']]));
  assert.notEqual(key(entries), key(entries, ['src/b.js']));
});

test('依存解析の保存結果は一致時だけ再利用し破損時は再解析する', async () => {
  let saved;
  const cache = { read: async () => saved, write: async (entry) => { saved = entry; } };
  const sources = new Map([['src/a.js', ''], ['tests-node/a.test.js', "import '../src/a.js';"]]);
  const options = { sources, changedPaths: ['src/a.js'], cache };
  assert.deepEqual(await findDependentTestsWithCache(options), { files: ['a.test.js'], cacheHit: false });
  assert.deepEqual(await findDependentTestsWithCache(options), { files: ['a.test.js'], cacheHit: true });
  saved = { ...saved, files: [] };
  assert.deepEqual(await findDependentTestsWithCache(options), { files: ['a.test.js'], cacheHit: false });
  saved = { ...saved, files: null };
  assert.deepEqual(await findDependentTestsWithCache(options), { files: ['a.test.js'], cacheHit: false });
  sources.delete('tests-node/a.test.js');
  assert.deepEqual(await findDependentTestsWithCache(options), { files: [], cacheHit: false });
  assert.deepEqual(await findDependentTestsWithCache({ ...options, cache: {
    async read() { throw new Error('read failed'); }, async write() { throw new Error('write failed'); },
  } }), { files: [], cacheHit: false });
});

test('HTML と CSS の間接参照から関連テストを選択する', () => {
  const sources = new Map([
    ['src/electron/index.html', '<link rel="stylesheet" href="./styles.css">'],
    ['src/electron/styles.css', '@import "./theme.css";'],
    ['src/electron/theme.css', '.icon { background: url("./icons/send.svg"); }'],
    ['tests-node/electron/view.test.js', "new URL('../../src/electron/index.html', import.meta.url);"],
    ['tests-node/electron/other.test.js', "new URL('../../src/electron/other.css', import.meta.url);"],
  ]);
  assert.deepEqual(findDependentTests({ sources, changedPaths: ['src/electron/icons/send.svg'] }), ['electron/view.test.js']);
  assert.deepEqual(findDependentTests({ sources, changedPaths: ['src/electron/theme.css'] }), ['electron/view.test.js']);
});

test('ディレクトリ列挙を使う検査は配下の変更と削除を選択する', () => {
  const sources = new Map([
    ['tests-node/electron/inventory.test.js', `const directory = fileURLToPath(new URL('../../src/electron/', import.meta.url));
      const entries = await readdir(directory); `],
    ['src/electron/view.js', ''],
    ['src/domain/rule.js', ''],
  ]);
  assert.deepEqual(findDependentTests({ sources, changedPaths: ['src/electron/view.js'] }), ['electron/inventory.test.js']);
  assert.deepEqual(findDependentTests({ sources, changedPaths: ['src/electron/deleted.js'] }), ['electron/inventory.test.js']);
  assert.deepEqual(findDependentTests({ sources, changedPaths: ['src/domain/rule.js'] }), []);
});

test('変更した共有モジュールを間接的に使う別suiteのテストも選ぶ', () => {
  const sources = new Map([
    ['src/domain/rule.js', 'export const rule = 1;'],
    ['src/application/use.js', "export { rule } from '../domain/rule.js';"],
    ['tests-node/helpers.js', "export * from '../src/application/use.js';"],
    ['tests-node/application/use.test.js', "import '../helpers.js';"],
    ['tests-node/domain/rule.test.js', "import '../../src/domain/rule.js';"],
    ['tests-node/domain/other.test.js', "import '../../src/domain/other.js';"],
    ['src/domain/other.js', 'export const other = 2;'],
  ]);
  assert.deepEqual(findDependentTests({ sources, changedPaths: ['src/domain/rule.js'] }),
    ['application/use.test.js', 'domain/rule.test.js']);
});

test('循環依存を終了させ削除されたモジュールへの参照も選ぶ', () => {
  const sources = new Map([
    ['src/a.js', "import './b.js';"],
    ['src/b.js', "import './a.js'; import './deleted.js';"],
    ['tests-node/a.test.js', "import '../src/a.js';"],
  ]);
  assert.deepEqual(findDependentTests({ sources, changedPaths: ['src/deleted.js'] }), ['a.test.js']);
  assert.deepEqual(findDependentTests({ sources, changedPaths: ['src/unrelated.js'] }), []);
});

test('import.meta.url を基準に読むソースを変更した場合も参照テストを選ぶ', () => {
  const sources = new Map([
    ['src/electron/view.js', 'export const view = 1;'],
    ['tests-node/helpers.js', "export const viewUrl = new URL('../src/electron/view.js', import.meta.url);"],
    ['tests-node/electron/view-contract.test.js', "import { viewUrl } from '../helpers.js';"],
    ['tests-node/electron/other.test.js', "new URL('https://example.test/view.js', import.meta.url);"],
  ]);
  assert.deepEqual(findDependentTests({ sources, changedPaths: ['src/electron/view.js'] }), ['electron/view-contract.test.js']);
  sources.delete('src/electron/view.js');
  assert.deepEqual(findDependentTests({ sources, changedPaths: ['src/electron/view.js'] }), ['electron/view-contract.test.js']);
});

test('URLのファイル名だけが補間される参照は同じディレクトリの変更を選ぶ', () => {
  const sources = new Map([
    ['tests-node/domain/check.test.js', 'readFile(new URL(`../../src/domain/${file}`, import.meta.url));'],
    ['tests-node/electron/check.test.js', 'readFile(new URL(`../../src/electron/${name}.js`, import.meta.url));'],
    ['tests-node/other.test.js', 'readFile(new URL(`../../${directory}/${file}`, import.meta.url));'],
    ['src/domain/rule.js', ''], ['src/electron/view.js', ''],
  ]);
  assert.deepEqual(findDependentTests({ sources, changedPaths: ['src/domain/rule.js'] }), ['domain/check.test.js']);
  assert.deepEqual(findDependentTests({ sources, changedPaths: ['src/electron/view.js'] }), ['electron/check.test.js']);
  assert.deepEqual(findDependentTests({ sources, changedPaths: ['src/electron/view.css'] }), []);
  sources.delete('src/domain/rule.js');
  assert.deepEqual(findDependentTests({ sources, changedPaths: ['src/domain/rule.js'] }), ['domain/check.test.js']);
});

test('HTML・CSS・JSONのURL参照も変更テストの逆依存に含める', () => {
  const sources = new Map([
    ['src/electron/view.js', "export const style = new URL('./styles.css', import.meta.url);"],
    ['tests-node/electron/view.test.js', "import '../../src/electron/view.js';"],
    ['tests-node/electron/html.test.js', "readFile(new URL('../../src/electron/index.html', import.meta.url));"],
    ['tests-node/domain/config.test.js', "readFile(new URL('../../configs/roles.json', import.meta.url));"],
  ]);
  assert.deepEqual(findDependentTests({ sources, changedPaths: [
    'src/electron/styles.css', 'src/electron/index.html', 'configs/roles.json',
  ] }), ['domain/config.test.js', 'electron/html.test.js', 'electron/view.test.js']);
});

test('リポジトリルートと確認できるpath.join参照だけを逆依存に含める', () => {
  const sources = new Map([
    ['tests-node/electron/root.test.js', `const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
      readFile(path.join(root, 'src/electron/index.html'));`],
    ['tests-node/electron/other.test.js', `const root = getOtherRoot(); readFile(path.join(root, 'src/electron/index.html'));`],
  ]);
  assert.deepEqual(findDependentTests({ sources, changedPaths: ['src/electron/index.html'] }), ['electron/root.test.js']);
});

test('複数の固定パス要素を結合した参照も逆依存に含める', () => {
  const sources = new Map([
    ['tests-node/config.test.js', `const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
      readFile(path.join(repositoryRoot, 'configs', 'nested', 'settings.json'));`],
    ['tests-node/other.test.js', `const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
      readFile(path.join(repositoryRoot, 'configs', dynamicName));`],
  ]);
  assert.deepEqual(findDependentTests({ sources, changedPaths: ['configs/nested/settings.json'] }), ['config.test.js']);
  assert.deepEqual(findDependentTests({ sources, changedPaths: ['configs/nested/other.json'] }), []);
});

test('ルート基準の読取で名前を渡す設定テンプレートの変更を逆依存に含める', () => {
  const sources = new Map([
    ['tests-node/template.test.js', `const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
      const readTemplate = (name) => readFile(path.join(repositoryRoot, 'configs', name), 'utf8');`],
    ['tests-node/unknown.test.js', `const repositoryRoot = getOtherRoot();
      readFile(path.join(repositoryRoot, 'configs', name), 'utf8');`],
  ]);
  assert.deepEqual(findDependentTests({ sources, changedPaths: ['configs/role-contracts.json'] }), ['template.test.js']);
  assert.deepEqual(findDependentTests({ sources, changedPaths: ['configs/new.json'] }), ['template.test.js']);
  assert.deepEqual(findDependentTests({ sources, changedPaths: ['configs/nested/other.json'] }), []);
  assert.deepEqual(findDependentTests({ sources, changedPaths: ['locales/ja.json'] }), []);
});

test('ルート基準の動的な言語JSON名は同じディレクトリのJSON変更を逆依存に含める', () => {
  const sources = new Map([
    ['tests-node/cli.test.js', `const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
      readFile(path.join(repositoryRoot, 'locales', \`\${localeName}.json\`));`],
    ['tests-node/other.test.js', `const repositoryRoot = getOtherRoot();
      readFile(path.join(repositoryRoot, 'locales', \`\${localeName}.json\`));`],
  ]);
  assert.deepEqual(findDependentTests({ sources, changedPaths: ['locales/ja.json'] }), ['cli.test.js']);
  assert.deepEqual(findDependentTests({ sources, changedPaths: ['locales/notes.txt'] }), []);
  assert.deepEqual(findDependentTests({ sources, changedPaths: ['locales/nested/ja.json'] }), []);
});

test('リポジトリ基準URLとディレクトリ列挙の変更を逆依存に含める', () => {
  const sources = new Map([
    ['tests-node/platform/catalog.test.js', `const root = new URL('../../', import.meta.url);
      readFile(new URL('configs/roles.json', root)); readdir(new URL('data/default-user/sysprompt/', root));`],
    ['tests-node/platform/other.test.js', `const root = new URL('https://example.test/');
      readFile(new URL('configs/roles.json', root));`],
  ]);
  assert.deepEqual(findDependentTests({ sources, changedPaths: ['configs/roles.json'] }), ['platform/catalog.test.js']);
  assert.deepEqual(findDependentTests({ sources, changedPaths: ['data/default-user/sysprompt/new.json'] }), ['platform/catalog.test.js']);
  assert.deepEqual(findDependentTests({ sources, changedPaths: ['data/default-user/other.json'] }), []);
});

test('文字列連結の固定ディレクトリを持つURLは削除ファイルも逆依存に含める', () => {
  const sources = new Map([
    ['tests-node/legacy.test.js', "new URL('../tests/' + name, import.meta.url);"],
    ['tests-node/json.test.js', "new URL('../configs/' + name + '.json', import.meta.url);"],
    ['tests-node/other.test.js', "new URL(prefix + name, import.meta.url);"],
    ['tests-node/external.test.js', "new URL('https://example.test/' + name, import.meta.url);"],
  ]);
  assert.deepEqual(findDependentTests({ sources, changedPaths: ['tests/run_tests.ps1'] }), ['legacy.test.js']);
  assert.deepEqual(findDependentTests({ sources, changedPaths: ['configs/roles.json'] }), ['json.test.js']);
  assert.deepEqual(findDependentTests({ sources, changedPaths: ['configs/roles.txt'] }), []);
  assert.deepEqual(findDependentTests({ sources, changedPaths: ['tests/nested/file.ps1'] }), []);
});

test('Electron画面のdocument.baseURIを使うロールアイコンの変更を追跡する', () => {
  const sources = new Map([
    ['src/electron/main.js', "new URL('../../assets/role-icons/' + entry.role + '.svg', document.baseURI);"],
    ['tests-node/electron/main.test.js', "import '../../src/electron/main.js';"],
    ['src/platform/other.js', "new URL('../../assets/role-icons/' + name + '.svg', document.baseURI);"],
    ['tests-node/platform/other.test.js', "import '../../src/platform/other.js';"],
  ]);
  assert.deepEqual(findDependentTests({ sources, changedPaths: ['assets/role-icons/executor.svg'] }), ['electron/main.test.js']);
  assert.deepEqual(findDependentTests({ sources, changedPaths: ['assets/role-icons/removed.svg'] }), ['electron/main.test.js']);
  assert.deepEqual(findDependentTests({ sources, changedPaths: ['assets/role-icons/nested/other.svg'] }), []);
  assert.deepEqual(findDependentTests({ sources, changedPaths: ['assets/role-icons/executor.txt'] }), []);
});

test('実リポジトリの共有fixtureとDomain依存を複数suiteにわたり検出する', async () => {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
  const sources = await discoverModuleSources(root);
  const smokeTargets = ['display-settings', 'model-parameters', 'model-presets', 'model-profiles', 'media', 'mcp-tools']
    .map((name) => `src/electron/gui-smoke-${name}.js`);
  assert.deepEqual(findSharedChangedDependencies({ sources, changedPaths: smokeTargets }), []);
  const withExtraConsumer = new Map(sources);
  withExtraConsumer.set('src/electron/new-smoke-consumer.js', "import './gui-smoke-display-settings.js';");
  assert.deepEqual(findSharedChangedDependencies({ sources: withExtraConsumer, changedPaths: [smokeTargets[0]] }), [smokeTargets[0]]);
  // 同じソース集合に対する逆依存表を一度だけ構築する。
  // ソース外の参照先も含め、検査する変更パスを一度だけ登録する。
  const externalPaths = [
    'locales/ja.json',
    'locales/en.json',
    'assets/ui-icons/chevron-right.svg',
    'assets/role-icons/executor.svg',
    'config.json',
    'data/default-user/sysprompt/executor.json',
    'tests-node/fixtures/legacy-powershell-test-inventory.json',
  ];
  const importers = buildModuleImporters({ sources, changedPaths: externalPaths });
  for (const locale of ['locales/ja.json', 'locales/en.json']) {
    const localeTests = findDependentTests({ sources, importers, changedPaths: [locale] });
    assert.ok(localeTests.includes('application/cli-session-integration.test.js'), locale);
    assert.ok(localeTests.includes('platform/node-cli-smoke-contract.test.js'), locale);
  }
  const fixtureTests = findDependentTests({ sources, importers, changedPaths: ['tests-node/fixtures/stored-zip.js'] });
  assert.ok(fixtureTests.includes('platform/conversation-import-file-reader.test.js'));
  assert.ok(fixtureTests.includes('electron/conversation-import-file-adapter.test.js'));
  const domainTests = findDependentTests({ sources, importers, changedPaths: ['src/domain/verification-criteria.js'] });
  assert.ok(domainTests.includes('application/workspace-execution-application.test.js'));
  assert.ok(domainTests.includes('domain/verification-criteria.test.js'));
  const dynamicDomainTests = findDependentTests({ sources, importers, changedPaths: ['src/domain/mcp-server.js'] });
  assert.ok(dynamicDomainTests.includes('domain/ip-address.test.js'));
  assert.ok(dynamicDomainTests.includes('domain/platform-byte-api-boundary.test.js'));
  const projectTests = findDependentTests({ sources, importers, changedPaths: ['src/application/project-store.js'] });
  const sessionTests = findDependentTests({ sources, importers, changedPaths: ['src/application/session-store.js'] });
  assert.ok(projectTests.includes('projects/project-store.test.js'));
  assert.ok(sessionTests.includes('projects/session-store.test.js'));
  const styleTests = findDependentTests({ sources, importers, changedPaths: ['src/electron/styles.css'] });
  const iconTests = findDependentTests({ sources, importers, changedPaths: ['assets/ui-icons/chevron-right.svg'] });
  const roleIconTests = findDependentTests({ sources, importers, changedPaths: ['assets/role-icons/executor.svg'] });
  assert.ok(roleIconTests.includes('electron/gui-smoke-evidence-contract.test.js'), '画面基準のロールアイコン変更をGUI契約へ伝播する');
  assert.match(sources.get('src/electron/main.js'), /loadFile\(mainDocumentPath\)/u);
  assert.match(sources.get('src/electron/main.js'), /mainDocumentPath = nodePaths\.join\(currentDirectory, 'index\.html'\)/u);
  const htmlTests = findDependentTests({ sources, importers, changedPaths: ['src/electron/index.html'] });
  const splitPathTests = findDependentTests({ sources, importers, changedPaths: ['src/electron/main.js'] });
  assert.ok(splitPathTests.includes('application/json-repair-document-validator.test.js'), 'Composition rootの実検査を選択する');
  const validatorTests = findDependentTests({ sources, importers, changedPaths: ['src/application/json-repair-document-validator.js'] });
  assert.ok(validatorTests.includes('domain/json-repair-document.test.js')
    && validatorTests.includes('domain/json-repair-records.test.js'), '修復検証器を使う各実検査を選択する');
  const catalogTests = findDependentTests({ sources, importers, changedPaths: ['config.json'] });
  assert.ok(catalogTests.includes('platform/node-runtime-legacy-boundary.test.js'), 'ルートURLの実テストを選択する');
  const defaultConfigTests = findDependentTests({ sources, importers, changedPaths: ['config.json'] });
  assert.ok(defaultConfigTests.includes('domain/json-repair-document.test.js'), '可変名で既定設定を読む実テストを選択する');
  assert.ok(defaultConfigTests.includes('application/json-repair-document-validator.test.js'), '検証側の実テストも選択する');
  const promptTests = findDependentTests({ sources, importers, changedPaths: ['data/default-user/sysprompt/executor.json'] });
  assert.ok(promptTests.includes('platform/node-runtime-legacy-boundary.test.js'), '列挙したプロンプトの実テストを選択する');
  const legacyTests = findDependentTests({ sources, importers, changedPaths: ['tests-node/fixtures/legacy-powershell-test-inventory.json'] });
  assert.ok(legacyTests.includes('legacy-test-crosswalk.test.js'), '履歴台帳の変更を選択する');
  assert.ok(styleTests.includes('electron/conversation-reading-layout.test.js'));
  assert.ok(iconTests.includes('electron/conversation-reading-layout.test.js'));
  assert.ok(iconTests.includes('electron/conversation-presentation-contract.test.js'));
  assert.ok(htmlTests.includes('electron/conversation-presentation-contract.test.js'));
  assert.ok(htmlTests.includes('electron/application-config-ui-coverage.test.js'));
  assert.ok(htmlTests.includes('electron/confirmation-dialog-pending-feedback.test.js'));
  const inventory = await discoverNodeTestFiles(path.join(root, 'tests-node'));
  const missing = inventory.filter((file) => !sources.has(`tests-node/${file}`));
  assert.deepEqual(missing, [], '変更依存探索は実行対象の全テストを含める');
});
