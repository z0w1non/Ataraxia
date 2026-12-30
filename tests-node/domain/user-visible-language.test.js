import test from 'node:test';
import assert from 'node:assert/strict';
import { assertUserVisibleLanguage } from '../../src/domain/user-visible-language.js';

test('英語指定では日本語中の英字だけで言語検査を通さない', () => {
  assert.throws(() => assertUserVisibleLanguage({ response_text: '北行きは桟橋Bから出ます。' }, 'English', 'answer'),
    { code: 'ROLE_OUTPUT_LANGUAGE_MISMATCH' });
  assert.doesNotThrow(() => assertUserVisibleLanguage({ response_text: 'Please go to pier B.' }, 'English', 'answer'));
  assert.doesNotThrow(() => assertUserVisibleLanguage({ response_text: '180' }, 'English', 'answer'));
});

test('設定言語と異なる要約と回答を拒否する', () => {
  for (const [output, language] of [
    [{ role_text: 'Completed.' }, 'Japanese'],
    [{ role_text: '完了', response_text: 'Answer.' }, '日本語'],
    [{ role_text: '完了' }, 'English'],
    [{ role_text: 'Done', response_text: '回答' }, 'en'],
  ]) {
    assert.throws(() => assertUserVisibleLanguage(output, language, 'reporter'),
      { code: 'ROLE_OUTPUT_LANGUAGE_MISMATCH' });
  }
});

test('設定言語の文字を含む応答と数字・記号だけの応答を許可する', () => {
  assert.doesNotThrow(() => assertUserVisibleLanguage({ role_text: '修正しました', response_text: '180' }, 'ja', 'reporter'));
  assert.doesNotThrow(() => assertUserVisibleLanguage({ role_text: 'Done', response_text: '180' }, 'English', 'reporter'));
  assert.doesNotThrow(() => assertUserVisibleLanguage({ role_text: '完了' }, 'French', 'reporter'));
});

test('日本語指定の回答に英語の説明文を混ぜた出力を拒否する', () => {
  const response = 'The word it in this phrase is not explicitly defined in the text. The condition clears is not explicitly defined in the text. 読み取り専用の確認のみで、ファイルは変更していません。';
  assert.throws(() => assertUserVisibleLanguage({ role_text: '確認しました', response_text: response }, 'ja', 'reporter'),
    { code: 'ROLE_OUTPUT_LANGUAGE_MISMATCH' });
  assert.throws(() => assertUserVisibleLanguage({ role_text: '確認しました', response_text: response }, 'ja', 'answer'),
    { code: 'ROLE_OUTPUT_LANGUAGE_MISMATCH' });
  assert.doesNotThrow(() => assertUserVisibleLanguage({
    role_text: '確認しました', response_text: 'onboarding-checklist.md の「Wait until it clears.」の指示対象と完了条件は未定義です。'
  }, 'ja', 'reporter'));
});
