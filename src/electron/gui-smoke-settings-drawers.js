export function assessSettingsDrawerStates(states, tabCount) {
  return tabCount >= 8 && states.length === tabCount && states.every((state) =>
    state.selected && state.pageVisible && state.searchAlwaysVisible && state.generationVisible && state.titleMatches
    && (!['model-management', 'model-connection', 'media-generation', 'generation'].includes(state.pageId) || state.subpagesVerified)
    && state.visiblePageCount === 1 && state.selectedTabCount === 1 && state.controlsMatch);
}

export async function inspectSettingsDrawers(assessStates, waitForDom) {
  const settingsDrawerStates = [];
  const settingsTabs = [...document.querySelectorAll('#settings-navigation [role="tab"]')];
  const pages = [...document.querySelectorAll('[data-settings-content]')];
  const titleMatches = () => {
    const selected = document.querySelector('[data-settings-subpage-button][aria-current="page"]')
      ?? document.querySelector('#settings-navigation [role="tab"][aria-selected="true"]');
    const title = document.querySelector('#settings-content-title');
    return Boolean(selected?.textContent?.trim() && title?.textContent?.trim() === selected.textContent.trim()
      && title.getClientRects().length);
  };
  try {
  for (const tab of settingsTabs) {
    tab.click();
    const pageId = tab.dataset.settingsPage;
    const page = document.querySelector('[data-settings-content="' + pageId + '"]');
    // 選択と表示が成立した時点で進み、期限超過は検査失敗として記録する。
    const ready = await waitForDom(() => tab.getAttribute('aria-selected') === 'true' && page?.getClientRects().length > 0,
      { timeoutMs: 1000, characterData: false, attributeFilter: ['aria-selected', 'hidden', 'class', 'style'] });
    let subpagesVerified = true;
    if (['model-management', 'model-connection', 'media-generation', 'generation'].includes(pageId)) {
      const buttons = [...document.querySelectorAll('[data-settings-subpage-button]')];
      const labelRange = document.createRange();
      labelRange.selectNodeContents(tab);
      const parentLabelLeft = labelRange.getBoundingClientRect().left;
      const aligned = buttons.every((button) => {
        const style = getComputedStyle(button);
        const iconLeft = button.getBoundingClientRect().left + parseFloat(style.borderLeftWidth) + parseFloat(style.paddingLeft);
        return Math.abs(iconLeft - parentLabelLeft) <= 1 && style.justifyContent === 'flex-start';
      });
      const expected = pageId === 'model-management' ? 'models' : pageId === 'model-connection' ? 'connection' : pageId === 'media-generation' ? 'environment' : 'parameters';
      const target = buttons.find(button => button.dataset.settingsSubpageButton === expected);
      target?.click();
      await Promise.all([tab, target].flatMap(element => element?.getAnimations?.() ?? [])
        .map(animation => animation.finished.catch(() => {})));
      const parentStyle = getComputedStyle(tab);
      const childStyle = target && getComputedStyle(target);
      const hovered = tab.matches?.(':hover, :active') || target?.matches?.(':hover, :active');
      const selectedStylesMatch = Boolean(childStyle && parentStyle.transitionDuration === childStyle.transitionDuration
        && (hovered || parentStyle.backgroundColor === childStyle.backgroundColor));
      const groups = [...page.querySelectorAll('[data-settings-subpage]')];
      const groupMatches = (group, id) => group.dataset.settingsShared
        ? group.dataset.settingsShared.split(' ').includes(id) : group.dataset.settingsSubpage === id;
      subpagesVerified = aligned && selectedStylesMatch && buttons.length === (pageId === 'model-management' ? 5 : pageId === 'model-connection' ? 2 : pageId === 'media-generation' ? 6 : 5)
        && target?.getAttribute('aria-current') === 'page'
        && groups.some(group => groupMatches(group, expected) && group.getClientRects().length > 0)
        && groups.every(group => groupMatches(group, expected) || group.getClientRects().length === 0);
      if (pageId === 'model-management') {
        const examples = { 'image-models': 'sdxl-base-1', 'video-models': 'wan22-ti2v-5b',
          'audio-models': 'kobold-whisper-small-q5', 'shared-models': 'wan22-umt5-fp8' };
        for (const button of buttons) {
          button.click();
          const id = button.dataset.settingsSubpageButton;
          const acquisition = document.querySelector('#media-model-acquisition');
          const select = document.querySelector('#media-model-acquisition-select');
          subpagesVerified &&= groups.every(group => groupMatches(group, id) || group.getClientRects().length === 0)
            && (id === 'models' || (acquisition?.getClientRects().length > 0
              && [...select.options].some(option => option.value === examples[id])
              && [...select.options].every(option => option.value !== examples[id === 'image-models' ? 'audio-models' : 'image-models'])));
        }
        target?.click();
      }
      if (pageId === 'model-connection') {
        const runtime = document.querySelector('[data-settings-subpage-button="runtime"]');
        const panels = [...document.querySelectorAll('[data-local-runtime-backend]')];
        const hidden = panels.map(panel => panel.hidden);
        try {
          runtime?.click();
          for (const backend of ['koboldcpp', 'llama-cpp']) {
            // 非選択側も保存状態を変えずに配置だけ検査する。
            panels.forEach(panel => { panel.hidden = panel.dataset.localRuntimeBackend !== backend; });
            subpagesVerified &&= panels.length === 2 && panels.every(panel =>
              Boolean(panel.getClientRects().length) === (panel.dataset.localRuntimeBackend === backend));
            const visiblePanel = panels.find(panel => panel.dataset.localRuntimeBackend === backend);
            const groups = [...(visiblePanel?.querySelectorAll(':scope > fieldset') ?? [])];
            const gap = visiblePanel ? parseFloat(getComputedStyle(visiblePanel).rowGap) : 0;
            subpagesVerified &&= groups.length >= 4 && gap > 0 && groups.slice(1).every((group, index) =>
              group.getBoundingClientRect().top - groups[index].getBoundingClientRect().bottom >= gap - 1);
          }
        } finally {
          panels.forEach((panel, index) => { panel.hidden = hidden[index]; });
          target?.click();
        }
      }
      if (pageId === 'media-generation') {
        const prompt = document.querySelector('#generated-image-prompt');
        const original = prompt?.value;
        try {
          if (prompt) prompt.value = 'synthetic navigation check';
          for (const id of ['environment', 'image', 'video', 'audio', 'library', 'automation']) {
            const button = [...document.querySelectorAll('[data-settings-subpage-button]')]
              .find(item => item.dataset.settingsSubpageButton === id);
            button?.click();
            subpagesVerified &&= Boolean(button?.getAttribute('aria-current') === 'page'
              && groups.some(group => group.dataset.settingsSubpage === id && group.getClientRects().length > 0)
              && groups.every(group => group.dataset.settingsSubpage === id || group.getClientRects().length === 0));
          }
          subpagesVerified &&= !prompt || prompt.value === 'synthetic navigation check';
        } finally {
          if (prompt) prompt.value = original;
          document.querySelector('[data-settings-subpage-button="environment"]')?.click();
        }
      }
    }
    let headingVerified = titleMatches();
    if (['model-management', 'model-connection', 'media-generation', 'generation'].includes(pageId)) {
      const buttons = [...document.querySelectorAll('[data-settings-subpage-button]')];
      const previous = buttons.find(button => button.getAttribute('aria-current') === 'page')?.dataset.settingsSubpageButton;
      try {
        for (const button of buttons) {
          button.click();
          headingVerified &&= titleMatches();
        }
      } finally {
        if (previous) document.querySelector('[data-settings-subpage-button="' + previous + '"]')?.click();
      }
    }
    const generationVisible = pageId === 'generation'
      ? document.querySelector('#model-parameter-editor').getClientRects().length > 0
        && document.querySelector('#koboldcpp-model-file-selection').getClientRects().length === 0
      : pageId !== 'model-connection' || document.querySelector('#model-profile-manager').getClientRects().length > 0;
    settingsDrawerStates.push({ pageId, selected: tab.getAttribute('aria-selected') === 'true',
      pageVisible: ready && page?.getClientRects().length > 0,
      searchAlwaysVisible: document.querySelector('#settings-search').getClientRects().length > 0,
      generationVisible, subpagesVerified, titleMatches: headingVerified,
      visiblePageCount: pages.filter((item) => item.getClientRects().length > 0).length,
      selectedTabCount: settingsTabs.filter((item) => item.getAttribute('aria-selected') === 'true').length,
      controlsMatch: Boolean(page && tab.getAttribute('aria-controls') === page.id
        && page.getAttribute('aria-labelledby') === tab.id) });
  }
  } finally { document.querySelector('#settings-tab-display')?.click(); }
  const settingsDrawersOperated = assessStates(settingsDrawerStates, settingsTabs.length);
  return { settingsDrawerStates, settingsDrawersOperated };
}
