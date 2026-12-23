// 下書き表示用の概算。モデルの予算判定には使用しない。
export function estimateDraftTokens(text) {
  if (typeof text !== 'string') throw new TypeError('Draft text is required.');
  let ascii = 0;
  let other = 0;
  for (const character of text) {
    if (character.codePointAt(0) <= 0x7f) ascii++;
    else other++;
  }
  return Math.ceil(ascii / 4) + other;
}
