import { waitForGuiDomState } from './gui-smoke-state-wait.js';

// 拡大率の変化はDOM属性を伴わないため、表示領域と解像度の通知を購読する。
export async function waitForGuiSmokeZoomScale(expected, { view = globalThis.window, timeoutMs = 5000 } = {}) {
  if (!Number.isFinite(expected) || expected <= 0 || !view || typeof view.addEventListener !== 'function'
      || typeof view.removeEventListener !== 'function' || typeof view.matchMedia !== 'function'
      || !Number.isSafeInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 2 ** 31 - 1) {
    throw new TypeError('Zoom observation is invalid.');
  }
  return new Promise((resolve, reject) => {
    const media = view.matchMedia(`(resolution: ${expected}dppx)`);
    let deadline;
    const cleanup = () => {
      clearTimeout(deadline);
      view.removeEventListener('resize', check);
      media.removeEventListener('change', check);
    };
    const check = () => {
      if (Math.abs(view.devicePixelRatio - expected) <= 0.02) { cleanup(); resolve(true); }
    };
    view.addEventListener('resize', check);
    media.addEventListener('change', check);
    deadline = setTimeout(() => { cleanup(); reject(new Error('Zoom did not reach the requested scale.')); }, timeoutMs);
    check();
  });
}

// ウィンドウとRendererの両方が要求した表示領域へ到達するまで待つ。
export async function waitForGuiSmokeViewport(window, { width, height, timeoutMs = 5000,
  yieldControl = () => new Promise((resolve) => setTimeout(resolve, 20)) } = {}) {
  const deadline = Date.now() + timeoutMs;
  let last;
  let stable = 0;
  do {
    const bounds = window.getBounds();
    const [contentWidth, contentHeight] = window.getContentSize();
    const zoom = window.webContents.getZoomFactor();
    const viewport = await window.webContents.executeJavaScript('({ width: innerWidth, height: innerHeight })', true);
    last = { bounds, contentWidth, contentHeight, zoom, viewport };
    const roundingTolerance = Math.max(2, zoom);
    const matches = (width === undefined || Math.abs(bounds.width - width) <= 2)
      && (height === undefined || Math.abs(bounds.height - height) <= 2)
      && Math.abs(viewport.width * zoom - contentWidth) <= roundingTolerance
      && Math.abs(viewport.height * zoom - contentHeight) <= roundingTolerance;
    stable = matches ? stable + 1 : 0;
    if (stable >= 2) return last;
    if (Date.now() < deadline) await yieldControl();
  } while (Date.now() < deadline);
  throw new Error('GUI viewport did not settle: ' + JSON.stringify(last));
}

export async function inspectZoomLayout(mainWindow) {
  const previousZoom = mainWindow.webContents.getZoomFactor();
  const contents = mainWindow.webContents;
  const previousDpr = await contents.executeJavaScript('window.devicePixelRatio', true);
  const waitForZoom = async (zoom) => {
    await contents.executeJavaScript(`(${waitForGuiSmokeZoomScale.toString()})(${previousDpr * zoom / previousZoom})`, true);
    await contents.executeJavaScript('document.documentElement.getBoundingClientRect(); true', true);
  };
  try {
    mainWindow.webContents.setZoomFactor(2);
    await waitForZoom(2);
    const zoomEvaluation = await mainWindow.webContents.executeJavaScript(`(async () => {
      const waitFor = async (predicate) => {
        if (!await (${waitForGuiDomState.toString()})(predicate, { timeoutMs: 5000, events: ['toggle', 'focusin'] })) {
          throw new Error('Zoom layout control did not reach its expected state.');
        }
      };
      const sidebarToggle = document.querySelector('#workspace-sidebar-toggle');
      const sidebarInitiallyOpen = sidebarToggle?.getAttribute('aria-expanded') === 'true';
      if (!sidebarInitiallyOpen) {
        sidebarToggle?.click();
        await waitFor(() => sidebarToggle?.getAttribute('aria-expanded') === 'true');
      }
      try {
      const sessionSearch = document.querySelector('#project-session-search');
      if (sessionSearch?.value) {
        sessionSearch.value = '';
        sessionSearch.dispatchEvent(new Event('input', { bubbles: true }));
        await waitFor(() => !sessionSearch.value && !document.querySelector('#project-session-search-status')?.textContent);
      }
      const rect = (element) => {
        if (!element) return null;
        const bounds = element.getBoundingClientRect();
        const style = getComputedStyle(element);
        return { left: bounds.left, right: bounds.right, top: bounds.top, bottom: bounds.bottom,
          width: bounds.width, height: bounds.height, clientWidth: element.clientWidth, scrollWidth: element.scrollWidth,
          clientHeight: element.clientHeight, scrollHeight: element.scrollHeight, scrollTop: element.scrollTop,
          overflowY: style.overflowY, visible: bounds.width > 0 && bounds.height > 0 };
      };
      const sidebar = rect(document.querySelector('#project-sidebar'));
      const projectList = rect(document.querySelector('#project-list'));
      const projectRow = rect(document.querySelector('#project-list > li[data-project-name]'));
      const projectButtons = [...document.querySelectorAll('#project-list .project-row > [data-project-accordion]')];
      const hasNoBorder = (element) => {
        const style = getComputedStyle(element);
        return ['Top', 'Right', 'Bottom', 'Left'].every((side) =>
          Number.parseFloat(style['border' + side + 'Width']) === 0 || style['border' + side + 'Style'] === 'none');
      };
      const hasNoProjectButtonChrome = (element) => {
        if (!element) return false;
        const style = getComputedStyle(element);
        return hasNoBorder(element) && style.boxShadow === 'none'
          && (style.outlineStyle === 'none' || Number.parseFloat(style.outlineWidth) === 0);
      };
      const projectButtonBorderless = projectButtons.length > 0 && projectButtons.every((button) => {
        const label = button.querySelector('[data-project-label]');
        const actions = button.parentElement.querySelector('[data-project-actions-trigger]');
        return Boolean(label && actions) && hasNoBorder(button) && hasNoBorder(button.parentElement)
          && hasNoBorder(label) && hasNoBorder(actions) && getComputedStyle(button).boxShadow === 'none'
          && getComputedStyle(actions).boxShadow === 'none'
          && hasNoProjectButtonChrome(button.closest('li[data-project-row]'))
          && hasNoProjectButtonChrome(button) && hasNoProjectButtonChrome(button.parentElement)
          && hasNoProjectButtonChrome(label) && hasNoProjectButtonChrome(actions);
      });
      const previousFocus = document.activeElement;
      const projectButtonFocusBorderless = projectButtons.length > 0 && projectButtons.every((button) => {
        button.focus({ preventScroll: true });
        const actions = button.parentElement.querySelector('[data-project-actions-trigger]');
        return document.activeElement === button && Boolean(actions)
          && hasNoProjectButtonChrome(button.closest('li[data-project-row]'))
          && hasNoProjectButtonChrome(button) && hasNoProjectButtonChrome(actions)
          && hasNoProjectButtonChrome(actions.parentElement);
      });
      previousFocus?.focus?.({ preventScroll: true });
      const zoomTarget = window.__ataraxiaGuiSmokeZoomTarget;
      const targetSessionSelect = document.querySelector('#project-list .project-sessions:not(.archived-session-browser) [data-session-select][aria-pressed="true"]')
        ?? (zoomTarget?.sessionId ? document.querySelector('#project-list .project-sessions:not(.archived-session-browser) [data-session-select="' + CSS.escape(zoomTarget.sessionId) + '"]') : null);
      let availableSessionSelect = document.querySelector('#project-list .project-sessions:not(.archived-session-browser) [data-session-select]');
      if (!availableSessionSelect) {
        for (const project of document.querySelectorAll('#project-list > li[data-project-name]')) {
          const sessions = await window.ataraxia.sessions.list(project.dataset.projectName);
          if (!sessions.some((session) => session.archived !== true)) continue;
          const disclosure = project.querySelector('[data-project-accordion]');
          if (disclosure?.getAttribute('aria-expanded') === 'false') disclosure.click();
          await waitFor(() => project.querySelector('.project-sessions:not(.archived-session-browser) [data-session-select]'));
          availableSessionSelect = project.querySelector('.project-sessions:not(.archived-session-browser) [data-session-select]');
          if (availableSessionSelect) break;
        }
      }
      const zoomSessionSelect = targetSessionSelect ?? availableSessionSelect;
      if (zoomSessionSelect && !zoomSessionSelect.matches('[aria-pressed="true"]')) {
        const owningProject = zoomSessionSelect.closest('li[data-project-name]');
        const disclosure = owningProject?.querySelector('[data-project-accordion]');
        if (disclosure?.getAttribute('aria-expanded') === 'false') disclosure.click();
        zoomSessionSelect.click();
        await waitFor(() => zoomSessionSelect.getAttribute('aria-pressed') === 'true');
      }
      const targetSessionRow = zoomSessionSelect?.closest('li');
      let exportMenuElement = targetSessionRow?.querySelector('.session-export-menu:popover-open');
      if (!exportMenuElement) {
        const closedExportMenu = targetSessionRow?.querySelector('.session-export-menu');
        const sessionActions = targetSessionRow?.querySelector('[data-session-actions]');
        const sessionActionsTrigger = targetSessionRow?.querySelector('[data-session-actions-trigger]');
        const exportTrigger = sessionActions?.querySelector('[data-session-submenu-trigger="export"]');
        if (sessionActions && !sessionActions.matches(':popover-open')) {
          sessionActionsTrigger?.click();
          await waitFor(() => sessionActions.matches(':popover-open'));
        }
        if (closedExportMenu && !closedExportMenu.matches(':popover-open')) {
          exportTrigger?.dispatchEvent(new PointerEvent('pointerenter', { bubbles: false }));
          await waitFor(() => closedExportMenu.matches(':popover-open'));
        }
        exportMenuElement = closedExportMenu?.matches(':popover-open') ? closedExportMenu : null;
      }
      const exportMenu = rect(exportMenuElement);
      const sessionRowElement = exportMenuElement?.closest('li');
      const sessionControlElements = sessionRowElement
        ? [...sessionRowElement.querySelectorAll('[data-session-select], [data-session-actions-trigger]')]
          .filter((element) => { const bounds = element.getBoundingClientRect(); return bounds.width > 0 && bounds.height > 0; })
        : [];
      const sessionControls = sessionControlElements.map((element) => ({ ...rect(element), type: element.tagName.toLowerCase(),
        role: element.matches('[data-session-select]') ? 'session-selection' : 'session-actions-trigger',
        contentEndInset: element.matches('[data-session-select]') ? Number.parseFloat(getComputedStyle(element).paddingRight) : undefined }))
        .filter((control) => control?.visible);
      const sessionRow = sessionRowElement ? { ...rect(sessionRowElement), controls: sessionControls } : null;
      if (sessionRow) {
        const sidebarElement = document.querySelector('#project-sidebar');
        const scrollportRect = () => {
          const bounds = sidebarElement.getBoundingClientRect();
          const left = bounds.left + sidebarElement.clientLeft;
          const top = bounds.top + sidebarElement.clientTop;
          return { left, right: left + sidebarElement.clientWidth, top, bottom: top + sidebarElement.clientHeight };
        };
        const originalScrollTop = sidebarElement.scrollTop;
        const maxScrollTop = Math.max(0, sidebarElement.scrollHeight - sidebarElement.clientHeight);
        sessionRow.scrollPath = { scrollport: scrollportRect(), scrollTop: originalScrollTop, maxScrollTop };
        sessionRow.reachability = [];
        for (const controlIndex of [...new Set([0, sessionControlElements.length - 1])]) {
          const target = sessionControlElements[controlIndex];
          if (!target) continue;
          const controlBounds = target.getBoundingClientRect();
          const port = scrollportRect();
          const desiredScrollTop = sidebarElement.scrollTop + controlBounds.top - port.top;
          sidebarElement.scrollTop = Math.min(maxScrollTop, Math.max(0, desiredScrollTop));
          sidebarElement.getBoundingClientRect();
          const measured = target.getBoundingClientRect();
          sessionRow.reachability.push({ controlIndex, scrollTop: sidebarElement.scrollTop, maxScrollTop,
            scrollport: scrollportRect(), control: { left: measured.left, right: measured.right, top: measured.top, bottom: measured.bottom } });
        }
        sidebarElement.scrollTop = originalScrollTop;
        sidebarElement.getBoundingClientRect();
      }
      const primary = rect(document.querySelector('#conversation-panel'));
      const request = rect(document.querySelector('#conversation-request'));
      const submit = rect(document.querySelector('#conversation-submit'));
      const composerControlsOverlap = !request || !submit
        || (request.left < submit.right && request.right > submit.left && request.top < submit.bottom && request.bottom > submit.top);
      const projectSessionInventory = await Promise.all([...document.querySelectorAll('#project-list > li[data-project-name]')]
        .map(async (project) => {
          const sessions = await window.ataraxia.sessions.list(project.dataset.projectName);
          return { name: project.dataset.projectName, total: sessions.length,
            active: sessions.filter((session) => session.archived !== true).length,
            archived: sessions.filter((session) => session.archived === true).length };
        }));
      const documentBounds = { clientWidth: document.documentElement.clientWidth,
        scrollWidth: document.documentElement.scrollWidth, clientHeight: document.documentElement.clientHeight,
        scrollHeight: document.documentElement.scrollHeight };
      return { viewport: { width: innerWidth, height: innerHeight }, layoutMode: matchMedia('(min-width: 55rem)').matches ? 'split' : 'stacked',
        sidebarOverlay: ['fixed', 'absolute'].includes(getComputedStyle(document.querySelector('#project-sidebar')).position),
        sidebar, projectList, projectRow, projectButtonBorderless, projectButtonFocusBorderless, exportMenu, sessionRow, primary, request, submit, composerControlsOverlap,
        zoomTarget, sessionDomCount: document.querySelectorAll('#project-list .project-sessions:not(.archived-session-browser) [data-session-select]').length,
        selectedSessionDomCount: document.querySelectorAll('#project-list .project-sessions:not(.archived-session-browser) [data-session-select][aria-pressed="true"]').length,
        sessionMenuDiagnostics: { selectedId: zoomSessionSelect?.dataset.sessionId ?? null,
          rowFound: Boolean(targetSessionRow), actionsFound: Boolean(targetSessionRow?.querySelector('[data-session-actions]')),
          actionsOpen: targetSessionRow?.querySelector('[data-session-actions]')?.matches(':popover-open') ?? false,
          exportTriggerFound: Boolean(targetSessionRow?.querySelector('[data-session-submenu-trigger="export"]')),
          exportMenuFound: Boolean(targetSessionRow?.querySelector('.session-export-menu')),
          exportMenuOpen: targetSessionRow?.querySelector('.session-export-menu')?.matches(':popover-open') ?? false },
        projectSessionInventory, document: documentBounds };
      } finally {
        if (!sidebarInitiallyOpen && sidebarToggle?.getAttribute('aria-expanded') === 'true') {
          document.querySelector('#workspace-sidebar-close')?.click();
        }
      }
    })()`, true);
    if (!zoomEvaluation.projectButtonBorderless || !zoomEvaluation.projectButtonFocusBorderless || !(zoomEvaluation.layoutMode === 'stacked') || !zoomEvaluation.sidebar?.visible || !zoomEvaluation.primary?.visible
        || zoomEvaluation.sidebar.right > zoomEvaluation.document.clientWidth
        || !(zoomEvaluation.sidebar.scrollHeight > zoomEvaluation.sidebar.clientHeight)
        || !['auto', 'scroll'].includes(zoomEvaluation.sidebar.overflowY)
        || !zoomEvaluation.projectList || zoomEvaluation.projectList.right > zoomEvaluation.sidebar.right
        || zoomEvaluation.projectList.scrollWidth > zoomEvaluation.projectList.clientWidth
        || !zoomEvaluation.projectRow || zoomEvaluation.projectRow.right > zoomEvaluation.sidebar.right
        || !zoomEvaluation.exportMenu || zoomEvaluation.exportMenu.right > zoomEvaluation.projectRow.right
        || !zoomEvaluation.sidebarOverlay
        || !(zoomEvaluation.document.scrollWidth <= zoomEvaluation.document.clientWidth)
        || !(zoomEvaluation.composerControlsOverlap === false)) {
      throw new Error(`200 percent zoom layout failed: ${JSON.stringify(zoomEvaluation)}`);
    }
    return zoomEvaluation;
  } finally {
    mainWindow.webContents.setZoomFactor(previousZoom);
    await waitForZoom(previousZoom);
  }
}
