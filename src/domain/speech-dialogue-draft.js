// 引用符で囲まれた会話と地の文を分け、指定された話者に割り当てる。
export function createSpeechDialogueDraft(text, { narration, dialogue } = {}) {
  if (typeof text !== 'string' || !text.trim() || text.length > 20000
      || /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/u.test(text)
      || ![narration, dialogue].every(id => Number.isSafeInteger(id) && id >= 0 && id <= 2147483647)) {
    throw new TypeError('Invalid speech draft.');
  }
  const closing = new Map([['「', '」'], ['『', '』']]), ends = new Set(closing.values());
  const stack = [], segments = [];
  let buffer = '';
  function flush() {
    if (buffer.trim()) segments.push({ text: buffer.trim(), speaker: stack.length ? dialogue : narration, pauseMs: 0 });
    buffer = '';
    if (segments.length > 64) throw new RangeError('Too many speech segments.');
  }
  for (const char of text) {
    if (closing.has(char)) {
      if (!stack.length) flush();
      else buffer += char;
      stack.push(closing.get(char));
    } else if (ends.has(char)) {
      if (stack.pop() !== char) throw new TypeError('Unbalanced speech quotes.');
      if (stack.length) buffer += char;
      else {
        if (buffer.trim()) segments.push({ text: buffer.trim(), speaker: dialogue, pauseMs: 0 });
        buffer = '';
        if (segments.length > 64) throw new RangeError('Too many speech segments.');
      }
    } else buffer += char;
  }
  if (stack.length) throw new TypeError('Unbalanced speech quotes.');
  flush();
  if (!segments.length) throw new TypeError('Speech draft is empty.');
  return segments;
}
