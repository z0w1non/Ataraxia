import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { connectGuiThemeSelection } from '../../src/electron/gui-theme-selection.js';

function createSelection() {
  let change;
  return { value: 'system', disabled: false,
    addEventListener(name, listener) { assert.equal(name, 'change'); change = listener; },
    change() { return change(); } };
}

test('テーマ保存失敗時は確定済み選択を戻し、描画を変更せず失敗を通知する', async () => {
  const select = createSelection();
  const applied = [];
  const notices = [];
  const controller = connectGuiThemeSelection({ select, save: async () => { throw new Error('disk full'); },
    apply: (theme) => applied.push(theme), notify: (status) => notices.push(status) });
  controller.setCommittedSelection('dark');
  select.value = 'light';
  await select.change();
  assert.equal(select.value, 'dark');
  assert.equal(select.disabled, false);
  assert.deepEqual(applied, []);
  assert.deepEqual(notices, ['failed']);
});

test('テーマ保存成功後だけ確定値と描画を更新する', async () => {
  const select = createSelection();
  const applied = [];
  const notices = [];
  const controller = connectGuiThemeSelection({ select, save: async (selection) => ({ selection }),
    apply: (theme) => applied.push(theme), notify: (status) => notices.push(status) });
  controller.setCommittedSelection('dark');
  select.value = 'light';
  await select.change();
  assert.deepEqual(applied, [{ selection: 'light' }]);
  assert.deepEqual(notices, ['saved']);
  assert.equal(select.value, 'light');
  assert.equal(select.disabled, false);
});

test('保存中の重複変更は追加保存を開始しない', async () => {
  const select = createSelection();
  let finish;
  let saves = 0;
  connectGuiThemeSelection({ select, save: () => { saves += 1; return new Promise((resolve) => { finish = resolve; }); },
    apply() {}, notify() {} }).setCommittedSelection('dark');
  select.value = 'light';
  const pending = select.change();
  assert.equal(select.disabled, true);
  await select.change();
  assert.equal(saves, 1);
  finish({ selection: 'light' });
  await pending;
  assert.equal(select.disabled, false);
});

test('テーマ失敗の診断と実GUI検証は本番の保存経路に接続する', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  const renderer = await readFile(new URL('../../src/electron/project-ui.js', import.meta.url), 'utf8');
  assert.match(main, /onSelectionSaveFailed:[\s\S]{0,250}logger\.writeError\('gui-theme-save-failed', error\)/u);
  assert.match(main, /if \(isGuiSmokeMode\(\) && syntheticThemeSaveFailure\)/u);
  assert.match(main, /!themeFailureResult \|\| !syntheticThemeSaveFailureLogged/u);
  assert.match(renderer, /connectGuiThemeSelection\(\{ select: guiThemeSelect/u);
});
