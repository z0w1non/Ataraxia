const caseIds = ['project', 'session'].flatMap((kind) =>
  ['top-left', 'top-right', 'bottom-left', 'bottom-right'].map((corner) => `${kind}-${corner}`));
const submenuIds = ['export', 'agent-profile', 'model-parameter-preset'];

export function assessContextMenuLayout(result) {
  const matches = (entries, ids, anchored) => Array.isArray(entries) && entries.length === ids.length
    && ids.every((id) => entries.filter((entry) => entry.id === id && entry.opened === true
      && entry.contained === true && (anchored || entry.cornerAligned === true)
      && Number.isInteger(entry.textLayout?.textCount) && entry.textLayout.textCount > 0
      && Array.isArray(entry.textLayout.overlaps) && entry.textLayout.overlaps.length === 0
      && Array.isArray(entry.textLayout.controlOverlaps) && entry.textLayout.controlOverlaps.length === 0
      && (id === 'export' || !anchored || entry.selectionGuard === true)
      && (!anchored || (entry.anchored === true && entry.closed === true && entry.ready === true))).length === 1);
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
  const focused = document.activeElement;
  const scrolls = [...document.querySelectorAll('*')].filter((element) => element === document.scrollingElement
    || element.scrollHeight > element.clientHeight || element.scrollWidth > element.clientWidth)
    .map((element) => ({ element, top: element.scrollTop, left: element.scrollLeft }));
  // 非表示Windowでも成立したDOM状態を即時に使い、未成立時だけ再読取する。
  const waitFor = async (condition, label) => {
    const deadline = performance.now() + 3000;
    while (!condition()) {
      if (performance.now() >= deadline) throw new Error('Menu layout state timed out: ' + label);
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
  };
  const contained = (rect) => rect.width > 0 && rect.height > 0 && rect.left >= -1 && rect.top >= -1
    && rect.right <= innerWidth + 1 && rect.bottom <= innerHeight + 1;
  const cases = [];
  const submenus = [];
  let expandedForCheck;
  try {
    // 前の操作や拡大率変更で折りたたまれた一覧は検査中だけ展開する。
    if (!visibleTrigger('#project-list [data-session-actions-trigger]')) {
      expandedForCheck = [...document.querySelectorAll('#project-list [data-project-row]')]
        .find(row => row.querySelector('[data-session-actions-trigger]') && row.querySelector('[data-project-accordion][aria-expanded="false"]'))
        ?.querySelector('[data-project-accordion]');
      expandedForCheck?.click();
    }
    await waitFor(() => visibleTrigger('#project-list [data-project-actions-trigger]')
      && visibleTrigger('#project-list [data-session-actions-trigger]'), 'fixtures');
    for (const kind of ['project', 'session']) {
      for (const [edge, x, y] of [['top-left', 1, 1], ['top-right', innerWidth - 1, 1],
        ['bottom-left', 1, innerHeight - 1], ['bottom-right', innerWidth - 1, innerHeight - 1]]) {
        // 他のメニューの開閉で React が一覧を再描画するため操作直前に取得する。
        const selector = `#project-list [data-${kind}-actions-trigger]`;
        let trigger = visibleTrigger(selector);
        let target = kind === 'project' ? trigger?.closest('[data-project-row]') : trigger?.parentElement;
        let menu = document.getElementById(trigger?.getAttribute('popovertarget'));
        if (!target || !menu) throw new Error('Menu fixture disappeared: ' + kind);
        const open = () => target.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: x, clientY: y }));
        open();
        let replacements = 0;
        try { await waitFor(() => {
          // 一覧が再描画された場合だけ、新しい実要素に同じ操作を再送する。
          if (!target.isConnected || !menu.isConnected) {
            if (++replacements > 2) throw new Error('Menu fixture repeatedly replaced: ' + kind);
            trigger = visibleTrigger(selector);
            target = kind === 'project' ? trigger?.closest('[data-project-row]') : trigger?.parentElement;
            menu = document.getElementById(trigger?.getAttribute('popovertarget'));
            if (!target || !menu) throw new Error('Menu fixture disappeared: ' + kind);
            open();
          }
          return menu.matches(':popover-open') && menu.getBoundingClientRect().width > 0
            && (kind !== 'session' || (trigger.getAttribute('aria-expanded') === 'true' && Boolean(menu.style.left)));
        }, kind + '-' + edge); } catch (error) {
          throw new Error(error.message + ' ' + JSON.stringify({ targetConnected: target.isConnected,
            menuConnected: menu.isConnected, open: menu.matches(':popover-open'),
            width: menu.getBoundingClientRect().width, expanded: trigger.getAttribute('aria-expanded'),
            positioned: Boolean(menu.style.left) }));
        }
        const opened = menu.matches(':popover-open');
        const rect = opened ? menu.getBoundingClientRect() : null;
        const horizontalGap = rect && (edge.endsWith('left') ? rect.left : innerWidth - rect.right);
        const verticalGap = rect && (edge.startsWith('top') ? rect.top : innerHeight - rect.bottom);
        const cornerAligned = Boolean(rect && Math.abs(horizontalGap - 8) <= 3 && Math.abs(verticalGap - 8) <= 3);
        cases.push({ id: `${kind}-${edge}`, opened, cornerAligned,
          ...(!cornerAligned ? { horizontalGap, verticalGap } : {}), contained: opened && contained(rect),
          textLayout: opened ? inspectText(menu) : null });
        if (kind === 'session' && edge === 'bottom-right' && opened) {
          for (const submenuId of ['export', 'agent-profile', 'model-parameter-preset']) {
            // 各操作を同じ閉じた状態から開始し、前の子メニューのフォーカス復帰を分離する。
            if (menu.matches(':popover-open')) menu.hidePopover();
            open();
            await waitFor(() => {
              if (document.querySelector('#secondary-view')?.dataset.sidebarOpen === 'false') {
                document.querySelector('#workspace-project-toggle')?.click();
                if (menu.matches(':popover-open')) menu.hidePopover();
                open();
              }
              return menu.matches(':popover-open') && menu.getBoundingClientRect().width > 0;
            }, submenuId + '-root');
            const findTrigger = () => menu.querySelector(`[data-session-submenu-trigger="${submenuId}"]`);
            let item = findTrigger();
            if (!item) throw new Error('Missing submenu trigger: ' + submenuId);
            // 設定内の選択画面は親メニューを開いてから測定する。
            const ancestors = [];
            for (let parent = item.parentElement?.closest('[data-session-submenu]'); parent;
              parent = parent.parentElement?.closest('[data-session-submenu]')) ancestors.unshift(parent);
            for (const parent of ancestors) {
              if (!parent.matches(':popover-open')) parent.previousElementSibling.click();
              await waitFor(() => parent.matches(':popover-open'), parent.dataset.sessionSubmenu + '-parent');
            }
            const selectionMenu = [...menu.querySelectorAll('[data-session-submenu]')]
              .find((candidate) => candidate.dataset.sessionSubmenu === item.dataset.sessionSubmenuTrigger);
            const select = selectionMenu?.querySelector('select');
            const save = selectionMenu?.querySelector('button');
            const selectionGuard = item.dataset.sessionSubmenuTrigger === 'export' || Boolean(select && save
              && (select.options.length === 0 ? save.disabled : !save.disabled && Boolean(select.value)));
            item.scrollIntoView({ block: 'nearest', behavior: 'instant' });
            item.focus({ preventScroll: true });
            item.click();
            let popup, retryAt = performance.now() + 200, retries = 0;
            try { await waitFor(() => {
              // 拡大率変更に伴う遅延したパネル折りたたみ後も実際の操作経路を表示する。
              if (document.querySelector('#secondary-view')?.dataset.sidebarOpen === 'false') {
                document.querySelector('#workspace-project-toggle')?.click();
                return false;
              }
              item = findTrigger();
              popup = [...document.querySelectorAll('[data-session-submenu]')]
                .find((candidate) => candidate.dataset.sessionSubmenu === submenuId
                  && candidate.matches(':popover-open'));
              if (!popup && item?.isConnected && retries < 3 && performance.now() >= retryAt) {
                item.click();
                retries++; retryAt = performance.now() + 200;
              }
              return popup && item?.getAttribute('aria-expanded') === 'true' && popup.getBoundingClientRect().width > 0;
            }, submenuId); } catch (error) {
              throw new Error(error.message + ' ' + JSON.stringify({ connected: item?.isConnected,
                expanded: item?.getAttribute('aria-expanded'), triggerWidth: item?.getBoundingClientRect().width,
                rootOpen: menu.matches(':popover-open'), rootWidth: menu.getBoundingClientRect().width,
                hiddenAncestors: (() => { const result = []; for (let node = menu.parentElement; node; node = node.parentElement) {
                  if (getComputedStyle(node).display === 'none') result.push({ tag: node.tagName, id: node.id, className: node.className });
                } return result; })(),
                popupWidth: popup?.getBoundingClientRect().width,
                parents: ancestors.map(parent => ({ id: parent.dataset.sessionSubmenu, open: parent.matches(':popover-open'), width: parent.getBoundingClientRect().width })),
                open: [...document.querySelectorAll('[data-session-submenu]:popover-open')].map(node => node.dataset.sessionSubmenu), retries }));
            }
            const ready = () => item.dataset.sessionSubmenuTrigger === 'export'
              ? Boolean(popup.querySelector('[data-export-action="copy"]:not(:disabled)')
                && popup.querySelector('[data-export-action="save"]:not(:disabled)'))
              : Boolean(popup.querySelector('select option') && popup.querySelector('button:not(:disabled)'));
            await waitFor(ready, item.dataset.sessionSubmenuTrigger + '-ready');
            const isAnchored = () => {
              const anchor = item.getBoundingClientRect(), rect = popup.getBoundingClientRect();
              const sideFits = anchor.right + 8 + rect.width <= innerWidth - 8 || anchor.left - 8 - rect.width >= 8;
              return !sideFits || Math.abs(rect.left - anchor.right - 8) <= 2 || Math.abs(anchor.left - rect.right - 8) <= 2;
            };
            try { await waitFor(isAnchored, item.dataset.sessionSubmenuTrigger + '-anchored'); }
            catch (error) {
              const anchor = item.getBoundingClientRect(), rect = popup.getBoundingClientRect();
              throw new Error(error.message + ' ' + JSON.stringify({ viewport: [innerWidth, innerHeight],
                anchor: [anchor.left, anchor.top, anchor.right, anchor.bottom],
                popup: [rect.left, rect.top, rect.right, rect.bottom],
                position: [popup.style.left, popup.style.top], open: popup.matches(':popover-open') }));
            }
            const anchor = item.getBoundingClientRect();
            const rect = popup?.getBoundingClientRect();
            const sideFits = rect && (anchor.right + 8 + rect.width <= innerWidth - 8 || anchor.left - 8 - rect.width >= 8);
            const anchored = Boolean(rect && (!sideFits || Math.abs(rect.left - anchor.right - 8) <= 2
              || Math.abs(anchor.left - rect.right - 8) <= 2));
            const textLayout = popup ? inspectText(popup) : null;
            popup?.hidePopover();
            await waitFor(() => !popup?.matches(':popover-open') && item.getAttribute('aria-expanded') === 'false',
              item.dataset.sessionSubmenuTrigger + '-closed');
            submenus.push({ id: item.dataset.sessionSubmenuTrigger, opened: Boolean(popup), closed: true, ready: true,
              contained: Boolean(rect && contained(rect)), anchored, selectionGuard, textLayout });
            for (const parent of ancestors.reverse()) if (parent.matches(':popover-open')) parent.hidePopover();
          }
        }
        if (menu.matches(':popover-open')) menu.hidePopover();
        await waitFor(() => !menu.matches(':popover-open') && (kind !== 'session'
          || (trigger.getAttribute('aria-expanded') === 'false' && !menu.style.left)), kind + '-closed');
      }
    }
  } finally {
    for (const menu of document.querySelectorAll('.project-context-menu:popover-open')) menu.hidePopover();
    if (expandedForCheck?.isConnected && expandedForCheck.getAttribute('aria-expanded') === 'true') expandedForCheck.click();
    // body は通常 focus() で復帰できないため、現在の操作要素のフォーカスを解除する。
    if (focused === document.body) document.activeElement?.blur();
    else focused?.focus({ preventScroll: true });
    for (const { element, top, left } of scrolls) element.scrollTo({ top, left, behavior: 'instant' });
    try {
      await waitFor(() => document.activeElement === focused && scrolls.every(({ element, top, left }) =>
        Math.abs(element.scrollTop - top) <= 1 && Math.abs(element.scrollLeft - left) <= 1), 'restore');
    } catch (error) {
      const describe = element => ({ tag: element?.tagName, id: element?.id, connected: element?.isConnected });
      throw new Error(error.message + ' ' + JSON.stringify({ focused: describe(focused),
        active: describe(document.activeElement), scrolls: scrolls.filter(({ element, top, left }) =>
          Math.abs(element.scrollTop - top) > 1 || Math.abs(element.scrollLeft - left) > 1)
          .map(({ element, top, left }) => ({ ...describe(element), top, left, actualTop: element.scrollTop,
            actualLeft: element.scrollLeft })).slice(0, 12) }));
    }
  }
  return { cases, submenus, restored: document.activeElement === focused
    && scrolls.every(({ element, top, left }) => Math.abs(element.scrollTop - top) <= 1 && Math.abs(element.scrollLeft - left) <= 1) };
}
