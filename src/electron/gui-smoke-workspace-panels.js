export async function inspectWorkspacePanels() {
  const find = id => document.getElementById(id);
  const api = window.ataraxia.configuration;
  const original = (await api.get()).gui;
  async function waitFor(key, value) {
    const end = Date.now() + 8000;
    while ((await api.get()).gui[key] !== value) {
      if (Date.now() > end) throw new Error('Workspace setting did not persist: ' + key);
      await new Promise(resolve => setTimeout(resolve, 25));
    }
  }
  const toggle = find('workspace-details-toggle'), close = find('workspace-details-close');
  const settingsWasOpen = !find('settings-panel').hidden;
  if (settingsWasOpen) find('settings-close').click();
  let passed = false;
  try {
    if (toggle.getAttribute('aria-expanded') === 'true') { close.click(); await waitFor('details_open', false); }
    toggle.click(); await waitFor('details_open', true);
    const panel = find('workspace-details');
    if (panel.hidden || toggle.getAttribute('aria-expanded') !== 'true') throw new Error('Details did not open.');
    for (const tab of panel.querySelectorAll('[data-detail-tab]')) {
      tab.click();
      if (tab.getAttribute('aria-pressed') !== 'true' || panel.querySelector(`[data-detail-page="${tab.dataset.detailTab}"]`).hidden) {
        throw new Error('Details section did not open.');
      }
    }
    find('conversation-find-toggle').click();
    const query = find('conversation-find-input');
    query.value = 'synthetic'; query.dispatchEvent(new Event('input', { bubbles: true }));
    if (find('conversation-find').hidden || document.activeElement !== query) throw new Error('Conversation search did not focus.');
    query.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    if (!find('conversation-find').hidden) throw new Error('Conversation search did not close.');
    find('workspace-command-open').click();
    const palette = find('workspace-command-palette'), commandSearch = find('workspace-command-search');
    if (!palette.open || document.activeElement !== commandSearch) throw new Error('Action search did not open.');
    commandSearch.value = 'settings'; commandSearch.dispatchEvent(new Event('input', { bubbles: true }));
    if (!find('workspace-command-list').querySelector('button')) throw new Error('Action search did not find settings.');
    find('workspace-command-close').click();
    if (palette.open) throw new Error('Action search did not close.');
    passed = true;
  } finally {
    if ((toggle.getAttribute('aria-expanded') === 'true') !== original.details_open) {
      if (original.details_open) toggle.click(); else close.click();
      await waitFor('details_open', original.details_open);
    }
    const overview = document.querySelector('[data-detail-tab="overview"]');
    overview.click();
    if (settingsWasOpen) find('settings-view-toggle').click();
  }
  return { passed };
}
