import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = (name) => readFile(path.join(root, name), 'utf8');

test('旧WPFアダプターの機能別置換先と現役参照を棚卸しし削除を保留する', async () => {
  const factories = JSON.parse(await read('tests-node/fixtures/legacy-wpf-control-migration.json'));
  const supplements = JSON.parse(await read('tests-node/fixtures/legacy-wpf-adapter-supplements.json'));
  const adapters = (await readdir(path.join(root, 'scripts/adapters'))).filter((name) => /^Wpf.*Adapter\.ps1$/u.test(name));
  const covered = new Set([...factories.map(({ adapter }) => adapter), ...supplements.map(({ adapter }) => adapter)]);
  assert.deepEqual([...covered].sort(), adapters.sort(), '未分類の旧アダプターを残さない');
  const startup = await read('scripts/Start-AtaraxiaGui.ps1');
  for (const adapter of adapters) assert.ok(startup.includes(`adapters/${adapter}`), adapter);
  for (const entry of supplements) {
    assert.equal(entry.disposition, 'retained_reference', entry.adapter);
    assert.ok(entry.responsibility && entry.removal_condition && entry.restore, entry.adapter);
    assert.ok((await read(entry.owner)).length, entry.owner);
    assert.ok((await read(entry.test)).includes(`test('${entry.title}'`), entry.adapter);
  }
});

test('旧GUI整理台帳は残存する起動・検査参照と現行の検証先を示す', async () => {
  const audit = await read('docs/NODEJS_MIGRATION_TRACEABILITY.md');
  for (const entry of [
    { adapter: 'WpfSettingsSearchAdapter.ps1', owner: 'src/electron/settings-search.js',
      test: 'tests-node/electron/settings-search.test.js', token: 'connectSettingsSearch' },
    { adapter: 'WpfSessionBranchMapAdapter.ps1', owner: 'src/electron/session-branch-map-renderer.js',
      test: 'tests-node/electron/session-branch-navigation-ui-contract.test.js', token: 'renderSessionBranchMapList' },
  ]) {
    const adapterPath = 'scripts/adapters/' + entry.adapter;
    for (const reference of ['scripts/Start-AtaraxiaGui.ps1', 'tests/run_tests.ps1', 'tests/run_wpf_control_tests.ps1']) {
      assert.ok((await read(reference)).includes(entry.adapter), reference + ': ' + entry.adapter);
      assert.ok(audit.includes(reference), reference);
    }
    for (const reference of [adapterPath, entry.owner, entry.test]) assert.ok(audit.includes(reference), reference);
    assert.ok((await read(entry.owner)).includes(entry.token), entry.owner);
    assert.ok((await read(entry.test)).includes('test('), entry.test);
  }
  assert.ok((await read('tests/test-suites.json')).includes('scripts/adapters/WpfSessionBranchMapAdapter.ps1'));
});

test('旧WPF動的生成要素は現行の担当と振る舞いテストへ漏れなく対応付ける', async () => {
  const files = (await readdir(path.join(root, 'scripts/adapters')))
    .filter((name) => /^Wpf.*Adapter\.ps1$/u.test(name));
  const factories = [];
  for (const file of files) {
    const source = await read(`scripts/adapters/${file}`);
    for (const match of source.matchAll(/^function (New-AtaraxiaWpf\w+)/gmu)) factories.push([match[1], file]);
  }
  const inventory = JSON.parse(await read('tests-node/fixtures/legacy-wpf-control-migration.json'));
  assert.deepEqual(inventory.map(({ factory, adapter }) => [factory, adapter]).sort(), factories.sort());
  for (const entry of inventory) {
    assert.ok(entry.responsibility && entry.owner && entry.test && entry.title, entry.factory);
    assert.ok(['application', 'smoke-contract', 'presentation-contract'].includes(entry.evidence), entry.factory);
    assert.ok((await read(entry.owner)).length, entry.factory);
    const testSource = await read(entry.test);
    assert.ok(testSource.includes(`test('${entry.title}'`) || testSource.includes(`test("${entry.title}"`),
      `${entry.factory}: 対応テストが見つかりません`);
  }
});

test('旧WPF名前付き操作要素は現行表示先候補または未照合理由を持つ', async () => {
  const xaml = await read('scripts/presentation/AtaraxiaWindow.xaml');
  const types = 'Button|CheckBox|ComboBox|Expander|ListBox|ListView|MenuItem|PasswordBox|RadioButton|Slider|TabItem|TextBox|ToggleButton|TreeView|TreeViewItem';
  const controls = [...xaml.matchAll(new RegExp(`<(${types})\\b[^>]*\\bx:Name="([^"]+)"`, 'gu'))]
    .map((match) => [match[2], match[1]]);
  const inventory = JSON.parse(await read('tests-node/fixtures/legacy-wpf-named-controls.json'));
  assert.deepEqual(inventory.map(({ name, type }) => [name, type]).sort(), controls.sort());
  for (const entry of inventory) {
    if (entry.target) {
      assert.ok((await read(entry.target.file)).includes(entry.target.token), entry.name);
    } else {
      assert.ok(entry.gap, entry.name);
    }
  }
});

test('旧状態コピー・回答展開・MCP資格情報は現行の操作先と振る舞いテストを持つ', async () => {
  const inventory = JSON.parse(await read('tests-node/fixtures/legacy-wpf-named-controls.json'));
  for (const [name, file, token, testFile, title] of [
    ['CopyStatus', 'src/electron/index.html', 'id="operation-toast-copy"', 'tests-node/electron/operation-toast.test.js',
      'Toastのコピーは表示中の文面だけを渡し操作中は自動消去を保留する'],
    ['ReportExpander', 'src/electron/conversation-entry-renderer.js', "createUiControlElement(document, 'details')",
      'tests-node/electron/conversation-rendering.test.js', '複数の回答では最後のロール結果だけを展開し、過去の回答は閉じる'],
    ['ManageMcpCredentials', 'src/electron/index.html', 'id="mcp-bearer-save"',
      'tests-node/platform/mcp-credential-vault.test.js', 'stores only encrypted credential bytes bound to the canonical server endpoint'],
  ]) {
    assert.deepEqual(inventory.find((entry) => entry.name === name)?.target, { file, token }, name);
    const source = await read(testFile);
    assert.ok(source.includes(title), name);
  }
});

test('旧メディア選択の現行経路は選択後に対象セッションへ処理を渡す', async () => {
  const inventory = JSON.parse(await read('tests-node/fixtures/legacy-wpf-named-controls.json'));
  const entry = inventory.find(({ name }) => name === 'SelectedMediaSelector');
  assert.deepEqual(entry?.target, { file: 'src/electron/project-ui.js', token: 'async function runWorkspaceMediaTool(kind)' });
  assert.ok(entry.gap, '旧選択一覧と現行ファイル選択の違いを記録する');
  const renderer = await read(entry.target.file);
  const operation = renderer.slice(renderer.indexOf(entry.target.token), renderer.indexOf("mediaCaptionRun.addEventListener('click'"));
  assert.match(operation, /pickWorkspaceFile\(source\.projectName, source\.sessionId, kind\)/u);
  assert.match(operation, /if \(!media\)/u);
  assert.match(operation, /captionImage\(media, request\)/u);
  assert.match(operation, /transcribeAudio\(media, request\)/u);
  assert.match(operation, /selectionRevision !== sessionSelectionRevision/u);
});

test('旧開閉ボタンはテンプレート内部の所有型を区別する', async () => {
  const xaml = await read('scripts/presentation/AtaraxiaWindow.xaml');
  const inventory = JSON.parse(await read('tests-node/fixtures/legacy-wpf-named-controls.json'));
  for (const [name, owner] of [['ExpandToggle', 'Expander'], ['Expander', 'TreeViewItem']]) {
    const index = xaml.indexOf(`x:Name="${name}"`);
    const start = xaml.lastIndexOf('<ControlTemplate ', index);
    assert.ok(index > start && start >= 0);
    assert.ok(xaml.slice(start, index).startsWith(`<ControlTemplate TargetType="{x:Type ${owner}}"`));
    const entry = inventory.find((item) => item.name === name);
    assert.equal(entry.template_owner, owner);
    assert.ok(entry.gap, '独立した現行操作への対応を断定しない');
  }
});

test('旧設定・タスク入力の置換先と振る舞いの検証根拠を区別する', async () => {
  const inventory = JSON.parse(await read('tests-node/fixtures/legacy-wpf-named-controls.json'));
  for (const name of ['ExpandToggle', 'Expander', 'RuntimeConfig', 'BrowseConfig', 'TaskName', 'Workspace', 'BrowseTask', 'BrowseWorkspace']) {
    const entry = inventory.find((item) => item.name === name);
    assert.ok(entry?.gap && entry.replacement, name);
    const { owner, token, test: testFile, title } = entry.replacement;
    assert.ok((await read(owner)).includes(token), name);
    assert.ok((await read(testFile)).includes(`test('${title}'`), name);
  }
});
