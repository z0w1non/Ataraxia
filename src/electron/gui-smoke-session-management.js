export function assessLongSessionLabel(evidence) {
  return ['saved', 'fullName', 'accessible', 'contentFits', 'actionSeparated', 'fullTextAvailable'].every((key) => evidence?.[key] === true);
}

// 選択したSession行のメニューだけを開き、指定操作を返す。
export function openGuiSmokeSessionAction(sessionButton, selector) {
  const row = sessionButton?.closest('li');
  const menu = row?.querySelector('[data-session-actions]');
  const trigger = row?.querySelector('[data-session-actions-trigger]');
  if (!menu || !trigger) throw new Error('Synthetic Session actions disclosure is missing.');
  if (!menu.matches(':popover-open')) trigger.click();
  if (!menu.matches(':popover-open')) throw new Error('Synthetic Session actions did not open.');
  const action = menu.querySelector(selector);
  if (!action || action.disabled) throw new Error('Synthetic Session action is unavailable: ' + selector);
  const parents = [];
  for (let parent = action.closest('[data-session-submenu]'); parent;
    parent = parent.parentElement.closest('[data-session-submenu]')) parents.unshift(parent);
  for (const parent of parents) if (!parent.matches(':popover-open')) parent.previousElementSibling.click();
  return action;
}

export async function inspectSessionManagement(projectName, waitForState, openSessionAction, messages) {
  const waitFor = async (predicate, description = 'session management') => {
    const result = await waitForState(predicate, Boolean, {
      timeoutMs: 8000, intervalMs: 250,
      subscribe(notify) {
        const observer = new MutationObserver(notify);
        observer.observe(document.body, { childList: true, subtree: true, attributes: true, characterData: true });
        return () => observer.disconnect();
      },
    });
    if (result.matched) return result.state;
    throw new Error('Synthetic session management did not reach the expected state: ' + description);
  };
  const currentProjectRow = () => [...document.querySelectorAll('#project-list > li[data-project-name]')]
    .find((item) => item.dataset.projectName === projectName);
  const row = currentProjectRow();
  if (!row) throw new Error('Synthetic project is missing.');
  const previousId = row.querySelector('[data-session-select][aria-pressed="true"]')?.dataset.sessionId;
  const existing = new Set((await window.ataraxia.sessions.list(projectName)).map((session) => session.id));
  row.querySelector('[data-create-session]').click();
  const created = await waitFor(async () => (await window.ataraxia.sessions.list(projectName))
    .find((session) => !existing.has(session.id)));
  const sessionId = created.id;
  const sessionButton = () => [...(currentProjectRow()?.querySelectorAll('[data-session-select]') ?? [])]
    .find((button) => button.dataset.sessionId === sessionId);
  await waitFor(sessionButton);
  const recentButton = document.querySelector('[data-recent-session-select]');
  if (recentButton) {
  const recentRow = recentButton.closest('li');
  const recentTrigger = recentRow.querySelector('[data-session-actions-trigger]');
  recentButton.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 20, clientY: 20 }));
  const recentMenu = recentRow.querySelector('[data-session-actions]');
  const recentMenuVerified = recentMenu?.matches(':popover-open') && Boolean(recentMenu.querySelector('[data-rename-session]'))
    && Boolean(recentMenu.querySelector('[data-session-side-chat]')) && Boolean(recentTrigger)
    && !recentRow.querySelector('.session-quick-create');
  if (recentMenu?.matches(':popover-open')) recentMenu.hidePopover();
  if (!recentMenuVerified) throw new Error('Recent session actions do not match project session actions.');
  }
  const openAction = async (selector) => {
    openSessionAction(await waitFor(sessionButton), selector).click();
  };
  const stored = async () => (await window.ataraxia.sessions.list(projectName)).find((session) => session.id === sessionId);
  await openAction('[data-rename-session]');
  const renameDialog = document.querySelector('#session-rename-dialog');
  const renameInput = document.querySelector('#session-rename-input');
  const renameOpened = renameDialog.open && renameInput.value === created.title;
  renameInput.value = '   ';
  renameInput.dispatchEvent(new Event('input', { bubbles: true }));
  document.querySelector('#session-rename-save').click();
  await waitFor(() => document.querySelector('#session-rename-error')?.textContent
    && !document.querySelector('#session-rename-save').disabled);
  const renameInvalidRejected = renameDialog.open && (await stored())?.title === created.title
    && document.querySelector('#session-rename-error').textContent === messages['セッション名は1～64文字で入力してください。'];
  renameInput.value = 'Synthetic cancelled rename';
  renameInput.dispatchEvent(new Event('input', { bubbles: true }));
  document.querySelector('#session-rename-cancel').click();
  await waitFor(() => !renameDialog.open);
  const renameCancelled = (await stored())?.title === created.title;
  await openAction('[data-rename-session]');
  const longTitle = 'Synthetic-'.padEnd(64, 'W');
  renameInput.value = longTitle;
  renameInput.dispatchEvent(new Event('input', { bubbles: true }));
  document.querySelector('#session-rename-save').click();
  await waitFor(async () => !renameDialog.open && (await stored())?.title === longTitle);
  await waitFor(() => sessionButton()?.textContent.includes(longTitle));
  const button = sessionButton();
  const title = button.querySelector('span');
  const buttonRect = button.getBoundingClientRect();
  const titleRect = title.getBoundingClientRect();
  const action = [...row.querySelectorAll('[data-session-actions-trigger]')]
    .find((item) => item.dataset.sessionActionsTrigger === sessionId);
  const actionRect = action.getBoundingClientRect();
  button.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
  const preview = document.querySelector('#session-hover-preview');
  const fullTextAvailable = preview?.hidden === false && preview.textContent.includes(longTitle);
  button.dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: null }));
  const longLabel = { saved: (await stored())?.title === longTitle, fullName: title.textContent === longTitle,
    accessible: button.getAttribute('aria-label')?.includes(longTitle) === true, fullTextAvailable,
    contentFits: button.scrollWidth <= button.clientWidth + 1
      && (title.scrollWidth <= title.clientWidth + 1 || (getComputedStyle(title).textOverflow === 'ellipsis'
        && getComputedStyle(title).overflowX === 'hidden'))
      && titleRect.left >= buttonRect.left - 1 && titleRect.right <= buttonRect.right + 1,
    actionSeparated: titleRect.right <= actionRect.left + 1 };
  const renameSaved = true;
  const originalClassification = await stored();
  const getMenu = async () => {
    await waitFor(sessionButton, 'classification session row');
    const trigger = [...(currentProjectRow()?.querySelectorAll('[data-session-actions-trigger]') ?? [])]
      .find((item) => item.dataset.sessionActionsTrigger === sessionId);
    const menu = [...(currentProjectRow()?.querySelectorAll('[data-session-actions]') ?? [])]
      .find((item) => item.dataset.sessionActions === sessionId);
    if (!menu?.matches(':popover-open')) trigger?.click();
    if (!menu?.matches(':popover-open')) throw new Error('Synthetic session menu did not open.');
    return menu;
  };
  const setClassification = async (selector, field, value) => {
    const select = (await getMenu()).querySelector(selector);
    select.value = value;
    select.dispatchEvent(new Event('change', { bubbles: true }));
    await waitFor(async () => !select.disabled && ((await stored())?.[field] ?? '') === value, field + ' save');
  };
  const currentFlagButton = (flag) => [...(currentProjectRow()?.querySelectorAll('[data-session-flag]') ?? [])]
    .find((button) => button.dataset.sessionFlag === flag && button.dataset.sessionId === sessionId);
  const selectOtherSessionBeforeUnread = async () => {
    const selected = () => currentProjectRow()?.querySelector('[data-session-select][aria-pressed="true"]');
    if (selected()?.dataset.sessionId !== sessionId) return;
    let otherId = previousId && previousId !== sessionId ? previousId
      : (await window.ataraxia.sessions.list(projectName)).find((entry) => entry.id !== sessionId && !entry.archived)?.id;
    if (!otherId) {
      const known = new Set((await window.ataraxia.sessions.list(projectName)).map((entry) => entry.id));
      currentProjectRow().querySelector('[data-create-session]').click();
      otherId = (await waitFor(async () => (await window.ataraxia.sessions.list(projectName))
        .find((entry) => !known.has(entry.id)), 'create alternate session')).id;
    }
    const other = await waitFor(() => [...(currentProjectRow()?.querySelectorAll('[data-session-select]') ?? [])]
      .find((entry) => entry.dataset.sessionId === otherId), 'alternate session row');
    other.click();
    await waitFor(() => selected()?.dataset.sessionId === otherId, 'select alternate session');
  };
  const setFlag = async (flag, value) => {
    const current = Boolean((await stored())?.[flag]);
    if (current !== value) {
      await getMenu();
      const button = await waitFor(() => {
        const current = currentFlagButton(flag);
        return current?.isConnected && !current.disabled && current.closest('[data-session-actions]')?.matches(':popover-open') ? current : null;
      }, flag + ' action ready');
      const previousLabel = button.textContent;
      if (flag === 'pinned') {
        const icon = value ? 'pin' : 'unpin';
        const mask = getComputedStyle(button, '::before').maskImage;
        if (button.dataset.icon !== icon || !mask.includes('/' + icon + '.svg')) {
          throw new Error('Synthetic session pin icon is missing: ' + icon);
        }
      }
      if (flag === 'pinned') {
        const saved = waitForState(async () => Boolean((await stored())?.[flag]) === value
          && button.dataset.icon === (value ? 'unpin' : 'pin'), Boolean, {
          intervalMs: 250, timeoutMs: 8000,
          subscribe(notify) {
            const observer = new MutationObserver(notify);
            observer.observe(document.body, { childList: true, subtree: true, attributes: true });
            return () => observer.disconnect();
          },
        });
        button.click();
        if (!(await saved).matched) throw new Error('Synthetic session pin did not reach the saved state.');
        await waitFor(() => {
          const rows = [...document.querySelectorAll('[data-session-select], [data-recent-session-select]')]
            .filter(row => row.dataset.sessionId === sessionId);
          return rows.length > 0 && rows.every(row => {
            const indicator = row.querySelector('.session-pin-indicator');
            if (!value) return !indicator;
            if (!indicator) return false;
            if (!row.checkVisibility()) return true;
            const style = getComputedStyle(indicator), rect = indicator.getBoundingClientRect();
            return indicator.checkVisibility() && rect.width > 0 && rect.height > 0
              && style.maskImage.includes('/pin.svg') && !['transparent', 'rgba(0, 0, 0, 0)'].includes(style.backgroundColor);
          });
        }, 'session pin indicator');
      } else {
        button.click();
        try {
          await waitFor(async () => Boolean((await stored())?.[flag]) === value
            && Boolean(currentFlagButton(flag)) && !currentFlagButton(flag).disabled
            && currentFlagButton(flag)?.textContent !== previousLabel, flag + ' save');
        } catch (error) {
          const flagSaveDiagnostics = { flag, expected: value, persisted: Boolean((await stored())?.[flag]),
            actionPresent: Boolean(currentFlagButton(flag)), labelChanged: currentFlagButton(flag)?.textContent !== previousLabel,
            targetSelected: currentProjectRow()?.querySelector('[data-session-select][aria-pressed="true"]')?.dataset.sessionId === sessionId };
          throw new Error(error.message + ': ' + JSON.stringify(flagSaveDiagnostics), { cause: error });
        }
      }
    }
  };
  await setClassification('[data-session-status]', 'status', originalClassification.status === 'in_progress' ? 'todo' : 'in_progress');
  const statusSaved = true;
  await setClassification('[data-session-priority]', 'priority', originalClassification.priority === 'high' ? 'low' : 'high');
  const prioritySaved = true;
  await setFlag('pinned', !Boolean(originalClassification.pinned));
  const pinnedSaved = true;
  await selectOtherSessionBeforeUnread();
  await setFlag('unread', !Boolean(originalClassification.unread));
  const unreadSaved = true;
  await setFlag('unread', Boolean(originalClassification.unread));
  await setFlag('pinned', Boolean(originalClassification.pinned));
  await setClassification('[data-session-priority]', 'priority', originalClassification.priority ?? '');
  await setClassification('[data-session-status]', 'status', originalClassification.status ?? '');
  const restoredClassification = await stored();
  const classificationRestored = (restoredClassification.status ?? '') === (originalClassification.status ?? '')
    && (restoredClassification.priority ?? '') === (originalClassification.priority ?? '')
    && Boolean(restoredClassification.pinned) === Boolean(originalClassification.pinned)
    && Boolean(restoredClassification.unread) === Boolean(originalClassification.unread);
  await openAction('[data-edit-session-tags]');
  const tagsDialog = document.querySelector('#session-tags-dialog');
  const tagsInput = document.querySelector('#session-tags-input');
  const tagsSave = document.querySelector('#session-tags-save');
  const tagsCancel = document.querySelector('#session-tags-cancel');
  const writeTags = (value) => {
    tagsInput.value = value;
    tagsInput.dispatchEvent(new Event('input', { bubbles: true }));
  };
  await waitFor(() => tagsDialog.open, 'open tags');
  const originalTags = (await stored())?.tags ?? [];
  writeTags('cancelled-tag');
  const tagsClosed = new Promise((resolve) => tagsDialog.addEventListener('close', resolve, { once: true }));
  tagsCancel.click();
  await tagsClosed;
  const tagsCancelled = JSON.stringify((await stored())?.tags ?? []) === JSON.stringify(originalTags);
  await openAction('[data-edit-session-tags]');
  await waitFor(() => tagsDialog.open, 'reopen tags');
  writeTags(Array.from({ length: 17 }, (_, index) => 'tag-' + index).join(', '));
  tagsSave.click();
  await waitFor(() => !tagsSave.disabled && document.querySelector('#session-tags-status').textContent.trim(), 'reject tags');
  const tagsInvalidRejected = tagsDialog.open && JSON.stringify((await stored())?.tags ?? []) === JSON.stringify(originalTags);
  writeTags('smoke, Review\nSMOKE');
  tagsSave.click();
  await waitFor(async () => !tagsDialog.open && JSON.stringify((await stored())?.tags) === JSON.stringify(['smoke', 'Review'])
    && row.textContent.includes('smoke') && row.textContent.includes('Review'), 'save tags');
  const tagsSaved = row.textContent.includes('smoke') && row.textContent.includes('Review');
  const undo = document.querySelector('#operation-toast-undo');
  await waitFor(() => undo && !undo.hidden && !undo.disabled, 'session tags undo available');
  undo.click();
  await waitFor(async () => JSON.stringify((await stored())?.tags ?? []) === JSON.stringify(originalTags), 'undo session tags');
  const tagsUndone = JSON.stringify((await stored())?.tags ?? []) === JSON.stringify(originalTags);
  const layoutMenu = await getMenu();
  const deleteControl = layoutMenu.querySelector('[data-delete-session]');
  const referenceControl = layoutMenu.querySelector('[data-rename-session]');
  const rowLayout = (element) => {
    if (!element) return null;
    const style = getComputedStyle(element);
    const icon = getComputedStyle(element, '::before');
    return [style.display, style.alignItems, style.justifyContent, style.paddingInlineStart, style.paddingInlineEnd,
      style.minHeight, style.borderTopWidth, style.columnGap, icon.width, icon.height, icon.marginInlineEnd].join('|');
  };
  const deleteLayoutAligned = Boolean(deleteControl && referenceControl && rowLayout(deleteControl) === rowLayout(referenceControl));
  if (!deleteLayoutAligned) throw new Error('Session delete menu layout differs from the shared menu row: '
    + JSON.stringify([rowLayout(deleteControl), rowLayout(referenceControl)]));
  await openAction('[data-delete-session]');
  const deleteDialog = document.querySelector('#session-delete-dialog');
  const deleteCancelFocused = deleteDialog.open && document.activeElement === document.querySelector('#session-delete-cancel');
  document.querySelector('#session-delete-cancel').click();
  await waitFor(() => !deleteDialog.open);
  const deleteCancelled = Boolean(await stored());
  await openAction('[data-delete-session]');
  document.querySelector('#session-delete-confirm').click();
  await waitFor(async () => !deleteDialog.open && !(await stored()));
  await waitFor(() => !sessionButton());
  const deleted = !sessionButton();
  if (previousId) {
    const previous = [...row.querySelectorAll('[data-session-select]')]
      .find((button) => button.dataset.sessionId === previousId);
    if (!previous) throw new Error('Original synthetic session is missing.');
    previous.click();
    await waitFor(() => [...row.querySelectorAll('[data-session-select][aria-pressed="true"]')]
      .some((button) => button.dataset.sessionId === previousId));
  }
  return { renameOpened, renameInvalidRejected, renameCancelled, renameSaved, longLabel, statusSaved, prioritySaved, pinnedSaved, unreadSaved,
    classificationRestored, tagsCancelled, tagsInvalidRejected, tagsSaved, tagsUndone,
    deleteLayoutAligned, deleteCancelFocused, deleteCancelled, deleted };
}

export async function inspectSessionSummaryRoundTrip(projectName, sessionId) {
  const waitFor = async (predicate, description) => {
    const deadline = Date.now() + 8000;
    while (Date.now() < deadline) {
      const result = await predicate();
      if (result) return result;
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
    throw new Error('Synthetic session summary did not reach the expected state: ' + description);
  };
  const dialog = document.querySelector('#session-summary-dialog');
  const editor = document.querySelector('#session-summary-editor');
  const sidebar = document.querySelector('#secondary-view');
  const openedSidebar = sidebar?.dataset.sidebarOpen === 'false';
  if (openedSidebar) document.querySelector('#workspace-project-toggle')?.click();
  try {
  const summary = () => window.ataraxia.sessions.getSummary(projectName, sessionId);
  const action = async (selector) => {
    const row = await waitFor(() => [...document.querySelectorAll('#project-list [data-session-select]')]
      .find((button) => button.dataset.sessionId === sessionId)?.closest('li'), 'session row');
    const menu = row.querySelector('[data-session-actions]');
    const trigger = row.querySelector('[data-session-actions-trigger]');
    if (!trigger) throw new Error('Synthetic session action trigger is missing.');
    if (!menu?.matches(':popover-open')) trigger.click();
    const button = row.querySelector(selector);
    if (!button) throw new Error('Synthetic summary action is missing.');
    const parents = [];
    for (let parent = button.parentElement?.closest('[data-session-submenu]'); parent;
      parent = parent.parentElement?.closest('[data-session-submenu]')) parents.unshift(parent);
    for (const parent of parents) if (!parent.matches(':popover-open')) parent.previousElementSibling.click();
    button.click();
    return trigger;
  };
  const closeWith = async (selector) => {
    const closed = new Promise((resolve, reject) => {
      const onClose = () => { clearTimeout(timer); resolve(); };
      const timer = setTimeout(() => {
        dialog.removeEventListener('close', onClose);
        reject(new Error('Synthetic summary dialog did not close.'));
      }, 8000);
      dialog.addEventListener('close', onClose, { once: true });
    });
    document.querySelector(selector).click();
    await closed;
  };
  const open = async () => {
    const trigger = await action('[data-edit-session-summary]');
    await waitFor(() => dialog.open && document.activeElement === editor, 'open');
    return trigger;
  };
  const write = (value) => {
    editor.value = value;
    editor.dispatchEvent(new Event('input', { bubbles: true }));
  };
  const original = await summary();
  const summaryTrigger = await open();
  const summaryEditOpened = dialog.open && document.activeElement === editor;
  write('Synthetic cancelled summary');
  await closeWith('#session-summary-close');
  await waitFor(() => document.activeElement === summaryTrigger, 'focus returned to session action trigger');
  const focusReturned = true;
  const cancelPreserved = JSON.stringify(await summary()) === JSON.stringify(original);
  await open();
  document.querySelector('#session-summary-generate').click();
  await waitFor(() => editor.value === 'Synthetic generated handover'
    && !document.querySelector('#session-summary-save').disabled, 'generate');
  const generatedSummaryCandidate = editor.value;
  const summaryGenerationStatus = document.querySelector('#session-summary-status').textContent;
  const generatedUnsaved = JSON.stringify(await summary()) === JSON.stringify(original);
  await closeWith('#session-summary-save');
  const saved = await waitFor(async () => (await summary()).summary === 'Synthetic generated handover', 'save generated');
  await open();
  write('Synthetic manual replacement');
  await closeWith('#session-summary-save');
  await waitFor(async () => (await summary()).summary === 'Synthetic manual replacement', 'save replacement');
  await action('[data-restore-session-summary]');
  const restored = await waitFor(async () => {
    const state = await summary();
    return state.summary === 'Synthetic generated handover' && !state.history.some((entry) => entry.summary === 'Synthetic manual replacement');
  }, 'restore previous');
  const finalState = await summary();
  return { cancelPreserved, generatedUnsaved, saved, restored, focusReturned,
    details: { summaryEditOpened, focusReturned, cancelSummaryUnchanged: cancelPreserved, generatedSummaryCandidate,
      summaryGenerationStatus, generatedSummaryWasNotSaved: generatedUnsaved, generatedSummarySaved: saved,
      restoredSummary: finalState.summary, restoredHistoryCount: finalState.history.length } };
  } finally {
    if (openedSidebar) document.querySelector('#workspace-project-close')?.click();
  }
}
