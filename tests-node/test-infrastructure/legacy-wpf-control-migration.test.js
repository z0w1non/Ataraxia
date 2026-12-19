import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = (name) => readFile(path.join(root, name), 'utf8');

test('旧GUIの対応台帳は現行の所有モジュールとテストを指す', async () => {
  const factories = JSON.parse(await read('tests-node/fixtures/legacy-wpf-control-migration.json'));
  const supplements = JSON.parse(await read('tests-node/fixtures/legacy-wpf-adapter-supplements.json'));
  assert.equal(new Set(factories.map(({ factory }) => factory)).size, factories.length);
  for (const entry of [...factories, ...supplements]) {
    assert.ok(entry.responsibility && entry.owner && entry.test && entry.title, entry.adapter);
    assert.ok((await read(entry.owner)).length, entry.adapter);
    const source = await read(entry.test);
    assert.ok(source.includes("test('" + entry.title + "'") || source.includes('test("' + entry.title + '"'), entry.adapter);
  }
});

test('旧GUI名前付き操作の移行先と未対応理由を記録する', async () => {
  const inventory = JSON.parse(await read('tests-node/fixtures/legacy-wpf-named-controls.json'));
  assert.equal(new Set(inventory.map(({ name }) => name)).size, inventory.length);
  for (const entry of inventory) {
    if (entry.target) assert.ok((await read(entry.target.file)).includes(entry.target.token), entry.name);
    else assert.ok(entry.gap, entry.name);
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

test('旧開閉ボタンの所有型を履歴台帳で区別する', async () => {
  const inventory = JSON.parse(await read('tests-node/fixtures/legacy-wpf-named-controls.json'));
  for (const [name, owner] of [['ExpandToggle', 'Expander'], ['Expander', 'TreeViewItem']]) {
    const entry = inventory.find((item) => item.name === name);
    assert.equal(entry.template_owner, owner);
    assert.ok(entry.gap);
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
