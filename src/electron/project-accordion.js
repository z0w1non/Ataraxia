export function connectProjectAccordion(trigger, panel, initiallyExpanded = true) {
  let expanded = Boolean(initiallyExpanded);
  const setExpanded = (value) => {
    expanded = Boolean(value);
    trigger.setAttribute('aria-expanded', String(expanded));
    panel.hidden = !expanded;
  };
  trigger.addEventListener('click', () => setExpanded(!expanded));
  setExpanded(expanded);
  return Object.freeze({ setExpanded });
}

// 一覧を作り直す間だけ、実在する行の開閉状態と表示位置を保持する。
export function captureProjectListView(panel, list) {
  const expanded = new Map();
  for (const row of list.querySelectorAll('[data-project-row]')) {
    const trigger = row.querySelector('[data-project-accordion]');
    if (trigger) expanded.set(row.dataset.projectName, trigger.getAttribute('aria-expanded') === 'true');
  }
  const bounds = panel.getBoundingClientRect();
  let anchor = null;
  for (const element of list.querySelectorAll('[data-project-accordion], [data-session-select]')) {
    const rect = element.getBoundingClientRect();
    if (rect.height <= 0 || rect.bottom <= bounds.top || rect.top >= bounds.bottom) continue;
    const project = element.closest('[data-project-row]')?.dataset.projectName;
    if (project) anchor = { project, session: element.dataset.sessionId ?? null, offset: rect.top - bounds.top };
    break;
  }
  const focused = panel.ownerDocument?.activeElement;
  const focusRow = focused?.closest?.('[data-project-row]');
  const focus = focusRow && list.contains(focused) && (focused.matches('[data-project-accordion], [data-session-select]'))
    ? { project: focusRow.dataset.projectName, session: focused.dataset.sessionId ?? null } : null;
  return { expanded, anchor, focus };
}

export function restoreProjectListPosition(panel, list, view) {
  const find = ({ project, session }) => {
    const row = [...list.querySelectorAll('[data-project-row]')].find(item => item.dataset.projectName === project);
    return session ? [...(row?.querySelectorAll('[data-session-select]') ?? [])].find(item => item.dataset.sessionId === session)
      : row?.querySelector('[data-project-accordion]');
  };
  const document = panel.ownerDocument;
  if (view?.focus && document && [document.body, panel].includes(document.activeElement)) {
    const focused = find(view.focus);
    if (focused?.getBoundingClientRect().height > 0) focused.focus({ preventScroll: true });
  }
  if (!view?.anchor) return false;
  const { offset } = view.anchor;
  const target = find(view.anchor);
  if (!target) return false;
  const rect = target.getBoundingClientRect(), bounds = panel.getBoundingClientRect();
  if (rect.height <= 0) return false;
  panel.scrollTop += rect.top - bounds.top - offset;
  return true;
}
