import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const source = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
const runner = await readFile(new URL('../run-electron-gui-smoke.js', import.meta.url), 'utf8');
const start = source.indexOf('const emojiDialog = document.querySelector(\'#emoji-picker-dialog\');');
const end = source.indexOf('const settingsCancelDraft =', start);
const flow = source.slice(start, end);

test('emoji pickerの明示取消は下書き・caretを保ち、focusを戻して送信しない', () => {
  assert.match(flow, /emojiOpenButton\.click\(\)[\s\S]*?emojiPickerClose\.click\(\)[\s\S]*?emojiOpenButton\.click\(\)[\s\S]*?emojiOptions\]\.forEach\(/u,
    'pickerを実際に開き、閉じるbuttonを押した後、再度開いて全選択肢を操作してください');
  assert.match(flow, /emojiDialogClosedByCloseButton/u, '閉じる操作でdialogが閉じた結果を確認してください');
  assert.match(flow, /emojiCancelPreservedDraft[\s\S]*?emojiCancelReturnedFocus[\s\S]*?emojiCancelDidNotSubmit/u,
    '取消前後の下書き・caret・focus・送信なしを確認してください');
  assert.match(source, /emojiPickerClosePreservesDraftAndFocus: keyboardShortcutGuiResult\.emojiPickerClosePreservesDraftAndFocus/u,
    '取消結果をGUI smoke合否へ伝えてください');
  assert.match(runner, /emojiPickerClosePreservesDraftAndFocus: result\.emojiPickerClosePreservesDraftAndFocus/u,
    '取消結果をsummaryへ記録してください');
});

test('emoji pickerは全選択肢を実操作し挿入・caret・focus・未送信を確認する', () => {
  assert.match(flow, /const emojiSelectionResults = \[\];[\s\S]{0,300}emojiOptions\]\.forEach\(/u,
    '一つの代表emojiだけでなく表示する全選択肢を操作してください');
  assert.match(flow, /inserted:\s*composer\.value\s*===\s*'prefix '\s*\+\s*emoji\s*\+\s*' suffix'[\s\S]{0,300}caretRestored:[\s\S]{0,220}focusReturned:[\s\S]{0,220}dialogClosed:/u,
    '各emoji操作で選択範囲への挿入、caret、focus、dialog終了を確認してください');
  assert.match(flow, /emojiSelectionResults\.length\s*===\s*emojiOptions\.length[\s\S]{0,180}emojiSelectionResults\.every\(/u,
    '全選択肢の操作結果をsmoke合否へ集約してください');
});
