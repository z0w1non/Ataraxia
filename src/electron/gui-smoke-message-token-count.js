export async function countBodyTokensFromContextMenu(target, expectedKind, {
  document: page = globalThis.document, MouseEvent: MouseEventType = globalThis.MouseEvent, waitForDom,
} = {}) {
  if (!target) return { available: false, expectedKind };
  target.dispatchEvent(new MouseEventType('contextmenu', { bubbles: true, cancelable: true, clientX: 8, clientY: 8 }));
  const owner = target.closest('li[data-entry-kind]');
  const action = owner?.querySelector('[data-count-conversation-body-tokens="true"]');
  const actionHasExpectedKind = action?.dataset.tokenCountSourceKind === expectedKind;
  const status = page.querySelector('#project-status');
  if (!actionHasExpectedKind) return { available: Boolean(action), actionHasExpectedKind, resultShown: false, result: status.textContent };
  // 前の計測結果で次の操作を完了と判定しない。
  status.textContent = '';
  action.click();
  const resultShown = await waitForDom(() => /単独メッセージ:|Standalone message:/u.test(status.textContent),
    { root: page.documentElement, timeoutMs: 5000 });
  return { available: true, actionHasExpectedKind, resultShown, result: status.textContent };
}
