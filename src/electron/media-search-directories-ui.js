import { isValidMediaModelDirectories } from '../domain/media-model-directories.js';
import { createSettingsListReordering, moveSettingsListItem } from './settings-list-reordering.js';

export function connectMediaSearchDirectories({ input, choose, translate, open, standardDirectories = [] }) {
  const doc = input.ownerDocument, host = doc.createElement('fieldset');
  host.className = 'settings-group ui-group model-directory-group';
  const legend = doc.createElement('legend'); legend.textContent = translate('探索ディレクトリ');
  const list = doc.createElement('ul'); list.className = 'model-directory-list';
  const status = doc.createElement('p'); status.setAttribute('role', 'status');
  const order = createSettingsListReordering({ rows: list, document: doc, translate,
    getRows: () => ({ children: Array.from(list.children).slice(standardDirectories.length) }), move(from, to) {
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
    function directoryRow(path, index, standard) {
      const item = doc.createElement('li'), label = doc.createElement('span');
      item.className = 'model-directory-row media-search-directory-row';
      label.className = 'model-directory-path'; label.textContent = path;
      if (!standard) item.append(order.decorate(item));
      item.append(label);
      if (standard) {
        const mark = doc.createElement('span'); mark.className = 'model-directory-standard';
        mark.setAttribute('role', 'img'); mark.setAttribute('aria-label', translate('標準'));
        mark.setAttribute('data-tooltip', translate('標準')); item.append(mark);
      }
      if (open) {
        const button = iconButton('保存済みディレクトリを開く', 'folder-open', () => {
          if (!input.disabled) void Promise.resolve(open(index, path)).catch(() => {
            status.textContent = translate('ディレクトリを開けませんでした。');
          });
        }, path);
        item.append(button);
      }
      if (!standard) item.append(iconButton('探索ディレクトリを除外', 'remove-directory-reference', () => {
        if (!input.disabled) save(paths.filter(p => p !== path));
      }, path));
      list.append(item);
    }
    function iconButton(label, icon, action, path) {
      const node = doc.createElement('button'); node.type = 'button'; node.className = 'icon-button ui-button';
      node.setAttribute('data-icon', icon); node.setAttribute('aria-label', translate(label) + ': ' + path);
      node.setAttribute('data-tooltip', translate(label)); node.addEventListener('click', action); return node;
    }
    for (const path of standardDirectories) directoryRow(path, -1, true);
    paths.forEach((path, index) => directoryRow(path, index, false));
    add.disabled = paths.length >= 7; status.textContent = '';
  }
  input.before(host); input.hidden = true; host.append(legend, add, list, status);
  new MutationObserver(() => { host.inert = input.disabled; }).observe(input, { attributes: true, attributeFilter: ['disabled'] });
  sync();
  return { sync, setStandardDirectories(paths) { standardDirectories = paths; sync(); } };
}
