import { isValidMediaModelDirectories } from '../domain/media-model-directories.js';
import { createSettingsListReordering, moveSettingsListItem } from './settings-list-reordering.js';

export function connectMediaSearchDirectories({ input, choose, translate, standardDirectories = [] }) {
  const doc = input.ownerDocument, host = doc.createElement('fieldset');
  host.className = 'settings-group ui-group model-directory-group';
  const legend = doc.createElement('legend'); legend.textContent = translate('探索ディレクトリ');
  const list = doc.createElement('ul'); list.className = 'model-directory-list';
  const status = doc.createElement('p'); status.setAttribute('role', 'status');
  const order = createSettingsListReordering({ rows: list, document: doc, translate, move(from, to) {
    if (input.disabled) return;
    const paths = read();
    if (moveSettingsListItem(paths, from, to)) save(paths);
  } });
  const button = (label, icon, action) => {
    const node = doc.createElement('button'); node.type = 'button'; node.className = 'ui-button';
    node.setAttribute('data-icon', icon);
    node.textContent = translate(label); node.addEventListener('click', action); return node;
  };
  function read() { try { const value = JSON.parse(input.value); return Array.isArray(value) ? value : []; } catch { return []; } }
  function save(paths) {
    if (!isValidMediaModelDirectories(paths)) { status.textContent = translate('絶対パスを入力してください。重複は指定できません。'); return; }
    input.value = JSON.stringify(paths); sync(); input.dispatchEvent(new Event('change', { bubbles: true }));
  }
  const add = button('探索ディレクトリを追加', 'folder-add', async () => {
    if (input.disabled) return;
    try { const path = await choose(); if (path && !input.disabled) save([...read(), path]); }
    catch { status.textContent = translate('ディレクトリを選択できませんでした。'); }
  });
  function sync() {
    const paths = read(); list.replaceChildren();
    for (const path of standardDirectories) {
      const item = doc.createElement('li'); item.textContent = translate('標準') + ' · ' + path; list.append(item);
    }
    for (const path of paths) {
      const item = doc.createElement('li'), label = doc.createElement('span'); label.textContent = path;
      const remove = button('探索ディレクトリを除外', 'remove-directory-reference', () => { if (!input.disabled) save(paths.filter(p => p !== path)); });
      remove.setAttribute('aria-label', translate('探索ディレクトリを除外') + ': ' + path);
      item.append(order.decorate(item), label, remove); list.append(item);
    }
    add.disabled = paths.length >= 7; status.textContent = '';
  }
  input.before(host); input.hidden = true; host.append(legend, add, list, status);
  new MutationObserver(() => { host.inert = input.disabled; }).observe(input, { attributes: true, attributeFilter: ['disabled'] });
  sync();
  return { sync, setStandardDirectories(paths) { standardDirectories = paths; sync(); } };
}
