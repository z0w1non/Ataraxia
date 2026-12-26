// パネルの操作は既存のセッション操作へ委譲し、表示設定だけを保存する。
export function connectWorkspacePanels({ document, window, openModel, saveSetting, initial, defaultWidths, translate = text => text }) {
  const find = id => document.getElementById(id);
  const workspace = find('secondary-view');
  const sidebar = document.getElementById('workspace-project-toggle');
  const details = document.getElementById('workspace-details-toggle');
  const panel = find('workspace-details');
  const narrow = window.matchMedia('(max-width: 54.99rem)');
  let state = { sidebar_open: initial.sidebar_open ?? true, details_open: initial.details_open ?? false,
    sidebar_width: initial.sidebar_width ?? 360, details_width: initial.details_width ?? 320 };
  let mobileSidebar = false, writes = Promise.resolve();
  const resizeTargets = [
    { key: 'sidebar', element: find('project-panel'), handle: find('workspace-project-resize'), sign: 1 },
    { key: 'details', element: panel, handle: find('workspace-details-resize'), sign: -1 }
  ];
  function updateHandles() {
    for (const { key, element, handle, sign } of resizeTargets) {
      const visible = key === 'sidebar' ? (narrow.matches ? mobileSidebar : state.sidebar_open) : state.details_open;
      handle.hidden = !visible;
      handle.setAttribute('aria-valuenow', String(state[key + '_width']));
    }
  }
  for (const { key, handle, sign } of resizeTargets) {
    let drag = null;
    const setWidth = value => {
      state[key + '_width'] = Math.max(240, Math.min(480, Math.round(value)));
      workspace.style.setProperty(key === 'sidebar' ? '--project-panel-width' : '--details-width', `${state[key + '_width']}px`);
      handle.setAttribute('aria-valuenow', String(state[key + '_width']));
    };
    handle.setAttribute('aria-valuemin', '240');
    handle.setAttribute('aria-valuemax', '480');
    handle.addEventListener('pointerdown', event => {
      if (event.button !== 0 || drag) return;
      event.preventDefault();
      drag = { pointer: event.pointerId, x: event.clientX, width: state[key + '_width'] };
      handle.setPointerCapture(event.pointerId);
    });
    handle.addEventListener('pointermove', event => {
      if (drag?.pointer === event.pointerId) setWidth(drag.width + sign * (event.clientX - drag.x));
    });
    function finish(event, cancel) {
      if (drag?.pointer !== event.pointerId) return;
      const original = drag.width;
      drag = null;
      if (cancel) setWidth(original);
      else persist(key + '_width', state[key + '_width']);
    }
    handle.addEventListener('pointerup', event => finish(event, false));
    handle.addEventListener('pointercancel', event => finish(event, true));
    handle.addEventListener('lostpointercapture', event => finish(event, true));
    handle.addEventListener('dblclick', () => {
      setWidth(defaultWidths[key]);
      persist(key + '_width', state[key + '_width']);
    });
    handle.addEventListener('keydown', event => {
      if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
      event.preventDefault();
      setWidth(state[key + '_width'] + sign * (event.key === 'ArrowRight' ? 10 : -10));
      persist(key + '_width', state[key + '_width']);
    });
  }
  function persist(key, value) {
    writes = writes.then(() => saveSetting('gui.' + key, value)).catch(() => {});
  }
  function render() {
    const navigationOpen = narrow.matches ? mobileSidebar : state.sidebar_open;
    workspace.dataset.sidebarOpen = String(navigationOpen);
    workspace.dataset.detailsOpen = String(state.details_open);
    workspace.style.setProperty('--project-panel-width', `${state.sidebar_width}px`);
    workspace.style.setProperty('--details-width', `${state.details_width}px`);
    sidebar.setAttribute('aria-expanded', String(navigationOpen));
    sidebar.hidden = navigationOpen;
    find('workspace-project-close').hidden = !navigationOpen;
    const sidebarLabel = 'プロジェクトパネルを展開する';
    sidebar.setAttribute('aria-label', translate(sidebarLabel));
    sidebar.dataset.tooltip = translate(sidebarLabel);
    details.setAttribute('aria-expanded', String(state.details_open));
    details.hidden = state.details_open;
    find('workspace-details-close').hidden = !state.details_open;
    panel.hidden = !state.details_open;
    updateHandles();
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
    if (sidebar.getAttribute('aria-expanded') === 'true') find('workspace-project-close').focus();
    else sidebar.focus();
  });
  find('workspace-project-close').addEventListener('click', () => {
    if (narrow.matches) mobileSidebar = false;
    else { state.sidebar_open = false; persist('sidebar_open', false); }
    render(); sidebar.focus();
  });
  details.addEventListener('click', () => setDetails(!state.details_open));
  document.getElementById('workspace-details-close').addEventListener('click', () => setDetails(false));
  narrow.addEventListener('change', () => { mobileSidebar = false; render(); });
  function refresh() {
    find('workspace-execution-status').textContent = find('workflow-status').textContent || translate('実行情報はありません。');
    const hasArtifacts = Boolean(document.querySelector('button[data-preview-artifacts-entry-index]'));
    find('workspace-artifacts-open').hidden = !hasArtifacts;
    find('workspace-artifacts-empty').hidden = hasArtifacts;
  }
  document.getElementById('workspace-artifacts-open').addEventListener('click', () => document.querySelector('button[data-preview-artifacts-entry-index]')?.click());
  document.getElementById('composer-model-settings').addEventListener('click', openModel);
  const observer = new window.MutationObserver(refresh);
  for (const id of ['selected-session', 'workflow-status', 'conversation-entries', 'session-branch-map-open']) {
    observer.observe(find(id), { childList: true, subtree: true, characterData: true, attributes: id === 'session-branch-map-open' });
  }
  const findPanel = find('conversation-find');
  const query = document.getElementById('conversation-find-input');
  let index = -1;
  function search(direction = 0) {
    const term = query.value.trim().toLocaleLowerCase();
    const matches = term ? [...find('conversation-entries').children].filter(item => item.textContent.toLocaleLowerCase().includes(term)) : [];
    index = matches.length ? (direction ? (index + direction + matches.length) % matches.length : 0) : -1;
    matches[index]?.scrollIntoView({ block: 'nearest' });
    find('conversation-find-status').textContent = matches.length ? `${index + 1} / ${matches.length}` : '0 / 0';
  }
  let findReturnFocus;
  function setFindOpen(open) {
    if (open && findPanel.hidden) findReturnFocus = document.activeElement;
    findPanel.hidden = !open;
    if (open) query.focus();
  }
  query.addEventListener('input', () => search());
  findPanel.addEventListener('keydown', event => {
    if (event.isComposing) return;
    if (event.key === 'Enter') { event.preventDefault(); search(event.shiftKey ? -1 : 1); }
    if (event.key === 'Escape') { event.preventDefault(); setFindOpen(false); findReturnFocus?.focus(); }
  });
  findPanel.addEventListener('focusout', event => {
    if (!findPanel.contains(event.relatedTarget)) setFindOpen(false);
  });
  find('conversation-find-next').addEventListener('click', () => search(1));
  find('conversation-find-previous').addEventListener('click', () => search(-1));
  const findShortcut = event => {
    if (event.defaultPrevented || event.isComposing || document.querySelector('dialog[open]') || !find('settings-panel').hidden
        || !event.ctrlKey || event.shiftKey || event.altKey || event.metaKey || event.key.toLowerCase() !== 'f') return;
    event.preventDefault();
    setFindOpen(true);
  };
  document.addEventListener('keydown', findShortcut);
  render(); refresh();
  return { synchronize(gui) { for (const key of Object.keys(state)) if (gui[key] !== undefined) state[key] = gui[key]; render(); },
    revealSidebar() { if (narrow.matches) mobileSidebar = true; else if (!state.sidebar_open) { state.sidebar_open = true; persist('sidebar_open', true); } render(); },
    dispose() { observer.disconnect(); document.removeEventListener('keydown', findShortcut); } };
}
