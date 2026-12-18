export async function inspectGuiViewTransitions(inspectSettings = async () => null) {
  const settle = () => new Promise((resolve) => {
    const fallback = setTimeout(() => { cancelAnimationFrame(frame); resolve(); }, 100);
    const frame = requestAnimationFrame(() => { clearTimeout(fallback); resolve(); });
  });
  const panel = document.querySelector('#settings-panel');
  const toggle = document.querySelector('#settings-view-toggle');
  const close = document.querySelector('#settings-close');
  const sidebar = document.querySelector('#project-sidebar');
  const search = document.querySelector('#settings-search');
  const request = document.querySelector('#conversation-request');
  const sessionSearch = document.querySelector('#project-session-search');
  if (![panel, toggle, close, sidebar, search, request, sessionSearch].every(Boolean)) {
    throw new Error('View transition controls are missing.');
  }
  const relationship = () => ({
    controlsSettingsPanel: toggle.getAttribute('aria-controls')?.trim().split(/\s+/u).includes(panel.id) === true,
    expandedMatchesVisibility: toggle.getAttribute('aria-expanded') === String(!panel.hidden),
  });
  const focus = (expected) => ({ expectedId: expected.id, actualId: document.activeElement?.id ?? null,
    focused: document.activeElement === expected });
  if (!panel.hidden) { close.click(); await settle(); }
  const initial = relationship();
  let settings, settingsFocus, sidebarHidden, settingsInspection;
  try {
    toggle.click();
    await settle();
    settings = relationship();
    settingsFocus = focus(search);
    sidebarHidden = sidebar.hidden && sidebar.getClientRects().length === 0;
    settingsInspection = await inspectSettings();
  } finally {
    if (!panel.hidden) close.click();
    await settle();
  }
  const conversation = relationship();
  const conversationFocus = focus(request.disabled ? sessionSearch : request);
  const viewControlRelationship = { initial, settings, conversation };
  return { viewControlRelationship,
    viewControlRelationshipValid: Object.values(viewControlRelationship).every((state) =>
      state.controlsSettingsPanel && state.expandedMatchesVisibility),
    viewTransitionFocus: { settings: settingsFocus, conversation: conversationFocus },
    projectSidebarHiddenInSettings: sidebarHidden,
    viewTransitionFocusValid: settingsFocus.focused && conversationFocus.focused && sidebarHidden && panel.hidden,
    viewRestored: panel.hidden, settingsInspection };
}
