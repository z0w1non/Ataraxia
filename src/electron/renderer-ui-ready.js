export function markRendererUiReady(target = window) {
  target.__ataraxiaUiReady = true;
  target.dispatchEvent(new Event('ataraxia-ui-ready'));
}

export function waitForRendererUiReady({ target = window, timeoutMs = 20000 } = {}) {
  if (target.__ataraxiaUiReady === true) return Promise.resolve(true);
  return new Promise((resolve, reject) => {
    const ready = () => { clearTimeout(timer); resolve(true); };
    const timer = setTimeout(() => {
      target.removeEventListener('ataraxia-ui-ready', ready);
      reject(new Error('画面初期化の期限を超過しました。'));
    }, timeoutMs);
    target.addEventListener('ataraxia-ui-ready', ready, { once: true });
  });
}
