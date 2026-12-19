const caseIds = ['project-start', 'project-end', 'session-start', 'session-end'];
const submenuIds = ['export', 'agent-profile', 'model-parameter-preset'];

export function assessContextMenuLayout(result) {
  const matches = (entries, ids, anchored) => Array.isArray(entries) && entries.length === ids.length
    && ids.every((id) => entries.filter((entry) => entry.id === id && entry.opened === true
      && entry.contained === true && Number.isInteger(entry.textLayout?.textCount) && entry.textLayout.textCount > 0
      && Array.isArray(entry.textLayout.overlaps) && entry.textLayout.overlaps.length === 0
      && Array.isArray(entry.textLayout.controlOverlaps) && entry.textLayout.controlOverlaps.length === 0
      && (!anchored || entry.anchored === true)).length === 1);
  return result?.restored === true && matches(result.cases, caseIds, false) && matches(result.submenus, submenuIds, true);
}

export function assessContextMenuLayoutSamples(samples) {
  return Array.isArray(samples) && samples.length === 2 && [1, 2].every((zoom) => {
    const matches = samples.filter((sample) => sample.zoom === zoom);
    return matches.length === 1 && assessContextMenuLayout(matches[0]);
  });
}

// 実際の右クリックとサブメニュー起点のイベントで配置を測る。
export async function inspectContextMenuLayout(inspectText) {
  // 折りたたまれたプロジェクト内のセッションを選ばない。
  const visibleTrigger = (selector) => [...document.querySelectorAll(selector)].find((trigger) => {
    const row = trigger.parentElement;
    const rect = row?.getBoundingClientRect();
    return row?.checkVisibility({ checkVisibilityCSS: true }) && rect?.width > 0 && rect?.height > 0;
  });
  const projectTrigger = visibleTrigger('[data-project-actions-trigger]');
  const sessionTrigger = visibleTrigger('[data-session-actions-trigger]');
  if (!projectTrigger || !sessionTrigger) throw new Error('Project and session menu fixtures are required.');
  const focused = document.activeElement;
  const scrolls = [...document.querySelectorAll('*')].filter((element) => element === document.scrollingElement
    || element.scrollHeight > element.clientHeight || element.scrollWidth > element.clientWidth)
    .map((element) => ({ element, top: element.scrollTop, left: element.scrollLeft }));
  // 非表示Windowでは描画フレームが停止し得るため、DOMのレイアウト確定も利用する。
  const frame = () => new Promise((resolve) => {
    const timer = setTimeout(() => { document.documentElement.getBoundingClientRect(); resolve(); }, 120);
    requestAnimationFrame(() => requestAnimationFrame(() => { clearTimeout(timer); resolve(); }));
  });
  const contained = (rect) => rect.width > 0 && rect.height > 0 && rect.left >= -1 && rect.top >= -1
    && rect.right <= innerWidth + 1 && rect.bottom <= innerHeight + 1;
  const cases = [];
  const submenus = [];
  try {
    for (const [kind, trigger] of [['project', projectTrigger], ['session', sessionTrigger]]) {
      const target = kind === 'project' ? trigger.closest('[data-project-row]') : trigger.parentElement;
      const menu = document.getElementById(trigger.getAttribute('popovertarget'));
      for (const [edge, x, y] of [['start', 1, 1], ['end', innerWidth - 1, innerHeight - 1]]) {
        target.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: x, clientY: y }));
        await frame();
        const opened = menu.matches(':popover-open');
        cases.push({ id: `${kind}-${edge}`, opened, contained: opened && contained(menu.getBoundingClientRect()),
          textLayout: opened ? inspectText(menu) : null });
        if (kind === 'session' && edge === 'end' && opened) {
          for (const item of menu.querySelectorAll('[data-session-submenu-trigger]')) {
            item.scrollIntoView({ block: 'nearest', behavior: 'instant' });
            item.dispatchEvent(new PointerEvent('pointerenter'));
            await frame();
            const popup = [...document.querySelectorAll('[data-session-submenu]')]
              .find((candidate) => candidate.dataset.sessionSubmenu === item.dataset.sessionSubmenuTrigger
                && candidate.matches(':popover-open'));
            const anchor = item.getBoundingClientRect();
            const rect = popup?.getBoundingClientRect();
            const sideFits = rect && (anchor.right + 8 + rect.width <= innerWidth - 8 || anchor.left - 8 - rect.width >= 8);
            const anchored = Boolean(rect && (!sideFits || Math.abs(rect.left - anchor.right - 8) <= 2
              || Math.abs(anchor.left - rect.right - 8) <= 2));
            submenus.push({ id: item.dataset.sessionSubmenuTrigger, opened: Boolean(popup),
              contained: Boolean(rect && contained(rect)), anchored, textLayout: popup ? inspectText(popup) : null });
            popup?.hidePopover();
          }
        }
        if (menu.matches(':popover-open')) menu.hidePopover();
        await frame();
      }
    }
  } finally {
    for (const menu of document.querySelectorAll('.project-context-menu:popover-open')) menu.hidePopover();
    focused?.focus({ preventScroll: true });
    for (const { element, top, left } of scrolls) element.scrollTo({ top, left, behavior: 'instant' });
    await frame();
  }
  return { cases, submenus, restored: document.activeElement === focused
    && scrolls.every(({ element, top, left }) => Math.abs(element.scrollTop - top) <= 1 && Math.abs(element.scrollLeft - left) <= 1) };
}
