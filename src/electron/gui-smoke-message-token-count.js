export async function inspectDisplayedBodyTokens(target, expectedKind, { waitForDom } = {}) {
  const owner = target?.closest('li[data-entry-kind]');
  const actionHasExpectedKind = owner?.dataset.tokenCountSourceKind === expectedKind;
  owner?.scrollIntoView?.();
  const resultShown = !!actionHasExpectedKind && await waitForDom(() =>
    /[\d,]+ tokens/u.test(owner.querySelector('.conversation-entry-timestamp')?.textContent ?? ''),
  { timeoutMs: 15000 });
  return { available: !!owner, actionHasExpectedKind, resultShown };
}
