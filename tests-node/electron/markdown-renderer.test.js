import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { renderMarkdown } from '../../src/electron/markdown-renderer.js';

class TestNode {
  constructor(tagName, namespaceURI = '') { this.tagName = tagName; this.namespaceURI = namespaceURI; this.children = []; this.attributes = {}; this.dataset = {}; this.style = {}; this._text = ''; }
  append(...items) { for (const item of items) { if (item.tagName === '#fragment') this.children.push(...item.children); else this.children.push(item); } }
  replaceChildren(...items) { this.children = []; this.append(...items); }
  setAttribute(name, value) { this.attributes[name] = value; }
  set textContent(value) { this._text = String(value); this.children = []; }
  get textContent() { return this._text + this.children.map((child) => child.textContent).join(''); }
  get innerHTML() { throw new Error('Renderer must never read or write innerHTML'); }
  set innerHTML(_) { throw new Error('Renderer must never read or write innerHTML'); }
  getElements(tagName) { return [ ...(this.tagName === tagName ? [this] : []), ...this.children.flatMap((child) => child.getElements?.(tagName) ?? []) ]; }
}

function createDocument() {
  return {
    createElement: (tag) => new TestNode(tag),
    createElementNS: (namespace, tag) => new TestNode(tag, namespace),
    createTextNode: (text) => { const node = new TestNode('#text'); node._text = String(text); return node; },
    createDocumentFragment: () => new TestNode('#fragment'),
  };
}

test('preserves explicit Markdown ordered-list numbers in Chromium list items', () => {
  const document = createDocument(); const container = new TestNode('div');
  renderMarkdown(document, container, '3. Third item\n7) Seventh item');
  const [list] = container.getElements('ol');
  assert.ok(list, 'ordered list must use native list semantics');
  assert.deepEqual(list.children.map((item) => item.attributes.value), ['3', '7'],
    'each item must keep its explicit source number instead of being renumbered from one');
  assert.deepEqual(list.children.map((item) => item.textContent), ['Third item', 'Seventh item'],
    'the marker is provided by the browser and must not be duplicated in item text');
});

test('renders allowed Markdown as inert DOM, SVG and MathML nodes with accessible alternatives', () => {
  const document = createDocument(); const container = new TestNode('div');
  renderMarkdown(document, container, [
    '# **Answer**', '<script>run()</script> [unsafe](javascript:run)',
    '```mermaid\nflowchart TD\nA[Start]\nB[End]\nA -->|next| B\n```',
    '```latex\n\\frac{x_1}{2}\n```',
    '```mermaid\nclassDiagram\nclass Agent {\n+run()\n}\nclass Model\nAgent --> Model : calls\n```',
    '```latex\n\\begin{bmatrix}a & b \\\\ c & d\\end{bmatrix}\n```',
  ].join('\n\n'));
  assert.equal(container.children[0].tagName, 'h1');
  assert.deepEqual(container.getElements('script'), []);
  assert.deepEqual(container.getElements('a'), [], 'Links remain inert text with provenance');
  assert.ok(container.textContent.includes('<script>run()</script>'));
  assert.ok(container.textContent.includes('unsafe (javascript:run)'));
  assert.equal(container.getElements('svg').length, 2);
  assert.equal(container.getElements('line').filter((node) => ['markdown-flowchart-edge', 'markdown-class-relation'].includes(node.attributes.class)).length, 2);
  assert.equal(container.getElements('figcaption').length, 4);
  assert.equal(container.getElements('math').length, 2);
  assert.equal(container.getElements('msubsup').length, 0);
  assert.match(container.getElements('svg')[0].attributes['aria-label'], /A \(rect\): Start/u);
  assert.match(container.getElements('svg')[1].attributes['aria-label'], /Agent/u);
  assert.doesNotMatch(container.getElements('svg')[1].attributes['aria-label'], /undefined/u);
  assert.ok(container.textContent.includes('[a'), 'bmatrix delimiters should survive MathML rendering');
});

test('renders matrix, bmatrix and pmatrix with the legacy delimiter and cell layout', () => {
  const document = createDocument(); const container = new TestNode('div');
  renderMarkdown(document, container, ['matrix', 'bmatrix', 'pmatrix']
    .map((environment) => `\`\`\`latex\n${String.raw`\begin{${environment}}a & b \\ c & d\end{${environment}}`}\n\`\`\``)
    .join('\n\n'));
  const mathBlocks = container.getElements('math');
  assert.equal(mathBlocks.length, 3);
  for (const [index, [environment, expectedText]] of [
    ['matrix', 'abcd'], ['bmatrix', '[abcd]'], ['pmatrix', '(abcd)'],
  ].entries()) {
    const math = mathBlocks[index]; const table = math.getElements('mtable')[0];
    assert.ok(table, `${environment} should render a MathML table`);
    assert.equal(table.getElements('mtr').length, 2);
    assert.deepEqual(table.getElements('mtr').map((row) => row.getElements('mtd').length), [2, 2]);
    assert.equal(math.textContent, expectedText, `${environment} delimiter rendering changed`);
    assert.equal(math.attributes['aria-label'], String.raw`\begin{${environment}}a & b \\ c & d\end{${environment}}`);
    const caption = container.children[index].getElements('figcaption')[0];
    assert.ok(caption, `${environment} should retain a selectable formula source`);
    assert.equal(caption.textContent, math.attributes['aria-label']);
  }
});

test('renders Mermaid diagram semantics as distinct shapes, lifelines, class members and relationship operators', () => {
  const document = createDocument(); const container = new TestNode('div');
  renderMarkdown(document, container, [
    ['```mermaid', 'flowchart TD', 'A[Start]', 'B{Decision}', 'C(Done)', 'A -->|next| B', 'B --> C', '```'].join('\n'),
    ['```mermaid', 'sequenceDiagram', 'participant U as User', 'participant A as Agent', 'U->>A: Request', 'A-->>U: Answer', '```'].join('\n'),
    ['```mermaid', 'classDiagram', 'class Agent {', '+run()', '}', 'class Model', 'Agent ..> Model : calls', '```'].join('\n'),
  ].join('\n\n'));
  const svgs = container.getElements('svg');
  const diagramAlternatives = container.children.map((figure) => figure.children.find((item) => item.tagName === 'figcaption'));
  assert.equal(svgs.length, 3);
  assert.deepEqual(svgs.map((svg) => svg.attributes['aria-label']), diagramAlternatives.map((item) => item.textContent),
    'each diagram must retain a selectable text alternative identical to its accessible name');
  assert.match(diagramAlternatives[0].textContent, /A --next--> B; B --> C/u,
    'unlabeled flowchart edges must keep the normal arrow form');
  assert.match(diagramAlternatives[1].textContent, /U ->> A: Request; A -->> U: Answer/u,
    'sequence alternative must identify participants, message direction, and text');
  assert.match(diagramAlternatives[2].textContent, /Agent: \+run\(\); Model\. Agent \.\.> Model: calls/u,
    'class alternative must identify members and relationship direction');
  assert.equal(svgs[0].getElements('polygon').filter((node) => node.attributes.class === 'markdown-flowchart-diamond').length, 1);
  assert.equal(svgs[0].getElements('rect').filter((node) => node.attributes.rx === '12').length, 1);
  assert.equal(svgs[0].getElements('line').filter((node) => node.attributes.class === 'markdown-flowchart-edge').length, 2);
  assert.equal(svgs[0].getElements('polygon').filter((node) => node.attributes.class === 'markdown-flowchart-arrowhead').length, 2);
  assert.equal(svgs[1].getElements('line').filter((node) => node.attributes.class === 'markdown-sequence-lifeline').length, 2);
  assert.equal(svgs[1].getElements('line').filter((node) => node.attributes.class === 'markdown-sequence-message markdown-sequence-message-dashed').length, 1);
  assert.ok(svgs[1].textContent.includes('Request') && svgs[1].textContent.includes('Answer'));
  assert.ok(svgs[2].textContent.includes('+run()'));
  assert.equal(svgs[2].getElements('line').filter((node) => node.attributes['data-operator'] === '..>').length, 1);
  assert.ok(svgs[2].textContent.includes('..>: calls'));
});

test('wraps contiguous Markdown items in semantic lists and separates list kinds', () => {
  const document = createDocument(); const container = new TestNode('div');
  renderMarkdown(document, container, [
    '- first', '- second', '', '1. numbered', '2. next', '', '- [ ] pending', '- [x] done', '* [X] also verified', '', 'after',
  ].join('\n'));

  const lists = [...container.children.filter(({ tagName }) => ['ul', 'ol'].includes(tagName))];
  assert.deepEqual(lists.map(({ tagName, children }) => [tagName, children.map(({ tagName: childTag }) => childTag)]), [
    ['ul', ['li', 'li']], ['ol', ['li', 'li']], ['ul', ['li', 'li', 'li']],
  ]);
  assert.equal(container.children.at(-1).tagName, 'p');
  assert.deepEqual(container.getElements('input').map(({ checked }) => checked), [false, true, true]);
});

test('renderer implementation uses no HTML parsing or markup assignment APIs', async () => {
  const source = await readFile(new URL('../../src/electron/markdown-renderer.js', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /innerHTML|DOMParser|insertAdjacentHTML/u);
});

test('GUI translation smoke compares the untranslated dialog source with persisted message text', async () => {
  const [smokeSource, uiSource] = await Promise.all([
    readFile(new URL('../../src/electron/gui-smoke-message-translation.js', import.meta.url), 'utf8'),
    readFile(new URL('../../src/electron/project-ui.js', import.meta.url), 'utf8'),
  ]);
  assert.match(smokeSource, /message-translation-source'\)\.textContent\s*===\s*entriesBeforeTranslation\.entries\[entryIndex\]\?\.body/u);
  assert.match(uiSource, /messageTranslationSource\.textContent\s*=\s*entry\.body/u);
});
import { createStreamingTextQueue } from '../../src/electron/streaming-text-queue.js';

test('生成表示は書記素を分割せず、完了時に残りを表示し停止後は更新しない', () => {
  const timers = new Map(), renders = [];
  let id = 0;
  const queue = createStreamingTextQueue({ render: (text, animated) => renders.push([text, animated]),
    schedule: (callback) => { timers.set(++id, callback); return id; }, cancel: (key) => timers.delete(key) });
  const tick = () => { const [key, callback] = timers.entries().next().value; timers.delete(key); callback(); };
  queue.update('A👩‍'); tick();
  assert.deepEqual(renders, [['A', true]]);
  queue.update('A👩‍💻e\u0301!'); tick();
  assert.deepEqual(renders.at(-1), ['A👩‍💻', true]);
  queue.finish();
  assert.deepEqual(renders.at(-1), ['A👩‍💻e\u0301!', false]);
  assert.equal(timers.size, 0);
  queue.update('A👩‍💻e\u0301!追加'); queue.dispose();
  assert.equal(timers.size, 0);
  queue.update('別の回答');
  assert.equal(timers.size, 0);
});

test('動きを減らす場合は即時表示し再生成では前の本文を引き継がない', () => {
  const renders = [];
  const queue = createStreamingTextQueue({ enabled: () => false, render: (text, animated) => renders.push([text, animated]) });
  queue.update('最初'); queue.update('再生成');
  assert.deepEqual(renders, [['最初', false], ['再生成', false]]);
  queue.dispose();
});
