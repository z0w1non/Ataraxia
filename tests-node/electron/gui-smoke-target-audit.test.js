import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { assessGuiTargetAudit } from '../../src/electron/gui-smoke-target-audit.js';

const view = () => ({ disclosures: { count: 1, undersizedCount: 0, smallestHeight: 44 },
  buttons: { count: 2, undersizedCount: 0, undersizedWidthCount: 0, smallestWidth: 44, smallestHeight: 44 },
  checkboxes: { count: 1, missingLabelCount: 0, undersizedCount: 0, smallestWidth: 44, smallestHeight: 44 },
  forms: { count: 1, undersizedCount: 0, smallestWidth: 44, smallestHeight: 44 } });

test('透過アイコンの最小寸法と通常ボタンの寸法を区別する', () => {
  const audit = { mainView: view(), settingsView: view() };
  Object.assign(audit.mainView.buttons, { compactCount: 1, smallestWidth: 28, smallestHeight: 28 });
  assert.equal(assessGuiTargetAudit(audit), true);
  audit.mainView.buttons.smallestWidth = 20;
  assert.equal(assessGuiTargetAudit(audit), false);
  audit.mainView.buttons.smallestWidth = 28;
  audit.mainView.buttons.compactCount = 0;
  assert.equal(assessGuiTargetAudit(audit), false);
});

test('主画面にチェックボックスがない場合も設定画面の検査は必須とする', () => {
  const audit = { mainView: view(), settingsView: view() };
  audit.mainView.checkboxes = { count: 0, missingLabelCount: 0, undersizedCount: 0, smallestWidth: 0, smallestHeight: 0 };
  assert.equal(assessGuiTargetAudit(audit), true);
  audit.settingsView.checkboxes.count = 0;
  assert.equal(assessGuiTargetAudit(audit), false);
});

test('実測最小寸法が欠落または不足する監査を拒否する', () => {
  for (const group of ['disclosures', 'buttons', 'checkboxes', 'forms']) {
    const audit = { mainView: view(), settingsView: view() };
    audit.mainView[group].smallestHeight = 10;
    assert.equal(assessGuiTargetAudit(audit), false);
    delete audit.mainView[group].smallestHeight;
    assert.equal(assessGuiTargetAudit(audit), false);
  }
});

test('表示・非表示共通の操作対象監査は両画面の不足を拒否する', () => {
  const audit = { mainView: view(), settingsView: view() };
  assert.equal(assessGuiTargetAudit(audit), true);
  for (const screen of ['mainView', 'settingsView']) {
    for (const [group, field] of [['disclosures', 'undersizedCount'], ['buttons', 'undersizedWidthCount'],
      ['buttons', 'undersizedCount'], ['checkboxes', 'missingLabelCount'], ['checkboxes', 'undersizedCount'],
      ['forms', 'undersizedCount']]) {
      const invalid = structuredClone(audit);
      invalid[screen][group][field] = 1;
      assert.equal(assessGuiTargetAudit(invalid), false, `${screen}/${group}/${field}`);
    }
  }
});

test('操作対象が取得できない監査を成功扱いしない', () => {
  const audit = { mainView: view(), settingsView: view() };
  audit.settingsView.buttons.count = 0;
  assert.equal(assessGuiTargetAudit(audit), false);
  assert.equal(assessGuiTargetAudit({}), false);
});

test('共有ボタンへアイコンを追加しても共通操作スタイルを失わない', async () => {
  for (const file of ['conversation-entry-renderer.js', 'model-parameter-fields.js', 'project-ui.js']) {
    const source = await readFile(new URL(`../../src/electron/${file}`, import.meta.url), 'utf8');
    assert.doesNotMatch(source, /\.className\s*=\s*['"]button-with-icon['"]/u, file);
  }
});
