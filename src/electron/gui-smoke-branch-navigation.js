export async function inspectSessionBranchNavigation(projectName, currentId, parentId, waitForDom) {
      const waitFor = async (predicate, description, timeout = 8000) => {
        let result;
        const matched = await waitForDom(() => Boolean(result = predicate()),
          { timeoutMs: timeout, events: ['focusin', 'change', 'toggle'] });
        if (matched) return result;
        throw new Error('GUI smoke did not reach branch navigation state: ' + description);
      };
      const branchButton = await waitFor(() => [...document.querySelectorAll('#project-list [data-session-select]')]
        .find((button) => button.dataset.sessionId === currentId), 'branch Session rendered in project list');
      const parentListButton = [...document.querySelectorAll('#project-list [data-session-select]')]
        .find((button) => button.dataset.sessionId === parentId);
      const branchRow = branchButton.closest('li');
      const parentRow = parentListButton?.closest('li');
      const branchRowHierarchyVerified = Boolean(parentRow && branchRow.parentElement === parentRow.parentElement
        && (parentRow.compareDocumentPosition(branchRow) & Node.DOCUMENT_POSITION_FOLLOWING)
        && Number(branchRow.dataset.sessionBranchDepth) === Number(parentRow.dataset.sessionBranchDepth) + 1
        && getComputedStyle(branchButton, '::before').borderInlineStartWidth === '0px'
        && ['none', 'normal'].includes(getComputedStyle(branchButton, '::before').content)
        && Math.abs(branchButton.querySelector('[data-session-label]').getBoundingClientRect().left
          - parentListButton.querySelector('[data-session-label]').getBoundingClientRect().left) <= 1);
      branchButton.click();
      await waitFor(() => [...document.querySelectorAll('#project-list [data-session-select]')]
        .some((button) => button.dataset.sessionId === currentId && button.getAttribute('aria-pressed') === 'true'),
      'branch Session selected');
      const branch = await window.ataraxia.sessions.getBranchNavigation(projectName, currentId);
      if (!branch.can_navigate || !branch.sessions.some((session) => session.id === parentId)) {
        throw new Error('Synthetic branch family was not returned for the selected Session.');
      }
      const open = document.querySelector('#session-branch-map-open');
      const dialog = document.querySelector('#session-branch-map-dialog');
      const select = document.querySelector('#session-branch-map-select');
      if (!open || !dialog || !select) throw new Error('Conversation map controls are missing.');
      await waitFor(() => !open.hidden && !open.disabled, 'conversation map control became available');
      open.click();
      await waitFor(() => dialog.open, 'conversation map opened');
      const currentChoice = dialog.querySelector('[aria-current="true"]');
      const currentBranchShown = currentChoice?.dataset.sessionBranchChoice === currentId && select.disabled;
      const parentMapChoice = [...dialog.querySelectorAll('[data-session-branch-choice]')]
        .find((choice) => choice.dataset.sessionBranchChoice === parentId);
      const parentMapItem = parentMapChoice?.closest('li');
      const disclosure = parentMapItem?.querySelector(':scope > .session-branch-map-row > .session-branch-map-toggle');
      const descendants = parentMapItem?.querySelector(':scope > ul');
      if (!disclosure || !descendants?.contains(currentChoice)) throw new Error('Branch disclosure is missing.');
      const branchStylesVerified = getComputedStyle(dialog.querySelector('#session-branch-map-list')).display === 'grid'
        && getComputedStyle(currentChoice).fontWeight === '700'
        && getComputedStyle(disclosure, '::before').maskImage.includes('chevron-down.svg');
      disclosure.click();
      await waitFor(() => disclosure.getAttribute('aria-expanded') === 'false' && descendants.hidden
        && getComputedStyle(descendants).display === 'none', 'branch collapsed');
      const collapsed = disclosure.getAttribute('aria-expanded') === 'false' && descendants.hidden
        && getComputedStyle(descendants).display === 'none' && select.disabled;
      disclosure.click();
      await waitFor(() => disclosure.getAttribute('aria-expanded') === 'true' && !descendants.hidden
        && getComputedStyle(descendants).display !== 'none', 'branch expanded');
      const branchDisclosureVerified = collapsed && disclosure.getAttribute('aria-expanded') === 'true'
        && !descendants.hidden && getComputedStyle(descendants).display !== 'none' && select.disabled && branchStylesVerified;
      dialog.querySelector('#session-branch-map-cancel').click();
      await waitFor(() => !dialog.open, 'cancel closed the map');
      try { await waitFor(() => document.activeElement === open, 'cancel focus returned'); }
      catch (error) {
        const active = document.activeElement;
        throw new Error(error.message + '; active=' + (active?.id ?? active?.tagName ?? 'none')
          + '; openDisabled=' + open.disabled + '; openHidden=' + open.hidden + '; dialogOpen=' + dialog.open
          + '; activeText=' + (active?.textContent ?? '').trim().slice(0, 80));
      }
      const cancelPreservedSelection = [...document.querySelectorAll('#project-list [data-session-select]')]
        .some((button) => button.dataset.sessionId === currentId && button.getAttribute('aria-pressed') === 'true');
      open.click();
      await waitFor(() => dialog.open, 'map reopened');
      const parentChoice = [...dialog.querySelectorAll('[data-session-branch-choice]')]
        .find((choice) => choice.dataset.sessionBranchChoice === parentId);
      if (!parentChoice) throw new Error('Parent Session is missing from the branch map.');
      parentChoice.click();
      await waitFor(() => !select.disabled && parentChoice.getAttribute('aria-pressed') === 'true', 'parent chosen');
      const explicitSelectionEnabled = !select.disabled && parentChoice.getAttribute('aria-pressed') === 'true';
      select.click();
      await waitFor(() => !dialog.open, 'selected parent closed the map');
      const parentButton = await waitFor(() => {
        const button = [...document.querySelectorAll('#project-list [data-session-select]')]
          .find((item) => item.dataset.sessionId === parentId);
        return button?.getAttribute('aria-pressed') === 'true' ? button : null;
      }, 'parent Session selected');
      const switchedToParent = parentButton.querySelector('[data-session-label]')?.textContent === branch.sessions.find((item) => item.id === parentId)?.title;
  return { passed: Boolean(branch.sessions.length > 1 && branchRowHierarchyVerified && branchDisclosureVerified
    && currentBranchShown && cancelPreservedSelection && explicitSelectionEnabled && switchedToParent),
    familySize: branch.sessions.length, branchRowHierarchyVerified, branchDisclosureVerified, currentBranchShown,
    cancelPreservedSelection, explicitSelectionEnabled, switchedToParent };
}
