// 画面操作の単体テストでは描画内容の検証を部品テストに任せる。
export const reactRendererStub = Object.freeze({
  createRoot() { return { render() {}, unmount() {} }; },
  createElement(type, props, children) { return { type, props, children }; },
  flushSync(callback) { callback(); },
  McpResourceFields() {},
});
