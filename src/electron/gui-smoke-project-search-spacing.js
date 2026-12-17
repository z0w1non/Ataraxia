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
        return { gap: rows ? rows.top - search.bottom : null,
          listInset: rows ? rows.top - list.getBoundingClientRect().top : null };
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
          || sample.gap === null || sample.gap < 0 || sample.gap > 1 || Math.abs(sample.listInset) > 1)) {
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
        return { gap: row ? row.getBoundingClientRect().top - field.bottom : null,
          statusAfterRow: Boolean(row && status.getBoundingClientRect().top >= row.getBoundingClientRect().bottom) };
      } finally {
        input.value = '';
        input.dispatchEvent(new Event('input', { bubbles: true }));
        await waitFor(() => !status.textContent && list.getAttribute('aria-busy') === 'false');
      }
    })()`, true);
    if (!matchingProjectSearchSpacing || matchingProjectSearchSpacing.gap === null
        || matchingProjectSearchSpacing.gap < 0 || matchingProjectSearchSpacing.gap > 1
        || !matchingProjectSearchSpacing.statusAfterRow) {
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
        const message = status.getBoundingClientRect();
        const recent = document.querySelector('#recent-sessions-details');
        return { listDisplay: getComputedStyle(list).display, statusVisible: Boolean(status.textContent),
          panelTrailingGap: section.getBoundingClientRect().bottom - message.bottom,
          trailingLimit: parseFloat(getComputedStyle(document.documentElement).fontSize) * 0.5 + 2,
          statusGap: message.top - field.bottom, trailingGap: region.getBoundingClientRect().bottom - message.bottom,
          recentHidden: getComputedStyle(recent).display === 'none',
          recentHasMatches: Boolean(recent.querySelector('#recent-session-list > li:not([hidden])')) };
      } finally {
        input.value = '';
        input.dispatchEvent(new Event('input', { bubbles: true }));
        await waitFor(() => getComputedStyle(list).display !== 'none' && !status.textContent);
      }
    })()`, true);
    if (emptyProjectSearchSpacing.listDisplay !== 'none' || !emptyProjectSearchSpacing.statusVisible
        || emptyProjectSearchSpacing.statusGap < 0 || emptyProjectSearchSpacing.statusGap > 4
        || Math.abs(emptyProjectSearchSpacing.trailingGap) > 1
        || emptyProjectSearchSpacing.panelTrailingGap > emptyProjectSearchSpacing.trailingLimit
        || emptyProjectSearchSpacing.recentHasMatches || !emptyProjectSearchSpacing.recentHidden) {
      throw new Error('Empty project search spacing failed: ' + JSON.stringify(emptyProjectSearchSpacing));
    }
    result.emptyProjectSearchSpacing = emptyProjectSearchSpacing;
  return result;
}
