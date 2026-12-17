export async function inspectSettingsDrawers() {
  const nextFrame = () => new Promise((resolve) => {
    const fallback = setTimeout(() => { cancelAnimationFrame(frame); resolve(); }, 100);
    const frame = requestAnimationFrame(() => { clearTimeout(fallback); resolve(); });
  });
  const settingsDrawerStates = [];
  const settingsTabs = [...document.querySelectorAll('#settings-navigation [role="tab"]')];
  for (const tab of settingsTabs) {
    tab.click();
    await nextFrame();
    const pageId = tab.dataset.settingsPage;
    const page = document.querySelector('[data-settings-content="' + pageId + '"]');
    const generationVisible = pageId === 'generation'
      ? document.querySelector('#model-parameter-editor').getClientRects().length > 0
        && document.querySelector('#koboldcpp-model-file-selection').getClientRects().length === 0
      : pageId !== 'model-connection' || document.querySelector('#koboldcpp-model-file-selection').getClientRects().length > 0;
    settingsDrawerStates.push({ pageId, selected: tab.getAttribute('aria-selected') === 'true',
      pageVisible: page?.getClientRects().length > 0,
      searchAlwaysVisible: document.querySelector('#settings-search').getClientRects().length > 0,
      generationVisible });
  }
  document.querySelector('#settings-tab-display')?.click();
  const settingsDrawersOperated = settingsTabs.length >= 8 && settingsDrawerStates.length === settingsTabs.length
    && settingsDrawerStates.every((state) => state.selected && state.pageVisible && state.searchAlwaysVisible && state.generationVisible);
  return { settingsDrawerStates, settingsDrawersOperated };
}
