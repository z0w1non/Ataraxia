const inlinePattern = /`(?<code>[^`\r\n]+)`|\*\*(?<strong>.+?)\*\*|__(?<strongAlt>.+?)__|~~(?<strike>[^~\r\n]+)~~|\*(?<italic>[^*\r\n]+)\*|_(?<italicAlt>[^_\r\n]+)_|\[(?<linkText>[^\]]+)\]\((?<linkTarget>[^)\s]+)\)/gu;
const nodeIdPattern = '[A-Za-z][A-Za-z0-9_]{0,31}';
const mermaidNodePattern = new RegExp(`^(${nodeIdPattern})(?:\\[([^\\]\\r\\n]{0,160})\\]|\\{([^}\\r\\n]{0,160})\\}|\\(([^)\\r\\n]{0,160})\\))?$`, 'u');

function parseInlines(value) {
  const tokens = [];
  let cursor = 0;
  for (const match of value.matchAll(inlinePattern)) {
    if (match.index > cursor) tokens.push({ kind: 'text', text: value.slice(cursor, match.index) });
    const groups = match.groups;
    if (groups.code !== undefined) tokens.push({ kind: 'code', text: groups.code, target: '' });
    else if (groups.strong !== undefined) tokens.push({ kind: 'strong', text: groups.strong, target: '' });
    else if (groups.strongAlt !== undefined) tokens.push({ kind: 'strong', text: groups.strongAlt, target: '' });
    else if (groups.strike !== undefined) tokens.push({ kind: 'strike', text: groups.strike, target: '' });
    else if (groups.italic !== undefined) tokens.push({ kind: 'italic', text: groups.italic, target: '' });
    else if (groups.italicAlt !== undefined) tokens.push({ kind: 'italic', text: groups.italicAlt, target: '' });
    else tokens.push({ kind: 'link_text', text: groups.linkText, target: groups.linkTarget });
    cursor = match.index + match[0].length;
  }
  if (cursor < value.length) tokens.push({ kind: 'text', text: value.slice(cursor) });
  return tokens.length ? tokens : [{ kind: 'text', text: value }];
}

function markdownTableRow(line, alignment) {
  let value = line.trim();
  if (value.startsWith('|')) value = value.slice(1);
  if (value.endsWith('|')) value = value.slice(0, -1);
  return value.split(/(?<!\\)\|/u).map((raw, index) => {
    const text = raw.replaceAll('\\|', '|').trim();
    return { text, inlines: parseInlines(text), alignment: alignment[index] ?? 'left' };
  });
}

function parseMermaidNode(token, nodes, indexes) {
  const match = mermaidNodePattern.exec(token.trim());
  if (!match) return false;
  const [, id, rectangle, diamond, round] = match;
  const label = rectangle ?? diamond ?? round ?? id;
  const shape = diamond !== undefined ? 'diamond' : round !== undefined ? 'round' : 'rect';
  const existingIndex = indexes.get(id.toLocaleLowerCase('en-US'));
  if (existingIndex !== undefined) {
    if (label !== id) Object.assign(nodes[existingIndex], { label, shape });
    return true;
  }
  if (nodes.length >= 32) return false;
  indexes.set(id.toLocaleLowerCase('en-US'), nodes.length);
  nodes.push({ id, label, shape });
  return true;
}

function parseMermaidFlowchart(text) {
  if (text.length > 8192) return null;
  const lines = text.split(/\r?\n/u);
  const header = /^\s*(?:flowchart|graph)\s+(TD|TB|BT|LR|RL)\s*$/u.exec(lines[0] ?? '');
  if (lines.length < 2 || !header) return null;
  const direction = header[1];
  const nodes = [];
  const indexes = new Map();
  const edges = [];
  const nodeToken = `${nodeIdPattern}(?:\\[[^\\]\\r\\n]{0,160}\\]|\\{[^}\\r\\n]{0,160}\\}|\\([^)\\r\\n]{0,160}\\))?`;
  const edgePattern = new RegExp(`^(${nodeToken})\\s*-->(?:\\s*\\|([^|\\r\\n]{0,80})\\|)?\\s*(${nodeToken})$`, 'u');
  const standalonePattern = new RegExp(`^${nodeToken}$`, 'u');
  for (const raw of lines.slice(1)) {
    const line = raw.trim();
    if (!line || line.startsWith('%%')) continue;
    const edge = edgePattern.exec(line);
    if (edge) {
      if (edges.length >= 64 || !parseMermaidNode(edge[1], nodes, indexes) || !parseMermaidNode(edge[3], nodes, indexes)) return null;
      edges.push({ from: new RegExp(`^(${nodeIdPattern})`, 'u').exec(edge[1])[1],
        to: new RegExp(`^(${nodeIdPattern})`, 'u').exec(edge[3])[1], label: edge[2] ?? '', arrow: '-->' });
    } else if (standalonePattern.test(line)) {
      if (!parseMermaidNode(line, nodes, indexes)) return null;
    } else return null;
  }
  return nodes.length ? { kind: 'mermaid_flowchart', direction, nodes, edges } : null;
}

function parseMermaidSequence(text) {
  if (text.length > 8192) return null;
  const lines = text.split(/\r?\n/u);
  if (lines.length < 3 || !/^\s*sequenceDiagram\s*$/u.test(lines[0])) return null;
  const participants = [];
  const indexes = new Map();
  const messages = [];
  for (const raw of lines.slice(1)) {
    const line = raw.trim();
    if (!line || line.startsWith('%%')) continue;
    if (line.length > 240) return null;
    const participant = /^participant\s+([A-Za-z][A-Za-z0-9_]{0,31})(?:\s+as\s+([^\r\n]{1,120}))?$/u.exec(line);
    if (participant) {
      const [, id, alias] = participant;
      const key = id.toLocaleLowerCase('en-US');
      const label = alias?.trim() || id;
      if (indexes.has(key) || participants.length >= 16 || !label) return null;
      indexes.set(key, id);
      participants.push({ id, label });
      continue;
    }
    const message = /^([A-Za-z][A-Za-z0-9_]{0,31})\s*(-->>|->>|-->|->)\s*([A-Za-z][A-Za-z0-9_]{0,31})\s*:\s*([^\r\n]{1,160})$/u.exec(line);
    if (!message || messages.length >= 64) return null;
    const [, from, arrow, to, rawMessage] = message;
    const messageText = rawMessage.trim();
    if (!indexes.has(from.toLocaleLowerCase('en-US')) || !indexes.has(to.toLocaleLowerCase('en-US')) || !messageText) return null;
    messages.push({ from, to, arrow, text: messageText });
  }
  return participants.length >= 2 && messages.length ? { kind: 'mermaid_sequence', participants, messages } : null;
}

function parseMermaidClassDiagram(text) {
  if (text.length > 8192) return null;
  const lines = text.split(/\r?\n/u);
  if (lines.length < 3 || !/^\s*classDiagram\s*$/u.test(lines[0])) return null;
  const classes = [];
  const indexes = new Map();
  const relations = [];
  let currentClass;
  for (const raw of lines.slice(1)) {
    const line = raw.trim();
    if (!line || line.startsWith('%%')) continue;
    if (line.length > 240) return null;
    if (line === '}') {
      if (!currentClass) return null;
      currentClass = undefined;
      continue;
    }
    const declaration = /^class\s+([A-Za-z][A-Za-z0-9_]{0,31})(\s*\{)?$/u.exec(line);
    if (declaration) {
      const [, id, opens] = declaration;
      const key = id.toLocaleLowerCase('en-US');
      if (indexes.has(key) || classes.length >= 16 || currentClass) return null;
      const model = { id, members: [] };
      indexes.set(key, model);
      classes.push(model);
      if (opens) currentClass = model;
      continue;
    }
    if (currentClass) {
      if (currentClass.members.length >= 20 || line.length > 80
          || !/^[-+#~]?[A-Za-z][A-Za-z0-9_]*(?:\([^()\r\n]{0,80}\))?(?:\s*:\s*[^\r\n]{1,80})?$/u.test(line)) return null;
      currentClass.members.push(line);
      continue;
    }
    const relation = new RegExp(`^(${nodeIdPattern})\\s+(<\\|--|\\*--|o--|-->|<--|--|\\.\\.>|\\.\\.\\|>)\\s+(${nodeIdPattern})(?:\\s*:\\s*([^\\r\\n]{1,120}))?$`, 'u').exec(line);
    if (!relation || relations.length >= 32) return null;
    const [, from, operator, to, rawLabel] = relation;
    if (!indexes.has(from.toLocaleLowerCase('en-US')) || !indexes.has(to.toLocaleLowerCase('en-US'))) return null;
    relations.push({ from, to, operator, label: rawLabel?.trim() ?? '' });
  }
  return !currentClass && classes.length ? { kind: 'mermaid_class_diagram', classes, relations } : null;
}

function parseLatex(text) {
  if (text.length > 4096 || !text.trim()) return null;
  const state = { source: text, position: 0, nodeCount: 0 };
  const sequence = readLatexSequence(state, 0);
  return sequence && state.position === text.length && sequence.nodes.length
    ? sequence : null;
}

function readLatexGroup(state, depth) {
  if (state.source[state.position] !== '{') return null;
  state.position += 1;
  const group = readLatexSequence(state, depth, { stopAtBrace: true });
  return group?.nodes.length ? group : null;
}

function readLatexMatrix(state, depth, environment) {
  const rows = [];
  let cells = [];
  while (true) {
    if (cells.length >= 8) return null;
    const cell = readLatexSequence(state, depth + 1, { matrixEnvironment: environment });
    if (!cell?.nodes.length) return null;
    cells.push(cell);
    if (cell.delimiter === 'cell') continue;
    if (cell.delimiter === 'row') {
      rows.push(cells);
      cells = [];
      if (rows.length >= 8) return null;
      continue;
    }
    if (cell.delimiter === 'end') { rows.push(cells); break; }
    return null;
  }
  const columnCount = rows[0]?.length ?? 0;
  if (!columnCount || columnCount > 8 || rows.some((row) => row.length !== columnCount)) return null;
  return { kind: 'matrix', environment,
    brackets: environment === 'bmatrix' ? '[]' : environment === 'pmatrix' ? '()' : '', rows };
}

const latexSymbols = Object.freeze({ alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', theta: 'θ', lambda: 'λ',
  mu: 'μ', pi: 'π', sigma: 'σ', omega: 'ω', infty: '∞', times: '×', cdot: '⋅', pm: '±', le: '≤', leq: '≤',
  ge: '≥', geq: '≥', neq: '≠', approx: '≈', rightarrow: '→', leftarrow: '←', sum: '∑', int: '∫' });

function readLatexAtom(state, depth) {
  if (state.position >= state.source.length) return null;
  const character = state.source[state.position];
  if (character === '{') {
    const group = readLatexGroup(state, depth + 1);
    return group ? { kind: 'group', nodes: group.nodes } : null;
  }
  if (character === '\\') {
    state.position += 1;
    const rest = state.source.slice(state.position);
    const commandMatch = /^[A-Za-z]+/u.exec(rest);
    const command = commandMatch?.[0] ?? state.source[state.position];
    if (!command) return null;
    state.position += command.length;
    if (Object.hasOwn(latexSymbols, command)) return { kind: 'symbol', text: latexSymbols[command] };
    if (command === 'begin') {
      const group = readLatexGroup(state, depth + 1);
      if (!group) return null;
      const environment = group.nodes.map((node) => node.text ?? '').join('');
      return ['matrix', 'bmatrix', 'pmatrix'].includes(environment) ? readLatexMatrix(state, depth, environment) : null;
    }
    if (command === 'frac') {
      const numerator = readLatexGroup(state, depth + 1);
      const denominator = readLatexGroup(state, depth + 1);
      return numerator && denominator ? { kind: 'fraction', numerator, denominator } : null;
    }
    if (command === 'sqrt') {
      const radicand = readLatexAtom(state, depth + 1);
      return radicand ? { kind: 'root', radicand } : null;
    }
    if (command === 'text') {
      const group = readLatexGroup(state, depth + 1);
      if (!group || group.nodes.some((node) => !['text', 'symbol'].includes(node.kind))) return null;
      return { kind: 'text', text: group.nodes.map((node) => node.text).join('') };
    }
    return null;
  }
  if (['}', '^', '_'].includes(character)) return null;
  state.position += 1;
  return { kind: 'text', text: character };
}

function readLatexSequence(state, depth, { stopAtBrace = false, matrixEnvironment = '' } = {}) {
  if (depth > 12) return null;
  const nodes = [];
  while (state.position < state.source.length) {
    const rest = state.source.slice(state.position);
    if (matrixEnvironment) {
      const endToken = `\\end{${matrixEnvironment}}`;
      if (rest.startsWith(endToken)) { state.position += endToken.length; return { kind: 'sequence', nodes, delimiter: 'end' }; }
      if (state.source[state.position] === '&') { state.position += 1; return { kind: 'sequence', nodes, delimiter: 'cell' }; }
      if (rest.startsWith('\\\\')) { state.position += 2; return { kind: 'sequence', nodes, delimiter: 'row' }; }
    }
    const character = state.source[state.position];
    if (character === '}') {
      if (!stopAtBrace) return null;
      state.position += 1;
      return { kind: 'sequence', nodes };
    }
    if (/\s/u.test(character)) { state.position += 1; continue; }
    if (character === '^' || character === '_') {
      if (!nodes.length) return null;
      const scriptKind = character === '^' ? 'superscript' : 'subscript';
      state.position += 1;
      const script = readLatexAtom(state, depth + 1);
      if (!script) return null;
      let base = nodes.at(-1);
      if (base.kind !== 'script') {
        base = { kind: 'script', base, superscript: null, subscript: null };
        nodes[nodes.length - 1] = base;
      }
      if (base[scriptKind] !== null) return null;
      base[scriptKind] = script;
      continue;
    }
    const atom = readLatexAtom(state, depth);
    if (!atom) return null;
    state.nodeCount += 1;
    if (state.nodeCount > 512) return null;
    nodes.push(atom);
  }
  return stopAtBrace ? null : { kind: 'sequence', nodes };
}

function parseAsciiMath(text) {
  if (text.length > 4096 || !text.trim()) return null;
  const names = { alpha: 'alpha', beta: 'beta', gamma: 'gamma', delta: 'delta', theta: 'theta', lambda: 'lambda',
    mu: 'mu', pi: 'pi', sigma: 'sigma', omega: 'omega', oo: 'infty', infty: 'infty', sqrt: 'sqrt', int: 'int',
    sum: 'sum', times: 'times', cdot: 'cdot', pm: 'pm', le: 'le', ge: 'ge', neq: 'neq', approx: 'approx',
    rightarrow: 'rightarrow', leftarrow: 'leftarrow' };
  let normalized = text.replace(/(?<![A-Za-z])(?:alpha|beta|gamma|delta|theta|lambda|mu|pi|sigma|omega|oo|infty|sqrt|int|sum|times|cdot|pm|le|ge|neq|approx|rightarrow|leftarrow)(?![A-Za-z])/giu,
    (name) => `\\${names[name.toLocaleLowerCase('en-US')]}`);
  for (const [from, to] of [['<=', '\\le'], ['>=', '\\ge'], ['!=', '\\neq'], ['->', '\\rightarrow'], ['+-', '\\pm'], ['xx', '\\times']]) {
    normalized = normalized.replaceAll(from, to);
  }
  return parseLatex(normalized);
}

function codeBlock(language, text) { return { kind: 'code_block', language, text }; }

function parseFence(language, text) {
  if (language.toLocaleLowerCase('en-US') === 'mermaid') {
    return parseMermaidFlowchart(text) ?? parseMermaidSequence(text) ?? parseMermaidClassDiagram(text) ?? codeBlock(language, text);
  }
  if (language.toLocaleLowerCase('en-US') === 'latex') {
    const expression = parseLatex(text);
    return expression ? { kind: 'latex_math', expression, text } : codeBlock(language, text);
  }
  if (language.toLocaleLowerCase('en-US') === 'asciimath') {
    const expression = parseAsciiMath(text);
    return expression ? { kind: 'asciimath_math', expression, text } : codeBlock(language, text);
  }
  return codeBlock(language, text);
}

function addParagraph(blocks, lines) {
  if (!lines.length) return;
  const text = lines.join(' ');
  blocks.push({ kind: 'paragraph', text, inlines: parseInlines(text) });
  lines.length = 0;
}

export function isMarkdownCodeSyntaxComplete(text) {
  if (typeof text !== 'string') throw new TypeError('Markdown source must be text.');
  let fence = null;
  let inlineCodeDelimiterLength = null;
  for (const line of text.split(/\r?\n/u)) {
    if (fence) {
      const closing = new RegExp(`^ {0,3}${fence.character}{${fence.length},}[\\t ]*$`, 'u');
      if (closing.test(line)) fence = null;
      continue;
    }
    if (!line.trim()) {
      if (inlineCodeDelimiterLength !== null) return false;
      continue;
    }
    const opening = /^ {0,3}(`{3,}|~{3,})(.*)$/u.exec(line);
    if (opening && !(opening[1][0] === '`' && opening[2].includes('`'))) {
      if (inlineCodeDelimiterLength !== null) return false;
      fence = { character: opening[1][0], length: opening[1].length };
      continue;
    }
    for (let index = 0; index < line.length;) {
      if (line[index] !== '`') { index += 1; continue; }
      let length = 1;
      while (line[index + length] === '`') length += 1;
      if (inlineCodeDelimiterLength === null) inlineCodeDelimiterLength = length;
      else if (length === inlineCodeDelimiterLength) inlineCodeDelimiterLength = null;
      index += length;
    }
  }
  return fence === null && inlineCodeDelimiterLength === null;
}

export function parseMarkdownDocument(text) {
  if (typeof text !== 'string') throw new TypeError('Markdown source must be text.');
  const blocks = [];
  const paragraph = [];
  const lines = text.split(/\r?\n/u);
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    const fence = /^\s{0,3}```\s*([A-Za-z0-9_+.-]*)\s*$/u.exec(line);
    if (fence) {
      addParagraph(blocks, paragraph);
      const codeLines = [];
      let end = index + 1;
      while (end < lines.length && !/^\s{0,3}```\s*$/u.test(lines[end])) codeLines.push(lines[end++]);
      const source = codeLines.join('\n');
      if (end === lines.length) blocks.push(codeBlock(fence[1], source));
      else { blocks.push(parseFence(fence[1], source)); index = end; }
      continue;
    }
    const nextLine = lines[index + 1] ?? '';
    if (/^\s*\|?.+\|.+\|?\s*$/u.test(line)
        && /^\s*\|?\s*:?-{3,}:?\s*(?:\|\s*:?-{3,}:?\s*)+\|?\s*$/u.test(nextLine)) {
      addParagraph(blocks, paragraph);
      const alignments = nextLine.trim().replace(/^\||\|$/gu, '').split(/(?<!\\)\|/u).map((cell) => {
        const value = cell.trim();
        return value.startsWith(':') && value.endsWith(':') ? 'center' : value.endsWith(':') ? 'right' : 'left';
      });
      const headers = markdownTableRow(line, alignments);
      const rows = [];
      index += 1;
      while (index + 1 < lines.length && /^\s*\|?.+\|.+\|?\s*$/u.test(lines[index + 1])) {
        index += 1;
        const row = markdownTableRow(lines[index], alignments).slice(0, headers.length);
        while (row.length < headers.length) row.push({ text: '', inlines: [{ kind: 'text', text: '' }], alignment: alignments[row.length] ?? 'left' });
        rows.push(row);
      }
      blocks.push({ kind: 'table', headers, rows });
      continue;
    }
    if (!line.trim()) { addParagraph(blocks, paragraph); continue; }
    const heading = /^\s{0,3}(#{1,6})\s+(.+?)\s*#*\s*$/u.exec(line);
    if (heading) { addParagraph(blocks, paragraph); blocks.push({ kind: 'heading', level: heading[1].length, text: heading[2], inlines: parseInlines(heading[2]) }); continue; }
    if (/^\s{0,3}(?:---+|\*\*\*+|___+)\s*$/u.test(line)) {
      addParagraph(blocks, paragraph); blocks.push({ kind: 'horizontal_rule', text: '──────────', inlines: [{ kind: 'text', text: '──────────' }] }); continue;
    }
    const quote = /^\s{0,3}>\s?(.*)$/u.exec(line);
    if (quote) { addParagraph(blocks, paragraph); blocks.push({ kind: 'quote', text: quote[1], inlines: parseInlines(quote[1]) }); continue; }
    const task = /^\s{0,3}[-*+]\s+\[([ xX])\]\s*(.*)$/u.exec(line);
    if (task) { addParagraph(blocks, paragraph); blocks.push({ kind: 'task_list_item', checked: /[xX]/u.test(task[1]), text: task[2], inlines: parseInlines(task[2]) }); continue; }
    const unordered = /^\s{0,3}[-*+]\s+(.+)$/u.exec(line);
    if (unordered) { addParagraph(blocks, paragraph); blocks.push({ kind: 'unordered_list_item', text: unordered[1], inlines: parseInlines(unordered[1]) }); continue; }
    const ordered = /^\s{0,3}(\d+)[.)]\s+(.+)$/u.exec(line);
    if (ordered) { addParagraph(blocks, paragraph); blocks.push({ kind: 'ordered_list_item', number: Number(ordered[1]), text: ordered[2], inlines: parseInlines(ordered[2]) }); continue; }
    paragraph.push(line);
  }
  addParagraph(blocks, paragraph);
  return blocks;
}
