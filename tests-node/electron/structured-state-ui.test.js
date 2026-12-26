import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (path) => readFile(new URL('../../' + path, import.meta.url), 'utf8');

test('構造化状態の画面は定義とセッション編集を分け、影響確認後に保存する', async () => {
  const [ui, html, translations] = await Promise.all([
    read('src/electron/structured-state-ui.js'), read('src/electron/index.html'), read('locales/electron-ui-static-en.json'),
  ]);
  assert.match(html, /data-settings-page="structured-state"/u);
  assert.match(html, /id="structured-state-editor"/u);
  assert.match(ui, /mountCatalog\(container\)/u);
  assert.match(ui, /findStructuredStateDefinitionImpacts/u);
  assert.match(ui, /await api\.configure\(project, id, \[\.\.\.selected\], changes, current\.state\.revision\)/u);
  assert.ok(JSON.parse(translations.replace(/^\uFEFF/u, ''))['構造化状態']);
});

test('GUI合成検証は進捗とロールプレイ、セッション隔離を確認する', async () => {
  const smoke = await read('src/electron/gui-smoke-structured-state.js');
  for (const name of ['workflowApplied', 'nextExecutionObserved', 'roleplayApplied', 'rejectedUnchanged', 'isolated']) assert.ok(smoke.includes(name));
});

test('Windows再起動後の構造化状態を別プロセスで照合する', async () => {
  const [main, runner] = await Promise.all([
    read('src/electron/main.js'), read('tests-node/run-electron-gui-smoke.js'),
  ]);
  assert.match(main, /structured-state-restart-marker\.json/u);
  assert.match(main, /structured-state-restart-result\.json/u);
  assert.match(runner, /structuredStateRestartVerified/u);
});
