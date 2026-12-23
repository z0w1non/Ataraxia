// 所有確認済みのGUIスモークだけから呼び出す。通常の画面操作で保存済み会話を選択する。
export async function inspectDesktopConversation({ project, sessionId }) {
  const wait = (predicate) => new Promise((resolve, reject) => {
    const observer = new MutationObserver(check);
    const timeout = setTimeout(() => { observer.disconnect(); reject(new Error('会話表示の待機が期限を超えました。')); }, 12000);
    function check() {
      const value = predicate();
      if (value) { clearTimeout(timeout); observer.disconnect(); resolve(value); }
    }
    observer.observe(document.body, { childList: true, subtree: true, attributes: true, characterData: true });
    check();
  });
  const row = await wait(() => [...document.querySelectorAll('#project-list > li[data-project-name]')]
    .find((entry) => entry.dataset.projectName === project));
  const accordion = row.querySelector('[data-project-accordion]');
  if (accordion.getAttribute('aria-expanded') !== 'true') accordion.click();
  const session = await wait(() => [...row.querySelectorAll('[data-session-select]')].find((entry) => entry.dataset.sessionId === sessionId));
  session.click();
  const answer = await wait(() => [...document.querySelectorAll('#conversation-entries [data-entry-kind="assistant_report"] .conversation-markdown-body')]
    .find((node) => node.textContent.includes('Synthetic answer')));
  const kinds = [...document.querySelectorAll('#conversation-entries [data-entry-kind]')].map((node) => node.dataset.entryKind);
  const range = document.createRange(); range.selectNodeContents(answer);
  const selection = window.getSelection(); selection.removeAllRanges(); selection.addRange(range);
  const selected = selection.toString(); selection.removeAllRanges();
  const roles = [...document.querySelectorAll('#conversation-entries [data-workflow-role] > summary')].map((node) => node.dataset.roleIcon);
  return { kinds, roles, selected };
}
