import { parseAst } from 'rolldown/parseAst';

// 候補と同じ行・呼出し名を持つ一意な式だけを診断時に計測する。
export function instrumentNodeWaitEntries(source, file, candidates) {
  const lines = [0];
  for (let index = 0; index < source.length; index++) if (source[index] === '\n') lines.push(index + 1);
  const lineAt = (offset) => {
    let low = 0, high = lines.length;
    while (low + 1 < high) {
      const middle = (low + high) >> 1;
      if (lines[middle] <= offset) low = middle; else high = middle;
    }
    return low + 1;
  };
  const wanted = new Map(candidates.filter((entry) => entry.file === file && entry.type === 'indirect')
    .map((entry) => [entry.line + ':' + entry.helper, []]));
  const direct = new Set(candidates.filter((entry) => entry.file === file && entry.type === 'direct' && entry.loop)
    .map((entry) => entry.line));
  if (!wanted.size && !direct.size) return source;
  const tree = parseAst(source, undefined, file);
  const loops = new Map();
  const visit = (node, ancestors = []) => {
    if (!node || typeof node.type !== 'string') return;
    if (node.type === 'CallExpression' && !node.optional && node.callee && !node.callee.optional) {
      const callee = source.slice(node.callee.start, node.callee.end);
      const key = lineAt(node.start) + ':' + callee;
      if (wanted.has(key)) wanted.get(key).push({ start: node.start, end: node.end, line: lineAt(node.start) });
    }
    if (node.type === 'AwaitExpression' && direct.has(lineAt(node.start))
        && /\bsetTimeout\s*\(/u.test(source.slice(node.start, node.end))) {
      const line = lineAt(node.start);
      const loop = [...ancestors].reverse().find((parent) =>
        /^(?:WhileStatement|(?:Arrow)?Function(?:Expression|Declaration))$/u.test(parent.type));
      if (loop?.type === 'WhileStatement') {
        const matches = loops.get(line) ?? [];
        matches.push(loop.test);
        loops.set(line, matches);
      }
    }
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) for (const child of value) visit(child, [...ancestors, node]);
      else if (value && typeof value === 'object') visit(value, [...ancestors, node]);
    }
  };
  visit(tree);
  const edits = [...wanted.values()].filter((matches) => matches.length === 1).map(([entry]) => ({ ...entry, kind: 'entry' }))
    .concat([...loops].filter(([, matches]) => matches.length === 1 && matches[0])
      .map(([line, [test]]) => ({ start: test.start, end: test.end, line, kind: 'condition' })))
    .sort((a, b) => b.start - a.start);
  // 重なる式の書換えは行わず、呼出し順と評価回数を保つ。
  const accepted = [];
  for (const entry of edits) {
    if (accepted.some((other) => entry.start < other.end && other.start < entry.end)) continue;
    accepted.push(entry);
  }
  let result = source;
  for (const { start, end, line, kind } of accepted) {
    const key = JSON.stringify(file + ':' + line);
    const expression = result.slice(start, end);
    const replacement = kind === 'condition'
      ? 'globalThis.__ataraxiaNodeWaitCondition(' + key + ', (' + expression + '))'
      : '(globalThis.__ataraxiaNodeWaitEntry(' + key + '), ' + expression + ')';
    result = result.slice(0, start) + replacement + result.slice(end);
  }
  return result;
}
