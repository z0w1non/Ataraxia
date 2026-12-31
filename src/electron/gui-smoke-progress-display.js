// 実際の共通部品を描画し、操作対象と幅を DOM から確認する。
export async function inspectProgressDisplay() {
  const runtime = window.ataraxiaReact;
  const host = document.createElement('div');
  host.style.cssText = 'position:fixed;inset:0 auto auto 0;width:420px;z-index:9999';
  document.body.append(host);
  const root = runtime.createRoot(host);
  const cancelled = [];
  const render = (progress, stage = 'generating') => runtime.flushSync(() => root.render(runtime.createElement(runtime.ConversationMediaProgress, {
    translate: value => value, onCancel: index => cancelled.push(index),
    jobs: [{ index: 0, type: 'image', name: '検証', status: 'running', stage, progress, startedAt: Date.now() },
      { index: 1, type: 'video', name: '待機', status: 'queued' }],
  })));
  try {
    render(9);
    const width = () => host.querySelector('progress')?.getBoundingClientRect().width;
    const firstWidth = width();
    render(99);
    // 通知監視が動作した後も進捗がカードに残ることを確認する。
    await Promise.resolve();
    const stable = firstWidth > 0 && Math.abs(width() - firstWidth) < 0.5;
    const button = host.querySelector('button[aria-label="検証：この生成を取消"]');
    button?.click();
    const percent = host.querySelector('.progress-percent')?.textContent === '99%';
    const status = host.querySelector('[role="status"]');
    const visibleStatus = status?.textContent === '生成中' && !status.hidden && status.getBoundingClientRect().width > 0
      && status.getBoundingClientRect().height > 0 && getComputedStyle(status).visibility !== 'hidden';
    const noDuplicateStop = ![...host.querySelectorAll('button')].some(item => item.textContent === '依頼を停止');
    render(undefined, 'checking');
    const checking = host.querySelector('[role="status"]')?.textContent === '容量確認中';
    return { stable, percent, visibleStatus, checking, noDuplicateStop, individual: cancelled.length === 1 && cancelled[0] === 0,
      unknown: !host.querySelector('progress'), inputStop: Boolean(document.querySelector('#conversation-stop')) };
  } finally {
    runtime.flushSync(() => root.unmount());
    host.remove();
  }
}
