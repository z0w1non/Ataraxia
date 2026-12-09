export function convertNarrationText(text) {
  if (typeof text !== 'string' || text.trim().length === 0) throw new TypeError('Narration source text is required.');
  if (text.length > 32768) throw new RangeError('Narration source text exceeds 32,768 characters.');
  let plain = text.replace(/^\s*(`{3,}|~{3,})[^\r\n]*\r?\n[\s\S]*?^\s*\1\s*$/gm, ' [code omitted] ');
  plain = plain.replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/`([^`\r\n]+)`/g, '$1')
    .replace(/^\s{0,3}#{1,6}\s+/gm, '')
    .replace(/^\s{0,3}(?:[-+*]|\d+[.)])\s+/gm, '')
    .replace(/^\s*>\s?/gm, '')
    .replace(/<[^>]{1,512}>/gs, ' ')
    .replace(/(?<!\w)(\*\*|__|~~|\*|_|#)(?=\S)|(?<=\S)(\*\*|__|~~|\*|_|#)(?!\w)/g, '')
    .replace(/\s+/g, ' ').trim();
  if (!plain) throw new TypeError('Narration source contains no readable text.');
  return plain;
}
