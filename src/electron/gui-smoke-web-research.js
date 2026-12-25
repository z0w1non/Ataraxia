// 次の検索要求で古い応答を解放し、取消後の競合を決定的に再現する。
export function createGuiSmokeWebSearchFetch() {
  let release;
  let delivered;
  let delivery;
  const response = (delayed) => new Response(JSON.stringify({ results: [
    { title: delayed ? '遅延した古い検索結果' : '合成Web記事',
      url: 'https://news.example.test/article', content: '合成検索概要', publishedDate: '2026-12-07' },
  ] }), { status: 200, headers: { 'content-type': 'application/json' } });
  return async (url) => {
    const delayed = new URL(url).searchParams.get('q') === 'Synthetic delayed GUI query';
    if (delayed) {
      delivery = new Promise((resolve) => { delivered = resolve; });
      await new Promise((resolve) => { release = resolve; });
      const result = response(true);
      delivered();
      return result;
    }
    if (release) {
      release();
      release = undefined;
      await delivery;
    }
    return response(false);
  };
}

export async function inspectWebResearch(messages) {
  const setValue = (selector, value) => {
    const control = document.querySelector(selector);
    if (!control || control.disabled || control.readOnly) throw new Error('Unavailable web research control: ' + selector);
    control.value = String(value);
    control.dispatchEvent(new Event('input', { bubbles: true }));
  };
  const setChecked = (selector, checked) => {
    const control = document.querySelector(selector);
    if (!control || control.disabled) throw new Error('Unavailable web research control: ' + selector);
    if (control.checked !== checked) control.click();
  };

  const settingsPanel = document.querySelector('#settings-panel');
  if (settingsPanel.hidden) document.querySelector('#settings-view-toggle').click();
  document.querySelector('#settings-tab-web-search')?.click();
  const waitFor = async (predicate, timeout = 6000) => {
    const deadline = Date.now() + timeout;
    while (Date.now() < deadline) { if (predicate()) return true; await new Promise((resolve) => setTimeout(resolve, 25)); }
    return false;
  };
  const ready = await waitFor(() => !settingsPanel.hidden
    && document.querySelector('#settings-tab-web-search')?.getAttribute('aria-selected') === 'true'
    && !document.querySelector('#web-search-enabled')?.disabled
    && !document.querySelector('#web-search-settings-save')?.disabled);
  if (!ready) return { passed: false, ready };
  const webSearchDetails = document.querySelector('#web-search-settings-details');
  if (webSearchDetails && !webSearchDetails.open) webSearchDetails.querySelector(':scope > summary')?.click();
  setChecked('#web-search-enabled', true);
  setValue('#web-search-endpoint', 'https://search.example.test');
  setValue('#web-search-maximum-results', '5');
  document.querySelector('#web-search-settings-save').click();
  const settingsSaved = await waitFor(() => document.querySelector('#web-search-settings-status').textContent === messages['Web検索設定を保存しました。']);
  if (!settingsPanel.hidden) document.querySelector('#settings-close').click();
  const inputTools = document.querySelector('#composer-input-tools');
  const inputToolsInitiallyOpen = inputTools.open;
  if (!inputTools.open) inputTools.querySelector('summary').click();
  if (!document.querySelector('#conversation-composer-tools #web-search-open')?.checkVisibility({ checkVisibilityCSS: true })) throw new Error('Web search control is hidden.');
  const composer = document.querySelector('#conversation-request');
  const composerBefore = composer.value;
  const conversationBefore = document.querySelector('#conversation-entries')?.textContent ?? '';
  const open = document.querySelector('#web-search-open'); open.click();
  const dialog = document.querySelector('#web-search-dialog');
  const waitForSearchReady = async () => {
    if (!await waitFor(() => dialog.open && !document.querySelector('#web-search-query')?.disabled
        && !document.querySelector('#web-search-submit')?.disabled)) {
      throw new Error('Web search dialog did not become ready.');
    }
  };
  await waitForSearchReady();
  const searchButton = document.querySelector('#web-search-submit');
  setValue('#web-search-query', 'Synthetic delayed GUI query');
  searchButton.click();
  const delayedSearchStarted = await waitFor(() => searchButton.disabled
    && document.querySelector('#web-research-status').textContent === messages['検索中です。']);
  document.querySelector('#web-search-close').click();
  open.click();
  const retryDialogOpen = await waitFor(() => dialog.open);
  await waitForSearchReady();
  const retryEnabledAfterCancel = !searchButton.disabled;
  const retryInitiallyClear = document.querySelectorAll('#web-search-results input[type=checkbox]').length === 0
    && document.querySelector('#web-research-status').textContent === '';
  setValue('#web-search-query', 'Synthetic GUI query');
  searchButton.click();
  const resultsShown = await waitFor(() => document.querySelectorAll('#web-search-results input[type=checkbox]').length === 1);
  const staleSearchResultSuppressed = resultsShown
    && document.querySelector('#web-search-results').textContent.includes('合成Web記事')
    && !document.querySelector('#web-search-results').textContent.includes('遅延した古い検索結果');
  const closedSearchCanRetry = delayedSearchStarted && retryDialogOpen && retryEnabledAfterCancel
    && retryInitiallyClear && staleSearchResultSuppressed;
  document.querySelector('#web-search-results input[type=checkbox]')?.click();
  const read = document.querySelector('#web-page-read');
  const pageReadEnabledForSingleSelection = !read.disabled;
  read.click();
  const pageShown = await waitFor(() => document.querySelector('#web-page-preview').textContent.includes('合成ページ本文'));
  const noAutomaticInsertion = composer.value === composerBefore;
  document.querySelector('#web-page-insert').click();
  const pageInserted = composer.value.includes('合成ページ本文')
    && document.querySelector('#project-status').textContent === messages['未検証のWeb参考情報を依頼の下書きへ挿入しました。送信はしていません。'];
  const pageInsertDidNotSend = conversationBefore === (document.querySelector('#conversation-entries')?.textContent ?? '');
  composer.value = composerBefore; composer.dispatchEvent(new Event('input', { bubbles: true }));
  open.click();
  await waitForSearchReady();
  setValue('#web-search-query', 'Synthetic GUI query');
  searchButton.click();
  await waitFor(() => document.querySelectorAll('#web-search-results input[type=checkbox]').length === 1);
  document.querySelector('#web-search-results input[type=checkbox]')?.click();
  document.querySelector('#web-results-insert').click();
  const referenceInserted = composer.value.includes('合成Web記事')
    && document.querySelector('#project-status').textContent === messages['未検証のWeb参考情報を依頼の下書きへ挿入しました。送信はしていません。'];
  const referenceInsertDidNotSend = conversationBefore === (document.querySelector('#conversation-entries')?.textContent ?? '');
  const finalDraft = composer.value;
  composer.value = composerBefore; composer.dispatchEvent(new Event('input', { bubbles: true }));
  const resultCount = document.querySelectorAll('#web-search-results input[type=checkbox]').length;
  const dialogClosedAfterInsert = !dialog.open;
  const pageStayedUninsertedUntilAction = noAutomaticInsertion && pageInserted;
  if (!inputToolsInitiallyOpen) inputTools.querySelector('summary').click();
  return { passed: Boolean(settingsSaved && resultsShown && resultCount === 1 && closedSearchCanRetry
    && pageReadEnabledForSingleSelection && pageShown && pageStayedUninsertedUntilAction && pageInsertDidNotSend
    && referenceInserted && referenceInsertDidNotSend && dialogClosedAfterInsert),
    settingsSaved, resultsShown, resultCount,
    searchStatus: document.querySelector('#web-research-status').textContent,
    pageReadEnabledForSingleSelection, pageShown,
    pageStatus: document.querySelector('#web-research-status').textContent,
    pageStayedUninsertedUntilAction, pageInsertDidNotSend,
    referenceInserted, referenceInsertDidNotSend, finalDraft, dialogClosedAfterInsert,
    closedSearchCanRetry };
    
}
