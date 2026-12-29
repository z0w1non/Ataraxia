import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { valueForChangedStructuredSchema } from '../../src/electron/structured-definition-editor.js';
import { structuredStateSaveFeedback } from '../../src/electron/structured-state-ui.js';

const read = (path) => readFile(new URL('../../' + path, import.meta.url), 'utf8');

test('型の変更時に初期値を新しい型に合わせ、互換値と兄弟項目を保持する', () => {
  assert.equal(valueForChangedStructuredSchema({ type: 'integer' }, ''), 0);
  assert.equal(valueForChangedStructuredSchema({ type: 'number', maximum: -2 }, 'old'), -2);
  assert.equal(valueForChangedStructuredSchema({ type: 'boolean' }, true), true);
  const schema = { type: 'object', properties: { title: { type: 'string' }, count: { type: 'integer' } }, required: ['count'] };
  assert.deepEqual(valueForChangedStructuredSchema(schema, { title: 'keep', count: '' }), { title: 'keep', count: 0 });
});

test('保存失敗時に初期値、入力、版の競合を区別する', () => {
  const translate = value => value;
  assert.match(structuredStateSaveFeedback({ code: 'STRUCTURED_STATE_INITIAL_VALUE', index: 2 }, translate), /初期値.*2/u);
  assert.match(structuredStateSaveFeedback({ code: 'STRUCTURED_STATE_INVALID' }, translate), /規則ID/u);
  assert.match(structuredStateSaveFeedback(new Error('Error invoking remote method: Structured state has changed.'), translate), /画面を開き直/u);
  assert.match(structuredStateSaveFeedback(new Error('unavailable'), translate), /保存できません/u);
});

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
