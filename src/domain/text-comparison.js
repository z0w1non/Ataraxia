const lineBreakPattern = /\r\n|\n|\r/u;

export function compareTextRevisions(originalText, proposedText, {
  maximumCharacters = 65_536,
  maximumLines = 512,
  maximumRows = 2_048,
} = {}) {
  if (typeof originalText !== 'string' || typeof proposedText !== 'string') {
    throw Object.assign(new TypeError('Text comparison inputs must be strings.'), { code: 'TEXT_COMPARISON_INVALID' });
  }
  if (!Number.isSafeInteger(maximumCharacters) || maximumCharacters < 1 || maximumCharacters > 262_144
      || !Number.isSafeInteger(maximumLines) || maximumLines < 1 || maximumLines > 1_024
      || !Number.isSafeInteger(maximumRows) || maximumRows < 1 || maximumRows > 4_096) {
    throw Object.assign(new RangeError('Text comparison limits are invalid.'), { code: 'TEXT_COMPARISON_LIMITS_INVALID' });
  }
  if (originalText.length > maximumCharacters || proposedText.length > maximumCharacters) {
    throw Object.assign(new RangeError('Text comparison input exceeds its character limit.'), { code: 'TEXT_COMPARISON_LIMIT' });
  }

  const original = originalText.split(lineBreakPattern);
  const proposed = proposedText.split(lineBreakPattern);
  if (original.length > maximumLines || proposed.length > maximumLines) {
    throw Object.assign(new RangeError('Text comparison input exceeds its line limit.'), { code: 'TEXT_COMPARISON_LIMIT' });
  }

  const columns = proposed.length + 1;
  const table = new Uint32Array((original.length + 1) * columns);
  for (let left = original.length - 1; left >= 0; left -= 1) {
    for (let right = proposed.length - 1; right >= 0; right -= 1) {
      const cell = left * columns + right;
      if (original[left] === proposed[right]) {
        table[cell] = 1 + table[(left + 1) * columns + right + 1];
      } else {
        table[cell] = Math.max(table[(left + 1) * columns + right], table[left * columns + right + 1]);
      }
    }
  }

  const rows = [];
  let left = 0;
  let right = 0;
  while (left < original.length || right < proposed.length) {
    if (left < original.length && right < proposed.length && original[left] === proposed[right]) {
      rows.push({ kind: 'same', original: original[left], proposed: proposed[right] });
      left += 1;
      right += 1;
    } else if (left < original.length && (right >= proposed.length
        || table[(left + 1) * columns + right] >= table[left * columns + right + 1])) {
      rows.push({ kind: 'removed', original: original[left], proposed: '' });
      left += 1;
    } else {
      rows.push({ kind: 'added', original: '', proposed: proposed[right] });
      right += 1;
    }
    if (rows.length > maximumRows) {
      throw Object.assign(new RangeError('Text comparison produced too many display rows.'), { code: 'TEXT_COMPARISON_ROWS_LIMIT' });
    }
  }
  return rows;
}
