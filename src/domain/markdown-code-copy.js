const defaults = Object.freeze({ maximumCharacters: 1_048_576, maximumBlocks: 64, maximumClipboardCharacters: 262_144 });

function validateLimits(limits) {
  for (const key of Object.keys(defaults)) {
    const value = limits[key] ?? defaults[key];
    if (!Number.isSafeInteger(value) || value < 1) throw new RangeError(`Markdown code copy limit ${key} must be a positive safe integer.`);
  }
}

export function extractMarkdownCodeBlocks(text, limits = {}) {
  if (text === null || text === undefined || text === '') return [];
  if (typeof text !== 'string' || !limits || typeof limits !== 'object' || Array.isArray(limits)) {
    throw new TypeError('Markdown code copy requires text and an optional limits object.');
  }
  validateLimits(limits);
  const maximumCharacters = limits.maximumCharacters ?? defaults.maximumCharacters;
  const maximumBlocks = limits.maximumBlocks ?? defaults.maximumBlocks;
  const maximumClipboardCharacters = limits.maximumClipboardCharacters ?? defaults.maximumClipboardCharacters;
  if (text.length > maximumCharacters) throw new RangeError(`Message exceeds the ${maximumCharacters} character code-copy limit.`);
  const lines = text.split(/\r\n|\n|\r/u);
  const blocks = [];
  for (let index = 0; index < lines.length;) {
    if (!/^\s{0,3}```\s*[A-Za-z0-9_+.-]*\s*$/u.test(lines[index])) { index += 1; continue; }
    index += 1;
    const code = [];
    let closed = false;
    while (index < lines.length) {
      if (/^\s{0,3}```\s*$/u.test(lines[index])) { closed = true; index += 1; break; }
      code.push(lines[index]);
      index += 1;
    }
    if (!closed) break;
    if (blocks.length >= maximumBlocks) throw new RangeError(`Message contains more than ${maximumBlocks} fenced code blocks.`);
    blocks.push(code.join('\n'));
  }
  const result = blocks.join('\r\n\r\n');
  if (result.length > maximumClipboardCharacters) throw new RangeError(`Code blocks exceed the ${maximumClipboardCharacters} character clipboard limit.`);
  return blocks;
}

export function getMarkdownCodeBlocksClipboardText(text, limits = {}) {
  return extractMarkdownCodeBlocks(text, limits).join('\r\n\r\n');
}
