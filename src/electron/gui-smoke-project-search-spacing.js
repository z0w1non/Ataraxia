export async function inspectProjectSearchSpacing(mainWindow) {
  const result = {};
    const projectSearchSpacing = await mainWindow.webContents.executeJavaScript(`(async () => {
      const input = document.querySelector('#project-session-search');
      const status = document.querySelector('#project-session-search-status');
      if (input.value) {
        input.value = '';
        input.dispatchEvent(new Event('input', { bubbles: true }));
      }
      const list = document.querySelector('#project-list');
      const deadline = Date.now() + 5000;
      while (Date.now() < deadline && (status.textContent || !list.firstElementChild))
        await new Promise(resolve => setTimeout(resolve, 20));
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      const search = input.closest('.search-input').getBoundingClientRect();
      const firstRow = list.querySelector(':scope > li:not([hidden]) > .project-row');
      const trigger = firstRow?.querySelector('[data-project-accordion]');
      const measure = () => {
        const rows = firstRow?.getBoundingClientRect();
        const padding = firstRow ? parseFloat(getComputedStyle(firstRow.parentElement).paddingBlockStart) : 0;
        return { gap: rows ? rows.top - padding - search.bottom : null, padding,
          listInset: rows ? rows.top - padding - list.getBoundingClientRect().top : null };
      };
      const initial = measure();
      const expanded = trigger?.getAttribute('aria-expanded') === 'true';
      let alternate;
      try {
        trigger?.click();
        await new Promise(resolve => requestAnimationFrame(resolve));
        alternate = measure();
      } finally {
        trigger?.click();
      }
      return { ...initial, alternate, initiallyExpanded: expanded, statusHeight: status.getBoundingClientRect().height,
        statusEmpty: !status.textContent, hasProjects: Boolean(firstRow && trigger) };
    })()`, true);
    if (!projectSearchSpacing.hasProjects || !projectSearchSpacing.statusEmpty || projectSearchSpacing.statusHeight !== 0
        || [projectSearchSpacing, projectSearchSpacing.alternate].some((sample) => !sample
          || sample.padding <= 0 || sample.gap === null || sample.gap < 0 || sample.gap > 1 || Math.abs(sample.listInset) > 1)) {
      throw new Error('Project search spacing failed: ' + JSON.stringify(projectSearchSpacing));
    }
    result.projectSearchSpacing = projectSearchSpacing;
    const matchingProjectSearchSpacing = await mainWindow.webContents.executeJavaScript(`(async () => {
      const input = document.querySelector('#project-session-search');
      const list = document.querySelector('#project-list');
      const status = document.querySelector('#project-session-search-status');
      const name = list.querySelector(':scope > li:not([hidden])')?.dataset.projectName;
      const waitFor = async (predicate) => {
        const deadline = Date.now() + 5000;
        while (!predicate() && Date.now() < deadline) await new Promise(resolve => setTimeout(resolve, 20));
      };
      if (!name) return null;
      try {
        input.value = name;
        input.dispatchEvent(new Event('input', { bubbles: true }));
        await waitFor(() => status.textContent && status.textContent !== '検索中…'
          && list.getAttribute('aria-busy') === 'false');
        await new Promise(resolve => requestAnimationFrame(resolve));
        const row = list.querySelector(':scope > li:not([hidden]) > .project-row');
        const field = input.closest('.search-input').getBoundingClientRect();
        const toast = document.querySelector('#operation-toast-container');
        const padding = row ? parseFloat(getComputedStyle(row.parentElement).paddingBlockStart) : 0;
        return { gap: row ? row.getBoundingClientRect().top - padding - field.bottom : null,
          statusInToast: Boolean(status.hidden && !toast.hidden && toast.textContent.includes(status.textContent)) };
      } finally {
        input.value = '';
        input.dispatchEvent(new Event('input', { bubbles: true }));
        await waitFor(() => !status.textContent && list.getAttribute('aria-busy') === 'false');
      }
    })()`, true);
    if (!matchingProjectSearchSpacing || matchingProjectSearchSpacing.gap === null
        || matchingProjectSearchSpacing.gap < 0 || matchingProjectSearchSpacing.gap > 1
        || !matchingProjectSearchSpacing.statusInToast) {
      throw new Error('Matching project search spacing failed: ' + JSON.stringify(matchingProjectSearchSpacing));
    }
    result.matchingProjectSearchSpacing = matchingProjectSearchSpacing;
    const emptyProjectSearchSpacing = await mainWindow.webContents.executeJavaScript(`(async () => {
      const input = document.querySelector('#project-session-search');
      const list = document.querySelector('#project-list');
      const status = document.querySelector('#project-session-search-status');
      const region = input.closest('.project-search-results');
      const section = input.closest('section');
      const waitFor = async (predicate) => {
        const deadline = Date.now() + 5000;
        while (!predicate() && Date.now() < deadline) await new Promise(resolve => setTimeout(resolve, 20));
      };
      try {
        input.value = 'ataraxia-smoke-no-matching-project-7e0d6f';
        input.dispatchEvent(new Event('input', { bubbles: true }));
        await waitFor(() => status.textContent && list.getAttribute('aria-busy') === 'false' && getComputedStyle(list).display === 'none');
        const field = input.closest('.search-input').getBoundingClientRect();
        const toast = document.querySelector('#operation-toast-container');
        const message = toast.getBoundingClientRect();
        const recent = document.querySelector('#recent-sessions-details');
        const lastVisible = [...section.children].filter((element) => element.getBoundingClientRect().height > 0).at(-1) ?? region;
        return { listDisplay: getComputedStyle(list).display,
          statusVisible: Boolean(status.textContent && status.hidden && !toast.hidden && toast.textContent.includes(status.textContent)),
          toastInViewport: message.width > 0 && message.height > 0 && message.top >= 0 && message.right <= innerWidth,
          statusHeight: status.getBoundingClientRect().height,
          panelTrailingGap: section.getBoundingClientRect().bottom - lastVisible.getBoundingClientRect().bottom,
          trailingLimit: parseFloat(getComputedStyle(document.documentElement).fontSize) * 0.5 + 2,
          statusGap: region.getBoundingClientRect().bottom - field.bottom,
          trailingGap: region.getBoundingClientRect().bottom - field.bottom,
          recentHidden: getComputedStyle(recent).display === 'none',
          recentHasMatches: Boolean(recent.querySelector('#recent-session-list > li:not([hidden])')) };
      } finally {
        input.value = '';
        input.dispatchEvent(new Event('input', { bubbles: true }));
        await waitFor(() => getComputedStyle(list).display !== 'none' && !status.textContent);
      }
    })()`, true);
    if (emptyProjectSearchSpacing.listDisplay !== 'none' || !emptyProjectSearchSpacing.statusVisible
        || !emptyProjectSearchSpacing.toastInViewport || emptyProjectSearchSpacing.statusHeight !== 0
        || emptyProjectSearchSpacing.statusGap < 0 || emptyProjectSearchSpacing.statusGap > 4
        || emptyProjectSearchSpacing.panelTrailingGap > emptyProjectSearchSpacing.trailingLimit
        || emptyProjectSearchSpacing.recentHasMatches || !emptyProjectSearchSpacing.recentHidden) {
      throw new Error('Empty project search spacing failed: ' + JSON.stringify(emptyProjectSearchSpacing));
    }
    result.emptyProjectSearchSpacing = emptyProjectSearchSpacing;
  return result;
}
export function assessProjectLabelLayout(sample) {
  return ['labelContained', 'actionContained', 'textReadable', 'actionUnobstructed', 'restored']
    .every((key) => sample?.[key] === true);
}

// 長い名前の描画だけを一時変更し、保存データには触れない。
export function inspectProjectLabelLayout() {
  const row = document.querySelector('#project-list > li:not([hidden]) .project-row');
  const label = row?.querySelector('[data-project-label]');
  const action = row?.querySelector('[data-project-actions-trigger]');
  const button = row?.querySelector('[data-project-accordion]');
  if (!row || !label || !action || !button) throw new Error('Project layout controls missing.');
  const original = label.textContent;
  const parent = row.closest('#project-sidebar');
  const scrollTop = parent?.scrollTop;
  const contains = (outer, inner) => inner.width > 0 && inner.height > 0
    && inner.left >= outer.left - 1 && inner.right <= outer.right + 1
    && inner.top >= outer.top - 1 && inner.bottom <= outer.bottom + 1;
  let result;
  try {
    label.textContent = 'Project_' + 'W'.repeat(56);
    const bounds = row.getBoundingClientRect();
    const labelBounds = label.getBoundingClientRect();
    const actionBounds = action.getBoundingClientRect();
    const style = getComputedStyle(label);
    const fits = label.scrollWidth <= label.clientWidth + 1 && label.scrollHeight <= label.clientHeight + 1;
    const ellipsis = style.textOverflow === 'ellipsis' && ['hidden', 'clip'].includes(style.overflowX);
    const fullNameAvailable = button.textContent.includes(label.textContent);
    result = { labelContained: contains(bounds, labelBounds), actionContained: contains(bounds, actionBounds),
      textReadable: fullNameAvailable && (fits || ellipsis),
      actionUnobstructed: labelBounds.right <= actionBounds.left + 1 || labelBounds.bottom <= actionBounds.top
        || labelBounds.top >= actionBounds.bottom };
  } finally {
    label.textContent = original;
    if (parent && scrollTop !== undefined) parent.scrollTop = scrollTop;
  }
  return { ...result, restored: label.textContent === original };
}
