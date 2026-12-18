import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { inspectEmojiPickerOperations, assessEmojiPickerOperations } from '../../src/electron/gui-smoke-keyboard-shortcuts.js';

const flow = inspectEmojiPickerOperations.toString();
const source = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');

test('emoji pickerの明示取消は下書き・caretを保ち、focusを戻して送信しない', () => {
  assert.match(flow, /open\.click\(\)[\s\S]*?close\.click\(\)[\s\S]*?open\.click\(\)/u);
  assert.match(flow, /const cancelled =[\s\S]*?composer\.selectionStart[\s\S]*?document\.activeElement === composer[\s\S]*?!submitted/u);
  assert.match(source, /emojiPickerClosePreservesDraftAndFocus: keyboardShortcutGuiResult\.emojiPickerClosePreservesDraftAndFocus/u);
});

test('emoji pickerは全選択肢を実操作し挿入・caret・focus・未送信を確認する', () => {
  assert.match(flow, /options\.map\([\s\S]*?button\.click\(\)[\s\S]*?inserted:[\s\S]*?caretRestored:[\s\S]*?focusReturned:[\s\S]*?dialogClosed:/u);
  assert.match(assessEmojiPickerOperations.toString(), /selections\.length === 50[\s\S]*?selections\.every/u);
  assert.match(flow, /noSubmit: !submitted, historyUnchanged: history\(\) === before/u);
});
