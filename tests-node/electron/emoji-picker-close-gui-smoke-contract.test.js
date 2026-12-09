import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const source = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
const runner = await readFile(new URL('../run-electron-gui-smoke.js', import.meta.url), 'utf8');
const start = source.indexOf('const emojiDialog = document.querySelector(\'#emoji-picker-dialog\');');
const end = source.indexOf('const settingsCancelDraft =', start);
const flow = source.slice(start, end);

test('emoji pickerの明示取消は下書き・caretを保ち、focusを戻して送信しない', () => {
  assert.match(flow, /emojiOpenButton\.click\(\)[\s\S]*?emojiPickerClose\.click\(\)[\s\S]*?emojiOpenButton\.click\(\)[\s\S]*?button\.dataset\.emoji === '🤔'/u,
    'pickerを実際に開き、閉じるbuttonを押した後に再度開いて選択してください');
  assert.match(flow, /emojiDialogClosedByCloseButton/u, '閉じる操作でdialogが閉じた結果を確認してください');
  assert.match(flow, /emojiCancelPreservedDraft[\s\S]*?emojiCancelReturnedFocus[\s\S]*?emojiCancelDidNotSubmit/u,
    '取消前後の下書き・caret・focus・送信なしを確認してください');
  assert.match(source, /emojiPickerClosePreservesDraftAndFocus: keyboardShortcutGuiResult\.emojiPickerClosePreservesDraftAndFocus/u,
    '取消結果をGUI smoke合否へ伝えてください');
  assert.match(runner, /emojiPickerClosePreservesDraftAndFocus: result\.emojiPickerClosePreservesDraftAndFocus/u,
    '取消結果をsummaryへ記録してください');
});
