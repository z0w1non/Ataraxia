export function assessSettingsDrawerStates(states, tabCount) {
  return tabCount >= 8 && states.length === tabCount && states.every((state) =>
    state.selected && state.pageVisible && state.searchAlwaysVisible && state.generationVisible
    && (!['model-connection', 'generation'].includes(state.pageId) || state.subpagesVerified)
    && state.visiblePageCount === 1 && state.selectedTabCount === 1 && state.controlsMatch);
}

export async function inspectSettingsDrawers(assessStates, waitForDom) {
  const settingsDrawerStates = [];
  const settingsTabs = [...document.querySelectorAll('#settings-navigation [role="tab"]')];
  const pages = [...document.querySelectorAll('[data-settings-content]')];
  try {
  for (const tab of settingsTabs) {
    tab.click();
    const pageId = tab.dataset.settingsPage;
    const page = document.querySelector('[data-settings-content="' + pageId + '"]');
    // 選択と表示が成立した時点で進み、期限超過は検査失敗として記録する。
    const ready = await waitForDom(() => tab.getAttribute('aria-selected') === 'true' && page?.getClientRects().length > 0,
      { timeoutMs: 1000, characterData: false, attributeFilter: ['aria-selected', 'hidden', 'class', 'style'] });
    let subpagesVerified = true;
    if (['model-connection', 'generation'].includes(pageId)) {
      const buttons = [...document.querySelectorAll('[data-settings-subpage-button]')];
      const expected = pageId === 'model-connection' ? 'models' : 'parameters';
      const target = buttons.find(button => button.dataset.settingsSubpageButton === expected);
      target?.click();
      const groups = [...page.querySelectorAll('[data-settings-subpage]')];
      subpagesVerified = buttons.length >= 5 && target?.getAttribute('aria-current') === 'page'
        && groups.some(group => group.dataset.settingsSubpage === expected && group.getClientRects().length > 0)
        && groups.every(group => group.dataset.settingsSubpage === expected || group.getClientRects().length === 0);
    }
    const generationVisible = pageId === 'generation'
      ? document.querySelector('#model-parameter-editor').getClientRects().length > 0
        && document.querySelector('#koboldcpp-model-file-selection').getClientRects().length === 0
      : pageId !== 'model-connection' || document.querySelector('#koboldcpp-model-file-selection').getClientRects().length > 0;
    settingsDrawerStates.push({ pageId, selected: tab.getAttribute('aria-selected') === 'true',
      pageVisible: ready && page?.getClientRects().length > 0,
      searchAlwaysVisible: document.querySelector('#settings-search').getClientRects().length > 0,
      generationVisible, subpagesVerified, visiblePageCount: pages.filter((item) => item.getClientRects().length > 0).length,
      selectedTabCount: settingsTabs.filter((item) => item.getAttribute('aria-selected') === 'true').length,
      controlsMatch: Boolean(page && tab.getAttribute('aria-controls') === page.id
        && page.getAttribute('aria-labelledby') === tab.id) });
  }
  } finally { document.querySelector('#settings-tab-display')?.click(); }
  const settingsDrawersOperated = assessStates(settingsDrawerStates, settingsTabs.length);
  return { settingsDrawerStates, settingsDrawersOperated };
}
