export async function inspectGuiViewTransitions(inspectSettings = async () => null, waitForDom) {
  if (typeof waitForDom !== 'function') throw new TypeError('View transition state observer is required.');
  const find = (id) => document.querySelector('#' + id);
  const panel = () => find('settings-panel');
  const toggle = () => find('settings-view-toggle');
  const sidebar = () => find('project-sidebar');
  const waitForView = (open) => waitForDom(() => {
    const currentPanel = panel();
    const request = find('conversation-request');
    const expectedFocus = open ? find('settings-search') : request?.disabled ? find('project-session-search') : request;
    return currentPanel && currentPanel.hidden === !open
      && toggle()?.getAttribute('aria-expanded') === String(open)
      && expectedFocus && document.activeElement === expectedFocus;
  }, { timeoutMs: 5000, events: ['focusin'] });
  if (!['settings-panel', 'settings-view-toggle', 'settings-close', 'project-sidebar', 'settings-search',
    'conversation-request', 'project-session-search'].every(find)) {
    throw new Error('View transition controls are missing.');
  }
  const relationship = () => ({
    controlsSettingsPanel: toggle()?.getAttribute('aria-controls')?.trim().split(/\s+/u).includes(panel()?.id) === true,
    expandedMatchesVisibility: toggle()?.getAttribute('aria-expanded') === String(!panel()?.hidden),
  });
  const focus = (expected) => ({ expectedId: expected.id, actualId: document.activeElement?.id ?? null,
    focused: document.activeElement === expected });
  if (!panel().hidden) { find('settings-close').click(); await waitForView(false); }
  const initial = relationship();
  let settings, settingsFocus, sidebarHidden, settingsInspection;
  try {
    toggle().click();
    await waitForView(true);
    settings = relationship();
    settingsFocus = focus(find('settings-search'));
    sidebarHidden = sidebar().hidden && sidebar().getClientRects().length === 0;
    settingsInspection = await inspectSettings();
  } finally {
    if (!panel().hidden) find('settings-close').click();
    await waitForView(false);
  }
  const conversation = relationship();
  const request = find('conversation-request');
  const conversationFocus = focus(request.disabled ? find('project-session-search') : request);
  const viewControlRelationship = { initial, settings, conversation };
  return { viewControlRelationship,
    viewControlRelationshipValid: Object.values(viewControlRelationship).every((state) =>
      state.controlsSettingsPanel && state.expandedMatchesVisibility),
    viewTransitionFocus: { settings: settingsFocus, conversation: conversationFocus },
    projectSidebarHiddenInSettings: sidebarHidden,
    viewTransitionFocusValid: settingsFocus.focused && conversationFocus.focused && sidebarHidden && panel().hidden,
    viewRestored: panel().hidden, settingsInspection };
}
