// Reactが一覧と行を所有し、既存の行操作は行の内部に接続する。
export function isProjectRefreshRoot(root, projectList, dialogLayer) {
  if (projectList.contains(root)) return true;
  if (!dialogLayer.contains(root)) return false;
  const dialog = root.closest('dialog');
  return Boolean(dialog && !dialog.open && dialog.matches(
    '.project-rename-dialog, .archived-session-dialog, .quick-request-manager, .project-agent-profile-dialog'));
}

export function createReactList(list, { createRoot, flushSync } = {}) {
  if (!list || [createRoot, flushSync].some((value) => typeof value !== 'function')) {
    throw new TypeError('一覧の描画依存が不足しています。');
  }
  const root = createRoot(list);
  let disposed = false;
  return Object.freeze({
    updateElements(elements) {
      if (disposed) throw new Error('一覧は破棄済みです。');
      if (!Array.isArray(elements)) throw new TypeError('一覧の要素が不正です。');
      flushSync(() => root.render(elements));
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      root.unmount();
    },
  });
}
