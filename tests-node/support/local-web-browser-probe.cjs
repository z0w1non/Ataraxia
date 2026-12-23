module.exports = async function probeLocalWeb({ project, emptyTitle, sessionTitle }) {
  const wait = (predicate) => new Promise((resolve, reject) => {
    let observer;
    const timeout = setTimeout(() => { observer.disconnect(); reject(new Error('画面状態の待機が期限を超えました。')); }, 12000);
    const check = () => {
      const value = predicate();
      if (value) { clearTimeout(timeout); observer.disconnect(); resolve(value); }
    };
    observer = new MutationObserver(check);
    observer.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true });
    check();
  });
  const button = (title) => [...document.querySelectorAll('nav button')].find((node) => node.textContent === title);
  (await wait(() => button(project))).click();
  (await wait(() => button(emptyTitle))).click();
  await wait(() => document.querySelector('article')?.textContent.includes('会話はありません。'));
  const originalFetch = window.fetch;
  try {
    window.fetch = (...args) => String(args[0]).startsWith('/api/conversation') ? Promise.reject(new Error('synthetic failure')) : originalFetch(...args);
    (await wait(() => button(sessionTitle))).click();
    await wait(() => document.querySelector('article')?.textContent.includes('取得に失敗しました。'));
  } finally { window.fetch = originalFetch; }
  (await wait(() => button(emptyTitle))).click();
  (await wait(() => button(sessionTitle))).click();
  await wait(() => document.querySelector('article')?.textContent.includes('Synthetic answer'));
  const entries = [...document.querySelectorAll('article li[data-entry-kind]')];
  const answer = [...document.querySelectorAll('article [data-entry-kind="assistant_report"] .conversation-markdown-body')]
    .find((node) => node.textContent === 'Synthetic answer');
  if (!answer) throw new Error('最終回答を選択できません。');
  const range = document.createRange();
  range.selectNodeContents(answer);
  const selection = window.getSelection();
  selection.removeAllRanges(); selection.addRange(range);
  const selected = selection.toString();
  selection.removeAllRanges();
  const roles = [...document.querySelectorAll('article [data-workflow-role] > summary')].map((node) => node.dataset.roleIcon);
  return { kinds: entries.map((node) => node.dataset.entryKind), roles, selected };
};

module.exports.probeRequests = async function probeRequests({ project, sessionTitle }) {
  const wait = (predicate) => new Promise((resolve, reject) => {
    const observer = new MutationObserver(check);
    const timeout = setTimeout(() => { observer.disconnect(); reject(new Error('依頼表示の待機が期限を超えました。')); }, 12000);
    function check() {
      const value = predicate();
      if (value) { clearTimeout(timeout); observer.disconnect(); resolve(value); }
    }
    observer.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true }); check();
  });
  const button = (text) => [...document.querySelectorAll('button')].find((node) => node.textContent === text);
  (await wait(() => button(project))).click();
  (await wait(() => button(sessionTitle))).click();
  const input = async (text) => {
    const field = await wait(() => document.querySelector('article textarea'));
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(field, text);
    field.dispatchEvent(new Event('input', { bubbles: true }));
    (await wait(() => { const send = button('送信'); return send && !send.disabled && send; })).click();
  };
  await input('synthetic complete');
  await wait(() => document.querySelector('[role="status"]')?.textContent.includes('完了'));
  await input('synthetic cancel');
  (await wait(() => button('取消'))).click();
  await wait(() => document.querySelector('[role="status"]')?.textContent.includes('取消済み'));
  return true;
};
