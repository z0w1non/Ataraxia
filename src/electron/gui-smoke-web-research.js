export async function inspectWebResearch() {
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
  const settingsSaved = await waitFor(() => document.querySelector('#web-search-settings-status').textContent.includes('保存しました'));
  const referenceToolsDetails = document.querySelector('#reference-tools-details');
  if (!referenceToolsDetails.open) referenceToolsDetails.querySelector(':scope > summary')?.click();
  const composer = document.querySelector('#conversation-request');
  const composerBefore = composer.value;
  const conversationBefore = document.querySelector('#conversation-entries')?.textContent ?? '';
  const open = document.querySelector('#web-search-open'); open.click();
  const dialog = document.querySelector('#web-search-dialog');
  const dialogOpenDeadline = Date.now() + 5000;
  while (Date.now() < dialogOpenDeadline && !dialog.open) await new Promise((resolve) => setTimeout(resolve, 20));
  const searchButton = document.querySelector('#web-search-submit');
  setValue('#web-search-query', 'Synthetic delayed GUI query');
  searchButton.click();
  const delayedSearchStarted = await waitFor(() => searchButton.disabled
    && document.querySelector('#web-research-status').textContent.includes('検索中'));
  document.querySelector('#web-search-close').click();
  open.click();
  const retryDialogOpen = await waitFor(() => dialog.open);
  const retryEnabledAfterCancel = !searchButton.disabled;
  await new Promise((resolve) => setTimeout(resolve, 700));
  const staleSearchResultSuppressed = document.querySelectorAll('#web-search-results input[type=checkbox]').length === 0
    && document.querySelector('#web-research-status').textContent === '';
  const closedSearchCanRetry = delayedSearchStarted && retryDialogOpen && retryEnabledAfterCancel
    && staleSearchResultSuppressed && !searchButton.disabled;
  setValue('#web-search-query', 'Synthetic GUI query');
  searchButton.click();
  const resultsShown = await waitFor(() => document.querySelectorAll('#web-search-results input[type=checkbox]').length === 1);
  document.querySelector('#web-search-results input[type=checkbox]')?.click();
  const read = document.querySelector('#web-page-read');
  const pageReadEnabledForSingleSelection = !read.disabled;
  read.click();
  const pageShown = await waitFor(() => document.querySelector('#web-page-preview').textContent.includes('合成ページ本文'));
  const noAutomaticInsertion = composer.value === composerBefore;
  document.querySelector('#web-page-insert').click();
  const pageInserted = composer.value.includes('合成ページ本文') && composer.value.includes('未検証');
  const pageInsertDidNotSend = conversationBefore === (document.querySelector('#conversation-entries')?.textContent ?? '');
  composer.value = composerBefore; composer.dispatchEvent(new Event('input', { bubbles: true }));
  open.click();
  const secondDialogOpenDeadline = Date.now() + 5000;
  while (Date.now() < secondDialogOpenDeadline && !dialog.open) await new Promise((resolve) => setTimeout(resolve, 20));
  setValue('#web-search-query', 'Synthetic GUI query');
  searchButton.click();
  await waitFor(() => document.querySelectorAll('#web-search-results input[type=checkbox]').length === 1);
  document.querySelector('#web-search-results input[type=checkbox]')?.click();
  document.querySelector('#web-results-insert').click();
  const referenceInserted = composer.value.includes('合成Web記事') && composer.value.includes('未検証');
  const referenceInsertDidNotSend = conversationBefore === (document.querySelector('#conversation-entries')?.textContent ?? '');
  const finalDraft = composer.value;
  composer.value = composerBefore; composer.dispatchEvent(new Event('input', { bubbles: true }));
  const resultCount = document.querySelectorAll('#web-search-results input[type=checkbox]').length;
  const dialogClosedAfterInsert = !dialog.open;
  const pageStayedUninsertedUntilAction = noAutomaticInsertion && pageInserted;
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
