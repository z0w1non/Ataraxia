export async function inspectSessionSearchSyntax(projectName, sessionId, waitForDom) {
  const search = document.querySelector('#project-session-search');
  const original = (await window.ataraxia.sessions.list(projectName)).find((session) => session.id === sessionId);
  if (!search || !original) throw new Error('Session search fixture is missing.');
  const previousQuery = search.value;
  const waitFor = (predicate) => waitForDom(predicate, { timeoutMs: 3000, events: ['input', 'change'] });
  try {
    await window.ataraxia.sessions.setTags(projectName, sessionId, ['SMOKE']);
    await window.ataraxia.sessions.setPinned(projectName, sessionId, true);
    await window.ataraxia.sessions.setStatus(projectName, sessionId, 'in_progress');
    await window.ataraxia.sessions.setUnread(projectName, sessionId, true);
    const sessionSearchTestCases = [
      ['phrase', '"Synthetic GUI conversation request"', true],
      ['or', '"Synthetic GUI conversation request" OR missing', true],
      ['wildcard', 'Synthetic*', true],
      ['case-prefix', 'case:Synthetic', true],
      ['case-mismatch', 'case:synthetic', false],
      ['project-filter', 'project:' + projectName.replaceAll(' ', '_'), true],
      ['tag-filter', 'tag:SMOKE', true],
      ['combined-filters', 'tag:smoke project:' + projectName.replaceAll(' ', '_') + ' pinned:true archived:false', true],
      ['pinned-filter', 'pinned:true', true],
      ['archived-filter', 'archived:false', true],
      ['tag-none', 'tag:none', false],
      ['invalid-filter', 'pinned:maybe', false],
      ['status-unread-date', 'status:in_progress unread:true updated_after:2000-01-01 updated_before:9999-12-31', true],
      ['unread-mismatch', 'status:in_progress unread:false', false],
    ];
    const sessionSearchSyntaxResults = [];
    for (const [name, query, expected] of sessionSearchTestCases) {
      search.value = query;
      search.dispatchEvent(new Event('input', { bubbles: true }));
      const searchLists = [document.querySelector('#project-list'), document.querySelector('#recent-session-list')];
      const busyWhilePending = await waitFor(() => searchLists.length === 2
        && searchLists.every((list) => list?.getAttribute('aria-busy') === 'true'));
      await waitForDom(() => searchLists.every((list) => list?.getAttribute('aria-busy') === 'false'), {
        timeoutMs: 5000, events: ['input', 'change'], attributeFilter: ['aria-busy'] });
      const notBusyAfterCompletion = searchLists.length === 2
        && searchLists.every((list) => list?.getAttribute('aria-busy') === 'false');
      const currentSearchTarget = [...document.querySelectorAll('#project-list [data-session-select]')]
        .find((button) => button.dataset.sessionId === sessionId);
      const currentSessionItem = currentSearchTarget?.closest('li');
      const currentProjectRow = currentSearchTarget?.closest('#project-list > li');
      const targetVisible = Boolean(currentSearchTarget && currentSessionItem && !currentSessionItem.hidden
        && currentProjectRow && !currentProjectRow.hidden);
      sessionSearchSyntaxResults.push({ name, expected, matched: targetVisible, busyWhilePending,
        notBusyAfterCompletion,
        status: document.querySelector('#project-session-search-status').textContent });
    }
    const sessionSearchSyntaxPassed = sessionSearchSyntaxResults.every((item) =>
      item.expected === item.matched && item.busyWhilePending && item.notBusyAfterCompletion);
    return { sessionSearchSyntaxResults, sessionSearchSyntaxPassed };
  } finally {
    search.value = previousQuery;
    search.dispatchEvent(new Event('input', { bubbles: true }));
    await waitFor(() => ['#project-list', '#recent-session-list'].every((selector) =>
      document.querySelector(selector)?.getAttribute('aria-busy') === 'false'));
    await window.ataraxia.sessions.setTags(projectName, sessionId, original.tags ?? []);
    await window.ataraxia.sessions.setPinned(projectName, sessionId, Boolean(original.pinned));
    await window.ataraxia.sessions.setStatus(projectName, sessionId, original.status ?? '');
    await window.ataraxia.sessions.setUnread(projectName, sessionId, Boolean(original.unread));
  }
}
