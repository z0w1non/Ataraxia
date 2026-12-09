export function normalizeSessionTags(input) {
  if (typeof input === 'string') {
    if (input.length > 2_048 || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(input)) {
      throw new TypeError('タグ入力は2,048文字以下の有効なテキストである必要があります。');
    }
    input = input.split(/[\r\n,]/u);
  }
  if (!Array.isArray(input) || input.length > 128) throw new TypeError('タグ入力の形式または項目数が不正です。');
  const seen = new Set();
  const tags = [];
  for (const value of input) {
    if (typeof value !== 'string' || /[\u0000-\u001f\u007f]/u.test(value)) throw new TypeError('タグに制御文字は使えません。');
    const tag = value.trim();
    if (!tag) continue;
    if (tag.length > 32) throw new TypeError('タグは32文字以下である必要があります。');
    const key = tag.toLocaleLowerCase('en-US');
    if (seen.has(key)) continue;
    if (tags.length >= 16) throw new TypeError('セッションには16件までタグを設定できます。');
    seen.add(key);
    tags.push(tag);
  }
  return Object.freeze(tags);
}
