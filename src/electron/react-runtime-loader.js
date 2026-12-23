// 配布時も開発サーバーを使わず、同梱したローカルの描画環境を読み込む。
export function loadReactRuntime({ document = globalThis.document, scope = globalThis,
  source = new URL('../../assets/generated/react-runtime.js', import.meta.url).href } = {}) {
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = source;
    script.onload = () => {
      script.remove();
      if (typeof scope.ataraxiaReact?.createRoot !== 'function' || typeof scope.ataraxiaReact?.flushSync !== 'function'
          || typeof scope.ataraxiaReact?.createElement !== 'function'
          || typeof scope.ataraxiaReact?.mountSettingsControls !== 'function'
          || typeof scope.ataraxiaReact?.mountSettingsPages !== 'function'
          || typeof scope.ataraxiaReact?.mountComposer !== 'function'
          || typeof scope.ataraxiaReact?.mountInitialControls !== 'function') {
        reject(new Error('React描画環境を確認できません。'));
      } else resolve(scope.ataraxiaReact);
    };
    script.onerror = () => { script.remove(); reject(new Error('React描画環境を読み込めません。')); };
    document.head.append(script);
  });
}
