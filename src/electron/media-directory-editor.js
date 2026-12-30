import { isValidMediaModelDirectories } from '../domain/media-model-directories.js';
import { createSettingsListReordering, moveSettingsListItem } from './settings-list-reordering.js';

export function connectMediaDirectoryEditor({ input, choose, translate }) {
  const doc = input.ownerDocument, host = doc.createElement('div');
  host.className = 'structured-json-form';
  input.before(host); input.hidden = true;
  const rows = doc.createElement('div'), status = doc.createElement('p');
  status.setAttribute('role', 'status'); host.append(rows);
  const button = (label, icon, action) => {
    const el = doc.createElement('button'); el.type = 'button'; el.className = 'ui-button';
    el.setAttribute('data-icon', icon);
    el.textContent = translate(label); el.addEventListener('click', action); return el;
  };
  let paths = [];
  const order = createSettingsListReordering({ rows, document: doc, translate, move(from, to) {
    if (moveSettingsListItem(paths, from, to)) { stage(); draw(); }
  } });
  function sync() {
    try { const parsed = JSON.parse(input.value); paths = Array.isArray(parsed) ? [...parsed] : []; }
    catch { paths = []; }
    draw();
  }
  function stage() { input.value = JSON.stringify(paths, null, 2); }
  function draw() {
    rows.replaceChildren();
    paths.forEach((path, index) => {
      const row = doc.createElement('div'); row.className = 'structured-json-row';
      const text = doc.createElement('input'); text.type = 'text'; text.className = 'ui-input';
      text.setAttribute('aria-label', translate('保存先') + ' ' + (index + 1)); text.value = path;
      text.addEventListener('input', () => { paths[index] = text.value; stage(); });
      row.append(order.decorate(row), text, button('削除', 'trash', () => { paths.splice(index, 1); stage(); draw(); })); rows.append(row);
    });
    add.disabled = browse.disabled = paths.length >= 7;
  }
  const add = button('保存先を追加', 'folder-add', () => { paths.push(''); stage(); draw(); });
  const browse = button('ディレクトリを選択', 'folder-open', async () => {
    try {
      const path = await choose();
      if (path && !input.disabled && paths.length < 7) { paths.push(path); stage(); draw(); }
    } catch { status.textContent = translate('ディレクトリを選択できませんでした。'); }
  });
  const save = button('保存先を保存', 'save', () => {
    if (!isValidMediaModelDirectories(paths)) { status.textContent = translate('絶対パスを入力してください。重複は指定できません。'); return; }
    status.textContent = '';
    stage(); input.dispatchEvent(new Event('change', { bubbles: true }));
  });
  host.append(add, browse, save, status);
  new MutationObserver(() => { host.inert = input.disabled; }).observe(input, { attributes: true, attributeFilter: ['disabled'] });
  sync();
  return { sync };
}
