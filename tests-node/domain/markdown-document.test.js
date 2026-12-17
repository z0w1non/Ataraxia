import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { isMarkdownCodeSyntaxComplete, parseMarkdownDocument } from '../../src/domain/markdown-document.js';

const code = (language, body) => `\`\`\`${language}\n${body}\n\`\`\``;

test('fixed legacy parser AST fixtures match the Node Markdown model structurally', async () => {
  const { cases } = JSON.parse(await readFile(new URL('../fixtures/legacy-markdown-ast.json', import.meta.url), 'utf8'));
  assert.ok(cases.length >= 7, 'legacy AST fixture set must cover canonical block, table, diagram, math, and fallback inputs');
  for (const fixture of cases) {
    assert.deepEqual(parseMarkdownDocument(fixture.source), fixture.expected, fixture.id);
  }
});

test('empty conversation text creates no visible Markdown blocks', () => {
  assert.deepEqual(parseMarkdownDocument(''), []);
});

test('Markdownコード記法の閉じ忘れを検出し、完結したinline codeとfenceを受理する', () => {
  for (const source of ['未完了の `code', '未完了の `\n\n別段落`', '```js\nconst value = 1;', '~~~text\npartial']) {
    assert.equal(isMarkdownCodeSyntaxComplete(source), false, source);
  }
  for (const source of ['plain text', '`one` and ``two ` inner``', '`inline\ncode`', '```js\nconst value = 1;\n```',
    '~~~text\ncomplete\n~~~', '```json\n{"tick":"`"}\n```']) {
    assert.equal(isMarkdownCodeSyntaxComplete(source), true, source);
  }
  assert.throws(() => isMarkdownCodeSyntaxComplete(null), /must be text/u);
});

test('parses headings, lists, quote, inert link provenance, HTML-looking text, and horizontal rule', () => {
  const blocks = parseMarkdownDocument([
    '# Heading', '', '1. **Bold** and `code`', '2. [Evidence](javascript:alert)',
    '> quoted', '', '<script>alert(1)</script>', '<img src=x onerror=alert(1)>', '---',
  ].join('\n'));
  assert.deepEqual(blocks.map(({ kind }) => kind), [
    'heading', 'ordered_list_item', 'ordered_list_item', 'quote', 'paragraph', 'horizontal_rule',
  ]);
  assert.equal(blocks[0].level, 1);
  assert.deepEqual(blocks[1].inlines.map(({ kind }) => kind), ['strong', 'text', 'code']);
  assert.deepEqual(blocks[2].inlines[0], { kind: 'link_text', text: 'Evidence', target: 'javascript:alert' });
  assert.equal(blocks[4].text, '<script>alert(1)</script> <img src=x onerror=alert(1)>');
});

test('parses aligned tables, strikethrough, and readonly task-list state', () => {
  const blocks = parseMarkdownDocument('| Feature | Status |\n|:---:|---:|\n| **Table** | ~~missing~~ done |\n- [ ] Pending\n- [x] Verified');
  assert.equal(blocks[0].kind, 'table');
  assert.deepEqual(blocks[0].headers.map(({ alignment }) => alignment), ['center', 'right']);
  assert.equal(blocks[0].rows[0][1].inlines[0].kind, 'strike');
  assert.deepEqual(blocks.slice(1).map(({ checked }) => checked), [false, true]);
});

test('preserves the legacy uppercase checked marker and alternate task-list bullet', () => {
  const [block] = parseMarkdownDocument('* [X] Also verified');
  assert.deepEqual(block, {
    kind: 'task_list_item', checked: true, text: 'Also verified',
    inlines: [{ kind: 'text', text: 'Also verified' }],
  });
});

test('parses bounded Mermaid flowchart, sequence, and class diagram structures', () => {
  const [flow] = parseMarkdownDocument(code('mermaid', 'flowchart TD\nA[Request]\nB{Valid?}\nA -->|checks| B\nB --> C[Done]'));
  assert.equal(flow.kind, 'mermaid_flowchart');
  assert.deepEqual(flow.nodes[0], { id: 'A', label: 'Request', shape: 'rect' });
  assert.equal(flow.edges[0].label, 'checks');
  const [sequence] = parseMarkdownDocument(code('mermaid', 'sequenceDiagram\nparticipant U as User\nparticipant A as Agent\nU->>A: Request\nA-->>U: Answer'));
  assert.equal(sequence.kind, 'mermaid_sequence');
  assert.equal(sequence.messages[1].arrow, '-->>');
  const [classDiagram] = parseMarkdownDocument(code('mermaid', 'classDiagram\nclass Agent {\n+run()\n-state: string\n}\nclass Model\nAgent --> Model : sends request'));
  assert.equal(classDiagram.kind, 'mermaid_class_diagram');
  assert.deepEqual(classDiagram.classes[0].members, ['+run()', '-state: string']);
  assert.equal(classDiagram.relations[0].label, 'sends request');
});

test('unsupported, malformed, or over-limit diagrams remain inert code blocks', () => {
  assert.equal(parseMarkdownDocument(code('mermaid', 'sequenceDiagram\nparticipant U\nU->>Missing: Request'))[0].kind, 'code_block');
  assert.equal(parseMarkdownDocument(code('mermaid', `flowchart TD\n${Array.from({ length: 33 }, (_, i) => `N${i}`).join('\n')}`))[0].kind, 'code_block');
  assert.equal(parseMarkdownDocument(code('mermaid', 'pie\ntitle no'))[0].kind, 'code_block');
});

test('parses bounded LaTeX groups, fractions, scripts, matrices, and AsciiMath symbols', () => {
  const [latex] = parseMarkdownDocument(code('latex', String.raw`\frac{x_1}{\sqrt{2}} + \alpha`));
  assert.equal(latex.kind, 'latex_math');
  assert.equal(latex.expression.nodes[0].kind, 'fraction');
  const [matrix] = parseMarkdownDocument(code('latex', String.raw`\begin{bmatrix}a & b \\ c & d\end{bmatrix}`));
  assert.equal(matrix.expression.nodes[0].kind, 'matrix');
  assert.equal(matrix.expression.nodes[0].rows.length, 2);
  const [ascii] = parseMarkdownDocument(code('asciimath', 'int_{-oo}^{oo} e^{-x^2} dx = sqrt{pi}'));
  assert.equal(ascii.kind, 'asciimath_math');
  assert.ok(ascii.expression.nodes.length > 1);
});

test('preserves the legacy matrix environment and delimiter contracts', () => {
  for (const [environment, brackets] of [['matrix', ''], ['bmatrix', '[]'], ['pmatrix', '()']]) {
    const [block] = parseMarkdownDocument(code('latex', String.raw`\begin{${environment}}a & b \\ c & d\end{${environment}}`));
    assert.equal(block.kind, 'latex_math', `${environment} should remain supported`);
    assert.equal(block.expression.nodes[0].kind, 'matrix');
    assert.equal(block.expression.nodes[0].environment, environment);
    assert.equal(block.expression.nodes[0].brackets, brackets);
    assert.deepEqual(block.expression.nodes[0].rows.map((row) => row.length), [2, 2]);
  }
});

test('malformed formulas and over-limit formulas fall back to inert code', () => {
  assert.equal(parseMarkdownDocument(code('latex', String.raw`\begin{vmatrix}x\end{vmatrix}`))[0].kind, 'code_block');
  assert.equal(parseMarkdownDocument(code('latex', String.raw`\begin{matrix}a & b \\ c\end{matrix}`))[0].kind, 'code_block');
  assert.equal(parseMarkdownDocument(code('latex', 'a'.repeat(4097)))[0].kind, 'code_block');
});

test('legacy Mermaid limits accept their exact maxima and reject the next item', () => {
  const flowNodes = Array.from({ length: 32 }, (_, index) => `N${index}`);
  assert.equal(parseMarkdownDocument(code('mermaid', `flowchart TD\n${flowNodes.join('\n')}`))[0].nodes.length, 32);
  assert.equal(parseMarkdownDocument(code('mermaid', `flowchart TD\n${[...flowNodes, 'N32'].join('\n')}`))[0].kind, 'code_block');
  const flowEdges = `flowchart TD\nA\nB\n${Array.from({ length: 64 }, () => 'A --> B').join('\n')}`;
  assert.equal(parseMarkdownDocument(code('mermaid', flowEdges))[0].edges.length, 64);
  assert.equal(parseMarkdownDocument(code('mermaid', `${flowEdges}\nA --> B`))[0].kind, 'code_block');

  const participants = Array.from({ length: 16 }, (_, index) => `participant P${index} as Person ${index}`);
  const sequence = (items, messages = 1) => `sequenceDiagram\n${items.join('\n')}\n${Array.from({ length: messages }, (_, index) => `P0->>P1: Message ${index}`).join('\n')}`;
  assert.equal(parseMarkdownDocument(code('mermaid', sequence(participants)))[0].participants.length, 16);
  assert.equal(parseMarkdownDocument(code('mermaid', sequence([...participants, 'participant P16 as Extra'])))[0].kind, 'code_block');
  assert.equal(parseMarkdownDocument(code('mermaid', sequence(participants.slice(0, 2), 64)))[0].messages.length, 64);
  assert.equal(parseMarkdownDocument(code('mermaid', sequence(participants.slice(0, 2), 65)))[0].kind, 'code_block');

  const classDiagram = (classes, members = [], relations = []) => `classDiagram\n${[
    ...classes.map((name, index) => `class ${name}${index === 0 && members.length ? ` {\n${members.join('\n')}\n}` : ''}`),
    ...relations,
  ].join('\n')}`;
  const classNames = Array.from({ length: 16 }, (_, index) => `C${index}`);
  assert.equal(parseMarkdownDocument(code('mermaid', classDiagram(classNames)))[0].classes.length, 16);
  assert.equal(parseMarkdownDocument(code('mermaid', classDiagram([...classNames, 'C16'])))[0].kind, 'code_block');
  assert.equal(parseMarkdownDocument(code('mermaid', classDiagram(['Agent', 'Model'],
    Array.from({ length: 20 }, (_, index) => `+member${index}`))))[0].classes[0].members.length, 20);
  assert.equal(parseMarkdownDocument(code('mermaid', classDiagram(['Agent', 'Model'],
    Array.from({ length: 21 }, (_, index) => `+member${index}`))))[0].kind, 'code_block');
  const relations = Array.from({ length: 32 }, (_, index) => `Agent --> Model : Relation ${index}`);
  assert.equal(parseMarkdownDocument(code('mermaid', classDiagram(['Agent', 'Model'], [], relations)))[0].relations.length, 32);
  assert.equal(parseMarkdownDocument(code('mermaid', classDiagram(['Agent', 'Model'], [], [...relations, 'Agent --> Model : Extra'])))[0].kind, 'code_block');
});

test('legacy LaTeX matrix limits accept 8 by 8 and reject oversized or ragged shapes', () => {
  const rows = Array.from({ length: 8 }, () => 'a & b & c & d & e & f & g & h');
  const matrix = (value) => parseMarkdownDocument(code('latex', value))[0];
  const eight = matrix(`\\begin{matrix}${rows.join(' \\\\ ')}\\end{matrix}`);
  assert.equal(eight.kind, 'latex_math');
  assert.equal(eight.expression.nodes[0].rows.length, 8);
  assert.equal(eight.expression.nodes[0].rows[7].length, 8);
  assert.equal(matrix(`\\begin{matrix}${[...rows, 'z'].join(' \\\\ ')}\\end{matrix}`).kind, 'code_block');
  assert.equal(matrix(String.raw`\begin{matrix}a & b \\ c\end{matrix}`).kind, 'code_block');
  assert.equal(matrix(String.raw`\begin{vmatrix}a\end{vmatrix}`).kind, 'code_block');
});

test('legacy LaTeX AST node and nesting limits reject the first over-limit expression', () => {
  assert.equal(parseMarkdownDocument(code('latex', 'x'.repeat(512)))[0].kind, 'latex_math');
  assert.equal(parseMarkdownDocument(code('latex', 'x'.repeat(513)))[0].kind, 'code_block');
  const nested = (depth) => `${String.raw`\sqrt{`.repeat(depth)}x${'}'.repeat(depth)}`;
  assert.equal(parseMarkdownDocument(code('latex', nested(6)))[0].kind, 'latex_math');
  assert.equal(parseMarkdownDocument(code('latex', nested(7)))[0].kind, 'code_block');
  assert.equal(parseMarkdownDocument(code('latex', String.raw`\sqrt{}`))[0].kind, 'code_block');
  assert.equal(parseMarkdownDocument(code('latex', String.raw`\frac{1}`))[0].kind, 'code_block');
  assert.equal(parseMarkdownDocument(code('latex', String.raw`\href{https://example.invalid}{open}`))[0].kind, 'code_block');
});

test('legacy formula and diagram source-length boundaries accept the maximum and reject one character over', () => {
  const padded = (length) => `x${' '.repeat(length - 1)}`;
  for (const language of ['latex', 'asciimath']) {
    assert.notEqual(parseMarkdownDocument(code(language, padded(4096)))[0].kind, 'code_block', `${language} rejected its 4096-character limit`);
    assert.equal(parseMarkdownDocument(code(language, padded(4097)))[0].kind, 'code_block', `${language} accepted 4097 characters`);
  }
  const flowchart = (length) => `flowchart TD\nA\n%%${'x'.repeat(length - 17)}`;
  assert.equal(parseMarkdownDocument(code('mermaid', flowchart(8192)))[0].kind, 'mermaid_flowchart');
  assert.equal(parseMarkdownDocument(code('mermaid', flowchart(8193)))[0].kind, 'code_block');
});

test('legacy AsciiMath symbol names and operator aliases retain their complete mapping', () => {
  const formula = (source) => parseMarkdownDocument(code('asciimath', source))[0];
  const names = formula('alpha beta gamma delta theta lambda mu pi sigma omega oo infty int sum times cdot pm le ge neq approx rightarrow leftarrow');
  assert.equal(names.kind, 'asciimath_math');
  assert.deepEqual(names.expression.nodes.filter(({ kind }) => kind === 'symbol').map(({ text }) => text),
    ['α', 'β', 'γ', 'δ', 'θ', 'λ', 'μ', 'π', 'σ', 'ω', '∞', '∞', '∫', '∑', '×', '⋅', '±', '≤', '≥', '≠', '≈', '→', '←']);
  assert.equal(formula('sqrt{pi}').expression.nodes[0].kind, 'root');
  assert.equal(formula('<= >= != -> +- xx').kind, 'asciimath_math');
  assert.deepEqual(formula('<= >= != -> +- xx').expression.nodes.map(({ text }) => text), ['≤', '≥', '≠', '→', '±', '×']);
  for (const source of ['sqrt{}', String.raw`\href{https://example.invalid}{open}`, 'a_{', 'a^']) {
    assert.equal(formula(source).kind, 'code_block', `Malformed or unsupported AsciiMath was accepted: ${source}`);
  }
});

test('legacy Mermaid line fields accept their exact maxima and reject the first oversized value', () => {
  const parseDiagram = (body) => parseMarkdownDocument(code('mermaid', body))[0];
  assert.equal(parseDiagram(`flowchart TD\nA[${'x'.repeat(160)}]`).nodes[0].label.length, 160);
  assert.equal(parseDiagram(`flowchart TD\nA[${'x'.repeat(161)}]`).kind, 'code_block');
  assert.equal(parseDiagram(`flowchart TD\nA -->|${'x'.repeat(80)}| B`).edges[0].label.length, 80);
  assert.equal(parseDiagram(`flowchart TD\nA -->|${'x'.repeat(81)}| B`).kind, 'code_block');

  const participants = `participant ${'P'.repeat(32)} as ${'x'.repeat(120)}\nparticipant B`;
  assert.equal(parseDiagram(`sequenceDiagram\n${participants}\n${'P'.repeat(32)}->>B: ${'x'.repeat(160)}`).kind, 'mermaid_sequence');
  assert.equal(parseDiagram(`sequenceDiagram\nparticipant A as ${'x'.repeat(121)}\nparticipant B\nA->>B: ok`).kind, 'code_block');
  assert.equal(parseDiagram(`sequenceDiagram\nparticipant A\nparticipant B\nA->>B: ${'x'.repeat(161)}`).kind, 'code_block');
  assert.equal(parseDiagram(`sequenceDiagram\nparticipant ${'P'.repeat(33)}\nparticipant B\n${'P'.repeat(33)}->>B: ok`).kind, 'code_block');

  const member = (length) => `classDiagram\nclass A {\n+${'m'.repeat(length - 1)}\n}`;
  assert.equal(parseDiagram(member(80)).classes[0].members[0].length, 80);
  assert.equal(parseDiagram(member(81)).kind, 'code_block');
  const relation = (length) => `classDiagram\nclass A\nclass B\nA --> B : ${'x'.repeat(length)}`;
  assert.equal(parseDiagram(relation(120)).relations[0].label.length, 120);
  assert.equal(parseDiagram(relation(121)).kind, 'code_block');
});

test('legacy PowerShell parser fixtures preserve every sequence arrow and class relation operator', () => {
  const parseDiagram = (body) => parseMarkdownDocument(code('mermaid', body))[0];
  const sequenceArrows = ['->>', '-->>', '->', '-->'];
  const sequenceSource = ['sequenceDiagram', 'participant U as User', 'participant A as Agent',
    ...sequenceArrows.map((arrow, index) => `U${arrow}A: Message ${index}`)].join('\n');
  const sequence = parseDiagram(sequenceSource);
  assert.equal(sequence.kind, 'mermaid_sequence');
  assert.deepEqual(sequence.participants, [{ id: 'U', label: 'User' }, { id: 'A', label: 'Agent' }]);
  assert.deepEqual(sequence.messages.map(({ arrow }) => arrow), sequenceArrows);

  const classOperators = ['<|--', '*--', 'o--', '-->', '<--', '--', '..>', '..|>'];
  const classSource = ['classDiagram', 'class A', 'class B',
    ...classOperators.map((operator) => `A ${operator} B : sends`) ].join('\n');
  const classDiagram = parseDiagram(classSource);
  assert.equal(classDiagram.kind, 'mermaid_class_diagram');
  assert.deepEqual(classDiagram.relations.map(({ operator }) => operator), classOperators);

  const unsupported = parseDiagram('flowchart TD\nsubgraph Unsafe\nA --> B\nend');
  assert.deepEqual({ kind: unsupported.kind, language: unsupported.language, text: unsupported.text },
    { kind: 'code_block', language: 'mermaid', text: 'flowchart TD\nsubgraph Unsafe\nA --> B\nend' });
});

test('legacy PowerShell math fixtures preserve typed LaTeX and AsciiMath forms', () => {
  const [latex] = parseMarkdownDocument(code('latex', String.raw`x^2 + \frac{a_1}{\sqrt{b}} = \alpha`));
  assert.equal(latex.kind, 'latex_math');
  assert.ok(JSON.stringify(latex.expression).includes('"kind":"fraction"'));
  assert.ok(JSON.stringify(latex.expression).includes('"kind":"root"'));
  assert.ok(JSON.stringify(latex.expression).includes('"kind":"symbol","text":"α"'));

  const [ascii] = parseMarkdownDocument(code('asciimath', 'int_{-oo}^{oo} e^{-x^2} dx = sqrt{pi}'));
  const encodedAscii = JSON.stringify(ascii.expression);
  assert.equal(ascii.kind, 'asciimath_math');
  assert.ok(encodedAscii.includes('∫') && encodedAscii.includes('∞') && encodedAscii.includes('π'));
  assert.ok((encodedAscii.match(/"kind":"script"/gu) ?? []).length >= 3);
  assert.ok(encodedAscii.includes('"kind":"root"'));
});
