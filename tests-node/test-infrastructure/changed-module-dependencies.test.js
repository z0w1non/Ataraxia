import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { discoverModuleSources, findDependentTests } from './changed-module-dependencies.js';
import { discoverNodeTestFiles } from '../node-test-suite-selection.js';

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

test('実リポジトリの共有fixtureとDomain依存を複数suiteにわたり検出する', async () => {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
  const sources = await discoverModuleSources(root);
  for (const locale of ['locales/ja.json', 'locales/en.json']) {
    const localeTests = findDependentTests({ sources, changedPaths: [locale] });
    assert.ok(localeTests.includes('application/cli-session-integration.test.js'), locale);
    assert.ok(localeTests.includes('platform/node-cli-smoke-contract.test.js'), locale);
  }
  const fixtureTests = findDependentTests({ sources, changedPaths: ['tests-node/fixtures/stored-zip.js'] });
  assert.ok(fixtureTests.includes('platform/conversation-import-file-reader.test.js'));
  assert.ok(fixtureTests.includes('electron/conversation-import-file-adapter.test.js'));
  const domainTests = findDependentTests({ sources, changedPaths: ['src/domain/verification-criteria.js'] });
  assert.ok(domainTests.includes('application/workspace-execution-application.test.js'));
  assert.ok(domainTests.includes('domain/verification-criteria.test.js'));
  const projectTests = findDependentTests({ sources, changedPaths: ['src/application/project-store.js'] });
  const sessionTests = findDependentTests({ sources, changedPaths: ['src/application/session-store.js'] });
  assert.ok(projectTests.includes('projects/project-store.test.js'));
  assert.ok(sessionTests.includes('projects/session-store.test.js'));
  const styleTests = findDependentTests({ sources, changedPaths: ['src/electron/styles.css'] });
  const iconTests = findDependentTests({ sources, changedPaths: ['assets/ui-icons/chevron-right.svg'] });
  const htmlTests = findDependentTests({ sources, changedPaths: ['src/electron/index.html'] });
  const splitPathTests = findDependentTests({ sources, changedPaths: ['src/electron/main.js'] });
  assert.ok(splitPathTests.includes('domain/json-repair-document.test.js'), '分割された固定パスの実テストを選択する');
  const catalogTests = findDependentTests({ sources, changedPaths: ['configs/role-contracts.json'] });
  assert.ok(catalogTests.includes('platform/node-runtime-legacy-boundary.test.js'), 'ルートURLの実テストを選択する');
  const promptTests = findDependentTests({ sources, changedPaths: ['data/default-user/sysprompt/executor.json'] });
  assert.ok(promptTests.includes('platform/node-runtime-legacy-boundary.test.js'), '列挙したプロンプトの実テストを選択する');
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
