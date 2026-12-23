import { ModelParameterInputs } from '../../src/electron/react-model-parameter-inputs.js';

// 実際のReact部品の要素を、入力接続の単体テスト用要素へ写す。
export function createModelParameterTestGrid(Element, translate, messages) {
  const grid = new Element('div');
  const byId = new Map();
  function append(parent, value) {
    if (value == null || typeof value === 'boolean') return;
    if (Array.isArray(value)) { for (const child of value) append(parent, child); return; }
    if (typeof value !== 'object') return;
    if (typeof value.type === 'function') { append(parent, value.type(value.props)); return; }
    const node = new Element(value.type);
    for (const [key, item] of Object.entries(value.props)) {
      if (key === 'className') for (const name of item.split(' ')) node.classList.add(name);
      else if (key === 'id') { node.id = item; byId.set(item, node); }
      else if (key === 'htmlFor') node.htmlFor = item;
      else if (key !== 'children' && item != null) node.setAttribute(key, String(item));
    }
    append(node, value.props.children);
    parent.append(node);
  }
  append(grid, ModelParameterInputs({ translate, messages }));
  grid.querySelector = (selector) => byId.get(selector.slice(1)) ?? null;
  return grid;
}
