const tapResultPattern = /^\s*(not ok) (\d+) - (.+)$/u;
const tapLocationPattern = /^\s+location:\s*['"]?(.+?)['"]?\s*$/u;

export function summarizeTapFailures(output, { maximumFailures = 8, maximumNameLength = 180 } = {}) {
  if (typeof output !== 'string' || !Number.isSafeInteger(maximumFailures) || maximumFailures < 1
      || !Number.isSafeInteger(maximumNameLength) || maximumNameLength < 24) {
    throw new TypeError('TAP failure summary requires text and positive bounded output limits.');
  }
  const lines = output.split(/\r?\n/u);
  const failures = [];
  for (let index = 0; index < lines.length; index += 1) {
    const match = tapResultPattern.exec(lines[index]);
    if (!match) continue;
    let location = '';
    for (let detail = index + 1; detail < lines.length; detail += 1) {
      if (/^\s*(?:ok|not ok) \d+\b/u.test(lines[detail])) break;
      const found = tapLocationPattern.exec(lines[detail]);
      if (found) { location = found[1]; break; }
    }
    failures.push({ number: Number(match[2]), name: match[3], location });
  }
  const cases = failures.filter((failure) => !/\.test\.(?:js|cjs|mjs)$/iu.test(failure.name));
  const selected = cases.length > 0 ? cases : failures;
  const unique = [...new Map(selected.map((failure) => [`${failure.name}\n${failure.location}`, failure])).values()];
  const linesOut = unique.slice(0, maximumFailures).map(({ number, name, location }) => {
    const label = name.length > maximumNameLength ? `${name.slice(0, maximumNameLength - 1)}…` : name;
    return `- not ok ${number} - ${label}${location ? ` (${location})` : ''}`;
  });
  if (!unique.length) return { count: 0, lines: [] };
  if (unique.length > linesOut.length) linesOut.push(`- … ${unique.length - linesOut.length} more failure(s)`);
  return { count: unique.length, lines: linesOut };
}
