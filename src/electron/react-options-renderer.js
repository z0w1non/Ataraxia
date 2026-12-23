import { createReactList } from './react-list.js';

// 選択肢の子ノードをReactに任せ、選択値と変更操作は呼び出し側で管理する。
export function createReactOptionsRenderer(runtime) {
  const views = new Map();
  let revision = 0;
  return Object.freeze({
    update(select, rows) {
      if (!select || !Array.isArray(rows) || rows.some((row) => typeof row?.value !== 'string'
          || typeof row.label !== 'string' || (row.disabled !== undefined && typeof row.disabled !== 'boolean')
          || (row.modelName !== undefined && typeof row.modelName !== 'string'))
          || new Set(rows.map((row) => row.value)).size !== rows.length) {
        throw new TypeError('選択肢が不正です。');
      }
      if (!views.has(select)) views.set(select, createReactList(select, runtime));
      const current = ++revision;
      views.get(select).updateElements(rows.map(({ value, label, disabled, modelName }) =>
        runtime.createElement('option', { key: current + ':' + value, className: 'ui-option', value,
          disabled: disabled === true, ...(modelName === undefined ? {} : { 'data-model-name': modelName }) }, label)));
    },
    dispose(select) {
      views.get(select)?.dispose();
      views.delete(select);
    },
    disposeAll() {
      for (const view of views.values()) view.dispose();
      views.clear();
    },
  });
}
