const voidElements = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr']);

export function createMarkupElementIndex(markup) {
  const positions = [];
  const parents = [];
  let current = null;
  const tokens = /<!--[\s\S]*?-->|<\/?([a-z][\w:-]*)\b[^>]*>/giu;
  for (const match of markup.matchAll(tokens)) {
    if (match[0].startsWith('<!--')) continue;
    const tagName = match[1].toLowerCase();
    const end = match.index + match[0].length;
    if (match[0].startsWith('</')) {
      let open = current;
      while (open && open.tagName !== tagName) open = open.parent;
      if (open) current = open.parent;
    } else if (!voidElements.has(tagName) && !/\/\s*>$/u.test(match[0])) {
      current = { tagName, markup: match[0], end, parent: current };
    } else continue;
    positions.push(end);
    parents.push(current);
  }
  return (position) => {
    let low = 0;
    let high = positions.length;
    while (low < high) {
      const middle = Math.floor((low + high) / 2);
      if (positions[middle] <= position) low = middle + 1;
      else high = middle;
    }
    const stack = [];
    for (let node = parents[low - 1]; node; node = node.parent) {
      stack.push({ tagName: node.tagName, markup: node.markup, end: node.end });
    }
    return stack.reverse();
  };
}
