import { parseMarkdownDocument } from '../domain/markdown-document.js';

const svgNamespace = 'http://www.w3.org/2000/svg';
const mathNamespace = 'http://www.w3.org/1998/Math/MathML';

function element(document, tag, className) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  return node;
}

function appendInlines(document, parent, inlines) {
  for (const inline of inlines) {
    const tag = ({ strong: 'strong', italic: 'em', strike: 'del', code: 'code' })[inline.kind];
    if (!tag) {
      parent.append(document.createTextNode(inline.kind === 'link_text' ? `${inline.text} (${inline.target})` : inline.text));
      continue;
    }
    const child = element(document, tag);
    child.textContent = inline.text;
    parent.append(child);
  }
}

function renderTable(document, block) {
  const table = element(document, 'table', 'markdown-table');
  const head = element(document, 'thead');
  const headerRow = element(document, 'tr');
  for (const cell of block.headers) {
    const th = element(document, 'th');
    th.scope = 'col'; th.style.textAlign = cell.alignment;
    appendInlines(document, th, cell.inlines); headerRow.append(th);
  }
  head.append(headerRow); table.append(head);
  const body = element(document, 'tbody');
  for (const row of block.rows) {
    const tr = element(document, 'tr');
    for (const cell of row) {
      const td = element(document, 'td'); td.style.textAlign = cell.alignment;
      appendInlines(document, td, cell.inlines); tr.append(td);
    }
    body.append(tr);
  }
  table.append(body); return table;
}

function renderDiagram(document, block) {
  const wrapper = element(document, 'figure', 'markdown-diagram');
  const alternative = element(document, 'figcaption', 'markdown-diagram-alternative');
  const svg = document.createElementNS(svgNamespace, 'svg');
  svg.setAttribute('class', 'markdown-diagram-svg');
  const svgElement = (tag, attributes = {}, text) => {
    const node = document.createElementNS(svgNamespace, tag);
    for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, String(value));
    if (text !== undefined) node.append(document.createTextNode(text));
    svg.append(node); return node;
  };
  const setBounds = (width, height) => svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
  const text = (x, y, value, className = '') => svgElement('text', { x, y, ...(className ? { class: className } : {}) }, value);
  if (block.kind === 'mermaid_flowchart') {
    const vertical = ['TD', 'TB', 'BT'].includes(block.direction);
    const width = vertical ? 640 : Math.max(640, Math.ceil(block.nodes.length / 2) * 300 + 40);
    const height = vertical ? Math.max(100, block.nodes.length * 96 + 24) : Math.max(100, Math.ceil(block.nodes.length / 2) * 100 + 24);
    setBounds(width, height);
    const positions = new Map(block.nodes.map((node, index) => {
      const visualIndex = ['BT', 'RL'].includes(block.direction) ? block.nodes.length - index - 1 : index;
      const row = Math.floor(visualIndex / (vertical ? 1 : 2)); const col = vertical ? 0 : visualIndex % 2;
      return [node.id, { x: vertical ? width / 2 - 120 : 30 + (block.direction === 'RL' ? 1 - col : col) * 300, y: 12 + row * 96 }];
    }));
    for (const edge of block.edges) {
      const from = positions.get(edge.from); const to = positions.get(edge.to); if (!from || !to) continue;
      svgElement('line', { x1: from.x + 120, y1: from.y + 38, x2: to.x + 120, y2: to.y, class: 'markdown-flowchart-edge', 'data-from': edge.from, 'data-to': edge.to });
      const dx = to.x - from.x; const dy = to.y - from.y; const distance = Math.max(1, Math.hypot(dx, dy));
      const ux = dx / distance; const uy = dy / distance; const tipX = to.x + 120; const tipY = to.y;
      const baseX = tipX - ux * 10; const baseY = tipY - uy * 10;
      svgElement('polygon', { points: `${tipX},${tipY} ${baseX - uy * 4},${baseY + ux * 4} ${baseX + uy * 4},${baseY - ux * 4}`, class: 'markdown-flowchart-arrowhead' });
      if (edge.label) text((from.x + to.x) / 2 + 120, (from.y + to.y) / 2 + 20, edge.label, 'markdown-flowchart-edge-label');
    }
    for (const node of block.nodes) {
      const { x, y } = positions.get(node.id); const shape = node.shape ?? 'rect';
      if (shape === 'diamond') svgElement('polygon', { points: `${x + 120},${y} ${x + 240},${y + 19} ${x + 120},${y + 38} ${x},${y + 19}`, class: 'markdown-flowchart-diamond', 'data-node': node.id });
      else svgElement('rect', { x, y, width: 240, height: 38, rx: shape === 'round' ? 12 : 3, class: `markdown-flowchart-node markdown-flowchart-node-${shape}`, 'data-node': node.id });
      text(x + 10, y + 24, `${node.id}: ${node.label}`);
    }
    alternative.textContent = `Flowchart ${block.direction}: ${block.nodes.map((node) => `${node.id} (${node.shape}): ${node.label}`).join('; ')}. ${block.edges.map((edge) => `${edge.from} ${edge.label ? `--${edge.label}-->` : '-->'} ${edge.to}`).join('; ')}`;
  } else if (block.kind === 'mermaid_sequence') {
    const width = Math.max(320, 160 + (block.participants.length - 1) * 180); const height = 86 + block.messages.length * 46;
    setBounds(width, height);
    const centers = new Map(block.participants.map((item, index) => [item.id, 80 + index * 180]));
    block.participants.forEach((item, index) => {
      const center = 80 + index * 180;
      svgElement('rect', { x: center - 60, y: 4, width: 120, height: 38, rx: 4, class: 'markdown-sequence-participant', 'data-participant': item.id });
      text(center - 50, 28, item.label);
      svgElement('line', { x1: center, y1: 42, x2: center, y2: height - 8, class: 'markdown-sequence-lifeline', 'data-participant': item.id });
    });
    block.messages.forEach((message, index) => {
      const from = centers.get(message.from); const to = centers.get(message.to); if (from === undefined || to === undefined) return;
      const y = 72 + index * 46; const dashed = message.arrow.startsWith('--'); const direction = Math.sign(to - from) || 1;
      svgElement('line', { x1: from, y1: y, x2: to - direction * 8, y2: y, class: `markdown-sequence-message${dashed ? ' markdown-sequence-message-dashed' : ''}`, 'data-arrow': message.arrow, 'data-from': message.from, 'data-to': message.to });
      svgElement('polygon', { points: `${to},${y} ${to - direction * 9},${y - 4} ${to - direction * 9},${y + 4}`, class: 'markdown-sequence-arrowhead' });
      text((from + to) / 2, y - 8, message.text, 'markdown-sequence-message-label');
    });
    alternative.textContent = `Sequence: ${block.participants.map((item) => `${item.id}: ${item.label}`).join('; ')}. ${block.messages.map((item) => `${item.from} ${item.arrow} ${item.to}: ${item.text}`).join('; ')}`;
  } else {
    const width = 640; const positions = new Map(); let height = 24;
    block.classes.forEach((item, index) => {
      const x = 24 + (index % 2) * 310; const y = 12 + Math.floor(index / 2) * 150; const boxHeight = 42 + Math.max(1, item.members.length) * 22;
      positions.set(item.id, { x, y, width: 250, height: boxHeight }); height = Math.max(height, y + boxHeight + 20);
    });
    setBounds(width, height);
    for (const relation of block.relations) {
      const from = positions.get(relation.from); const to = positions.get(relation.to); if (!from || !to) continue;
      const startX = from.x + from.width / 2; const startY = from.y + from.height / 2;
      const endX = to.x + to.width / 2; const endY = to.y + to.height / 2;
      svgElement('line', { x1: startX, y1: startY, x2: endX, y2: endY, class: 'markdown-class-relation', 'data-operator': relation.operator, 'data-from': relation.from, 'data-to': relation.to });
      text((startX + endX) / 2 - 50, (startY + endY) / 2 - 4, `${relation.operator}${relation.label ? `: ${relation.label}` : ''}`, 'markdown-class-relation-label');
    }
    for (const item of block.classes) {
      const { x, y, width: boxWidth, height: boxHeight } = positions.get(item.id);
      svgElement('rect', { x, y, width: boxWidth, height: boxHeight, rx: 2, class: 'markdown-class-box', 'data-class': item.id });
      text(x + 8, y + 24, item.id, 'markdown-class-title');
      svgElement('line', { x1: x, y1: y + 32, x2: x + boxWidth, y2: y + 32, class: 'markdown-class-divider' });
      item.members.forEach((member, index) => text(x + 8, y + 52 + index * 22, member, 'markdown-class-member'));
    }
    alternative.textContent = `Class diagram: ${block.classes.map((item) => `${item.id}${item.members.length ? `: ${item.members.join(', ')}` : ''}`).join('; ')}. ${block.relations.map((item) => `${item.from} ${item.operator} ${item.to}${item.label ? `: ${item.label}` : ''}`).join('; ')}`;
  }
  svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', alternative.textContent);
  wrapper.append(svg, alternative); return wrapper;
}

function mathNode(document, node) {
  const tags = { sequence: 'mrow', text: 'mtext', symbol: 'mo', identifier: 'mi', number: 'mn', operator: 'mo', fraction: 'mfrac', root: 'msqrt', subscript: 'msub', superscript: 'msup', matrix: 'mtable', row: 'mtr', cell: 'mtd', group: 'mrow', script: 'mrow' };
  const tag = tags[node.kind] ?? 'mtext';
  const result = document.createElementNS(mathNamespace, tag);
  if (node.kind === 'script') {
    const scriptTag = node.subscript && node.superscript ? 'msubsup' : node.subscript ? 'msub' : 'msup';
    const script = document.createElementNS(mathNamespace, scriptTag);
    script.append(mathNode(document, node.base));
    if (node.subscript) script.append(mathNode(document, node.subscript));
    if (node.superscript) script.append(mathNode(document, node.superscript));
    result.append(script);
    return result;
  }
  if (node.text !== undefined) result.append(document.createTextNode(node.text));
  if (node.nodes) for (const child of node.nodes) result.append(mathNode(document, child));
  if (node.numerator) result.append(mathNode(document, node.numerator));
  if (node.denominator) result.append(mathNode(document, node.denominator));
  if (node.radicand) result.append(mathNode(document, node.radicand));
  if (node.rows && (node.brackets ?? '').startsWith('[')) result.append(document.createTextNode('['));
  if (node.rows && (node.brackets ?? '').startsWith('(')) result.append(document.createTextNode('('));
  if (node.rows) for (const row of node.rows) {
    const tr = document.createElementNS(mathNamespace, 'mtr');
    for (const cell of row) {
      const tableCell = document.createElementNS(mathNamespace, 'mtd');
      tableCell.append(mathNode(document, cell));
      tr.append(tableCell);
    }
    result.append(tr);
  }
  if (node.rows && (node.brackets ?? '').endsWith(']')) result.append(document.createTextNode(']'));
  if (node.rows && (node.brackets ?? '').endsWith(')')) result.append(document.createTextNode(')'));
  return result;
}

function renderMath(document, block) {
  const wrapper = element(document, 'figure', 'markdown-math');
  const math = document.createElementNS(mathNamespace, 'math'); math.setAttribute('display', 'block');
  math.setAttribute('aria-label', block.text);
  math.append(mathNode(document, block.expression));
  const alternative = element(document, 'figcaption', 'markdown-math-source'); alternative.textContent = block.text;
  wrapper.append(math, alternative); return wrapper;
}

function renderBlock(document, block) {
  if (block.kind === 'table') return renderTable(document, block);
  if (block.kind.startsWith('mermaid_')) return renderDiagram(document, block);
  if (block.kind.endsWith('_math')) return renderMath(document, block);
  if (block.kind === 'horizontal_rule') return element(document, 'hr', 'markdown-rule');
  const tags = { heading: `h${block.level}`, paragraph: 'p', quote: 'blockquote', unordered_list_item: 'li', ordered_list_item: 'li', task_list_item: 'li', code_block: 'pre' };
  const node = element(document, tags[block.kind] ?? 'p', `markdown-${block.kind}`);
  if (block.kind === 'ordered_list_item') node.setAttribute('value', String(block.number));
  if (block.kind === 'code_block') {
    const code = element(document, 'code');
    if (block.language) code.dataset.language = block.language;
    code.textContent = block.text; node.append(code);
  } else if (block.kind === 'task_list_item') {
    const checkbox = element(document, 'input'); checkbox.type = 'checkbox'; checkbox.disabled = true; checkbox.checked = block.checked;
    node.append(checkbox); appendInlines(document, node, block.inlines);
  } else if (block.inlines) appendInlines(document, node, block.inlines);
  else node.textContent = block.text;
  return node;
}

function listKind(block) {
  if (block.kind === 'ordered_list_item') return 'ordered';
  if (block.kind === 'unordered_list_item') return 'unordered';
  if (block.kind === 'task_list_item') return 'task';
  return '';
}

export function renderMarkdown(document, container, source) {
  const fragment = document.createDocumentFragment();
  const blocks = parseMarkdownDocument(source);
  for (let index = 0; index < blocks.length;) {
    const kind = listKind(blocks[index]);
    if (!kind) {
      fragment.append(renderBlock(document, blocks[index]));
      index += 1;
      continue;
    }
    const list = element(document, kind === 'ordered' ? 'ol' : 'ul', `markdown-list markdown-list-${kind}`);
    while (index < blocks.length && listKind(blocks[index]) === kind) {
      list.append(renderBlock(document, blocks[index]));
      index += 1;
    }
    fragment.append(list);
  }
  container.replaceChildren(fragment);
}

// 確定済みの同一ブロックを残し、変更された末尾だけを置き換える。
export function renderStreamingMarkdown(document, container, source, fadeMs = 0) {
  const next = document.createElement('div');
  renderMarkdown(document, next, source);
  const simple = (node) => node?.nodeType === 1 && ['P', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6'].includes(node.tagName)
    && [...node.childNodes].every((child) => child.nodeType === 3
      || (child.nodeType === 1 && child.className === 'streaming-new-text'));
  const appendText = (node, text) => {
    if (!text) return;
    if (fadeMs > 0) {
      const span = document.createElement('span');
      span.className = 'streaming-new-text';
      span.style.animationDuration = `${fadeMs}ms`;
      span.textContent = text;
      span.addEventListener('animationend', () => { if (span.parentNode) span.replaceWith(document.createTextNode(span.textContent)); }, { once: true });
      node.append(span);
    } else node.append(document.createTextNode(text));
  };
  const desired = [...next.childNodes];
  for (let index = 0; index < desired.length; index++) {
    const incoming = desired[index], current = container.childNodes[index];
    if (current?.isEqualNode(incoming)) continue;
    if (simple(current) && simple(incoming) && current.tagName === incoming.tagName
        && current.className === incoming.className && incoming.textContent.startsWith(current.textContent)) {
      const suffix = incoming.textContent.slice(current.textContent.length);
      if (fadeMs === 0 && current.querySelector('.streaming-new-text')) current.textContent = current.textContent;
      appendText(current, suffix);
      continue;
    }
    if (simple(incoming) && fadeMs > 0) {
      const text = incoming.textContent;
      incoming.textContent = '';
      appendText(incoming, text);
    }
    if (current) current.replaceWith(incoming);
    else container.append(incoming);
  }
  while (container.childNodes.length > desired.length) container.lastChild.remove();
}
