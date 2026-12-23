// この領域の子ノードはReactだけが更新する。
export function createReactTextRenderer(element, { createRoot, flushSync } = {}) {
  if (!element || typeof createRoot !== 'function' || typeof flushSync !== 'function') {
    throw new TypeError('React描画の依存が不足しています。');
  }
  const root = createRoot(element);
  let disposed = false;
  return Object.freeze({
    update(text) {
      if (disposed) throw new Error('React描画は破棄済みです。');
      if (typeof text !== 'string') throw new TypeError('描画内容は文字列で指定してください。');
      flushSync(() => root.render(text));
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      root.unmount();
    },
  });
}
