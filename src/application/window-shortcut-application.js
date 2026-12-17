export async function executeWindowShortcut(action, context = {}, ports = {}) {
  const required = {
    focus_session_search: ['navigate', 'focusSearch'],
    focus_request: ['navigate', 'focusRequest'],
    toggle_settings: ['toggleSettings'],
    new_session: ['navigate', 'beginSession'],
  }[action];
  if (!Array.isArray(required)) return { status: 'ignored', action };
  const requirePorts = (names) => {
    for (const name of names) {
      if (typeof ports[name] !== 'function') throw new TypeError(`Window shortcut requires ${name}.`);
    }
  };
  if (action === 'new_session') {
    const project = String(context.pendingProject ?? '').trim() || String(context.activeProject ?? '').trim();
    if (!project) return { status: 'unavailable', action };
    requirePorts(context.hasDraft ? [...required, 'confirmDraft'] : required);
    if (context.hasDraft && !await ports.confirmDraft(project)) return { status: 'cancelled', action, project };
    ports.navigate();
    const created = await ports.beginSession(project);
    return { status: created === false ? 'cancelled' : 'executed', action, project };
  }
  requirePorts(required);
  if (action === 'toggle_settings') ports.toggleSettings();
  else {
    ports.navigate();
    if (action === 'focus_session_search') ports.focusSearch();
    else ports.focusRequest();
  }
  return { status: 'executed', action };
}
