// 同じ設定リスト内の順序だけを変更する。入力欄自体はドラッグ対象にしない。
export function createSettingsListReordering({ rows, document = rows.ownerDocument, getRows = () => rows, move, translate = String }) {
  let dragging, over;
  function clearDrag() {
    dragging?.classList?.remove('settings-reorder-dragging');
    over?.classList?.remove('settings-reorder-over');
    dragging = over = undefined;
  }
  function indexOf(row) { return [...getRows().children].indexOf(row); }
  function decorate(row) {
    const handle = document.createElement('button');
    row.classList?.add('settings-reorder-item');
    handle.type = 'button'; handle.className = 'icon-button ui-button settings-reorder-handle';
    handle.setAttribute('data-icon', 'reorder');
    handle.draggable = true;
    const description = translate('並べ替え。上下矢印キーでも移動できます。');
    handle.setAttribute('aria-label', description);
    handle.setAttribute('data-tooltip', description);
    handle.addEventListener('dragstart', event => {
      clearDrag(); dragging = row; row.classList?.add('settings-reorder-dragging');
      if (event.dataTransfer) { event.dataTransfer.effectAllowed = 'move'; event.dataTransfer.setData('text/plain', 'settings-order'); }
    });
    handle.addEventListener('dragend', clearDrag);
    row.addEventListener('dragover', event => {
      if (!dragging || indexOf(dragging) < 0 || indexOf(row) < 0) return;
      event.preventDefault(); if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
      if (over !== row) {
        over?.classList?.remove('settings-reorder-over');
        over = row; row.classList?.add('settings-reorder-over');
      }
    });
    row.addEventListener('dragleave', event => {
      if (over === row && !row.contains?.(event.relatedTarget)) {
        row.classList?.remove('settings-reorder-over'); over = undefined;
      }
    });
    row.addEventListener('drop', event => {
      if (!dragging) return;
      const from = indexOf(dragging), to = indexOf(row);
      clearDrag();
      if (from < 0 || to < 0) return;
      event.preventDefault(); if (from !== to) move(from, to);
    });
    handle.addEventListener('keydown', event => {
      if (!['ArrowUp', 'ArrowDown'].includes(event.key)) return;
      const from = indexOf(row), to = from + (event.key === 'ArrowUp' ? -1 : 1);
      if (from < 0 || to < 0 || to >= getRows().children.length) return;
      event.preventDefault(); move(from, to);
      getRows().children[to]?.querySelector?.('.settings-reorder-handle')?.focus();
    });
    return handle;
  }
  return { decorate };
}

export function moveSettingsListItem(items, from, to) {
  if (from < 0 || to < 0 || from >= items.length || to >= items.length || from === to) return false;
  items.splice(to, 0, items.splice(from, 1)[0]);
  return true;
}
