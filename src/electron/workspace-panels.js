// パネルの操作は既存のセッション操作へ委譲し、表示設定だけを保存する。
export function connectWorkspacePanels({ document, window, getSession, openSummary, openSettings, openModel, saveSetting, initial }) {
  const find = id => document.getElementById(id);
  const workspace = find('secondary-view');
  const sidebar = document.getElementById('workspace-sidebar-toggle');
  const details = document.getElementById('workspace-details-toggle');
  const panel = find('workspace-details');
  const narrow = window.matchMedia('(max-width: 54.99rem)');
  let state = { sidebar_open: initial.sidebar_open ?? true, details_open: initial.details_open ?? false,
    sidebar_width: initial.sidebar_width ?? 360, details_width: initial.details_width ?? 320 };
  let mobileSidebar = false, writes = Promise.resolve();
  function persist(key, value) {
    writes = writes.then(() => saveSetting('gui.' + key, value)).catch(() => {});
  }
  function render() {
    const navigationOpen = narrow.matches ? mobileSidebar : state.sidebar_open;
    workspace.dataset.sidebarOpen = String(navigationOpen);
    workspace.dataset.detailsOpen = String(state.details_open);
    workspace.style.setProperty('--sidebar-width', `${state.sidebar_width}px`);
    workspace.style.setProperty('--details-width', `${state.details_width}px`);
    sidebar.setAttribute('aria-expanded', String(navigationOpen));
    details.setAttribute('aria-expanded', String(state.details_open));
    panel.hidden = !state.details_open;
    find('workspace-sidebar-width').value = String(state.sidebar_width);
    find('workspace-details-width').value = String(state.details_width);
  }
  function setDetails(open) {
    state.details_open = open;
    persist('details_open', open);
    render();
    (open ? find('workspace-details-close') : details).focus();
  }
  sidebar.addEventListener('click', () => {
    if (narrow.matches) mobileSidebar = !mobileSidebar;
    else { state.sidebar_open = !state.sidebar_open; persist('sidebar_open', state.sidebar_open); }
    render();
    if (narrow.matches && mobileSidebar) find('workspace-sidebar-close').focus();
  });
  find('workspace-sidebar-close').addEventListener('click', () => {
    mobileSidebar = false; render(); sidebar.focus();
  });
  details.addEventListener('click', () => setDetails(!state.details_open));
  document.getElementById('workspace-details-close').addEventListener('click', () => setDetails(false));
  narrow.addEventListener('change', () => { mobileSidebar = false; render(); });
  const sidebarWidth = document.getElementById('workspace-sidebar-width');
  const detailsWidth = document.getElementById('workspace-details-width');
  for (const [key, input] of [['sidebar', sidebarWidth], ['details', detailsWidth]]) {
    input.addEventListener('input', () => { state[key + '_width'] = Number(input.value); render(); });
  }
  sidebarWidth.addEventListener('change', () => persist('sidebar_width', Number(sidebarWidth.value)));
  detailsWidth.addEventListener('change', () => persist('details_width', Number(detailsWidth.value)));
  const tabs = [...panel.querySelectorAll('[data-detail-tab]')];
  for (const tab of tabs) tab.addEventListener('click', () => {
    for (const item of tabs) item.setAttribute('aria-pressed', String(item === tab));
    for (const page of panel.querySelectorAll('[data-detail-page]')) page.hidden = page.dataset.detailPage !== tab.dataset.detailTab;
  });
  function refresh() {
    const session = getSession();
    find('workspace-detail-title').textContent = session?.title ?? '';
    find('workspace-execution-status').textContent = find('workflow-status').textContent;
    find('workspace-summary-open').disabled = !session;
    find('workspace-branch-open').disabled = find('session-branch-map-open').hidden;
    find('workspace-artifacts-open').disabled = !document.querySelector('button[data-preview-artifacts-entry-index]');
  }
  document.getElementById('workspace-summary-open').addEventListener('click', event => { const session = getSession(); if (session) openSummary(session, event.currentTarget); });
  document.getElementById('workspace-branch-open').addEventListener('click', () => find('session-branch-map-open').click());
  document.getElementById('workspace-artifacts-open').addEventListener('click', () => document.querySelector('button[data-preview-artifacts-entry-index]')?.click());
  document.getElementById('workspace-settings-open').addEventListener('click', openSettings);
  document.getElementById('composer-model-settings').addEventListener('click', openModel);
  const observer = new window.MutationObserver(refresh);
  for (const id of ['selected-session', 'workflow-status', 'conversation-entries', 'session-branch-map-open']) {
    observer.observe(find(id), { childList: true, subtree: true, characterData: true, attributes: id === 'session-branch-map-open' });
  }
  const findPanel = find('conversation-find');
  const query = document.getElementById('conversation-find-input');
  let index = -1;
  function search(next) {
    const term = query.value.trim().toLocaleLowerCase();
    const matches = term ? [...find('conversation-entries').children].filter(item => item.textContent.toLocaleLowerCase().includes(term)) : [];
    index = matches.length ? (next ? (index + 1) % matches.length : 0) : -1;
    matches[index]?.scrollIntoView({ block: 'nearest' });
    find('conversation-find-status').textContent = matches.length ? `${index + 1} / ${matches.length}` : '0 / 0';
  }
  document.getElementById('conversation-find-toggle').addEventListener('click', () => {
    findPanel.hidden = !findPanel.hidden;
    find('conversation-find-toggle').setAttribute('aria-expanded', String(!findPanel.hidden));
    if (!findPanel.hidden) query.focus();
  });
  query.addEventListener('input', () => search(false));
  query.addEventListener('keydown', event => {
    if (event.isComposing) return;
    if (event.key === 'Enter') { event.preventDefault(); search(true); }
    if (event.key === 'Escape') { findPanel.hidden = true; find('conversation-find-toggle').setAttribute('aria-expanded', 'false'); find('conversation-find-toggle').focus(); }
  });
  document.getElementById('conversation-find-next').addEventListener('click', () => search(true));
  render(); refresh();
  return { synchronize(gui) { for (const key of Object.keys(state)) if (gui[key] !== undefined) state[key] = gui[key]; render(); },
    revealSidebar() { if (narrow.matches) mobileSidebar = true; else if (!state.sidebar_open) { state.sidebar_open = true; persist('sidebar_open', true); } render(); },
    dispose() { observer.disconnect(); } };
}
