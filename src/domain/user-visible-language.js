// 表記体系による限定的な確認。数字や記号だけの応答は言語を判定しない。
export function assertUserVisibleLanguage(output, language, roleId) {
  const japanese = /^(?:ja|japanese|日本語)$/iu.test(language ?? '');
  const english = /^(?:en|english|英語)$/iu.test(language ?? '');
  if (!japanese && !english) return;
  const expected = japanese ? /[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}]/u : /[A-Za-z]/u;
  for (const field of ['role_text', 'response_text']) {
    const value = output?.[field];
    const prose = typeof value === 'string' ? value.replace(/"[^"\r\n]*"|「[^」\r\n]*」|https?:\/\/\S+|\b[\w.-]+\.[a-z]{2,5}\b/giu, ' ') : '';
    const englishWords = (prose.match(/\b[A-Za-z]{2,}\b/gu) ?? []).length;
    const japaneseCharacters = (prose.match(/[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}]/gu) ?? []).length;
    const predominantlyEnglish = japanese && ['answer', 'reporter', 'charactor'].includes(roleId) && field === 'response_text'
      && englishWords >= 12 && japaneseCharacters < englishWords * 1.5;
    const predominantlyJapanese = english && japaneseCharacters >= 4 && englishWords * 2 < japaneseCharacters;
    if (typeof value === 'string' && /\p{L}/u.test(value) && (!expected.test(value) || predominantlyEnglish || predominantlyJapanese)) {
      throw Object.assign(new TypeError(`Role '${roleId}' field '${field}' must contain text in the configured ${japanese ? 'Japanese' : 'English'} output language. Write the complete explanation in that language; preserve quoted source text as needed.`), {
        code: 'ROLE_OUTPUT_LANGUAGE_MISMATCH',
      });
    }
  }
}
