export function inspectProjectAccordion() {
  const accordion = [...document.querySelectorAll('#project-list [data-project-accordion]')]
    .find((button) => !button.disabled && button.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }));
  if (!accordion) throw new Error('No visible Project accordion is available for the operation check.');
  const original = accordion.getAttribute('aria-expanded');
  const group = accordion.closest('.session-group-spacing');
  const menu = group?.querySelector('.project-context-menu');
  if (!group || getComputedStyle(group).backgroundColor !== 'rgba(0, 0, 0, 0)'
      || parseFloat(getComputedStyle(group).paddingBlockStart) <= 0
      || !menu?.lastElementChild?.lastElementChild?.matches('[data-delete-project]')) {
    throw new Error('Project group spacing or delete menu position is invalid: '
      + JSON.stringify({ found: Boolean(group), background: group && getComputedStyle(group).backgroundColor,
        padding: group && getComputedStyle(group).paddingBlockStart,
        deleteLast: Boolean(menu?.lastElementChild?.lastElementChild?.matches('[data-delete-project]')) }));
  }
  accordion.click();
  if (accordion.getAttribute('aria-expanded') === original) throw new Error('Project accordion did not toggle.');
  accordion.click();
  if (accordion.getAttribute('aria-expanded') !== original) throw new Error('Project accordion did not restore its original state.');
  return true;
}

export async function inspectProjectDuplicateRejection(projectName, waitForState) {
  const before = await window.ataraxia.projects.list();
  if (!before.includes(projectName)) throw new Error('Synthetic project is missing.');
  const dialog = document.querySelector('#project-create-dialog');
  const input = document.querySelector('#project-name');
  const submit = document.querySelector('#project-create-button');
  document.querySelector('#project-create-open').click();
  input.value = projectName;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  submit.click();
  const status = document.querySelector('#project-create-status');
  const result = await waitForState(() => dialog.open && !input.disabled && !submit.disabled
    && Boolean(status.textContent.trim()), Boolean, {
    timeoutMs: 8000, intervalMs: null,
    subscribe(notify) {
      const observer = new MutationObserver(notify);
      observer.observe(dialog, { attributes: true, childList: true, subtree: true, characterData: true });
      return () => observer.disconnect();
    },
  });
  const rejected = result.matched;
  const inputRetained = input.value === projectName;
  const after = await window.ataraxia.projects.list();
  const projectsUnchanged = JSON.stringify([...before].sort()) === JSON.stringify([...after].sort());
  document.querySelector('#project-create-cancel').click();
  return { rejected, inputRetained, projectsUnchanged, cancelled: !dialog.open };
}

export function assessProjectDuplicateRejection(result) {
  return ['rejected', 'inputRetained', 'projectsUnchanged', 'cancelled']
    .every((key) => result?.[key] === true);
}

export function createGuiSmokeProjectName(id, renamed = false) {
  const name = `Smoke-${id.slice(0, 8)}`;
  return renamed ? `${name}-Renamed`.padEnd(64, 'W') : name;
}

export function assessLongProjectLabel(evidence) {
  return ['fullName', 'truncated', 'tooltipMatches', 'labelSeparated'].every((key) => evidence?.[key] === true);
}

export async function inspectLongProjectLabel(name) {
  const row = [...document.querySelectorAll('#project-list > li[data-project-name]')]
    .find((item) => item.dataset.projectName === name);
  const button = row?.querySelector('[data-project-accordion]');
  const label = button?.querySelector('[data-project-label]');
  const action = row?.querySelector('[data-project-actions-trigger]');
  if (!button || !label || !action) throw new Error('Synthetic project label is unavailable.');
  const labelRect = label.getBoundingClientRect();
  const actionRect = action.getBoundingClientRect();
  button.dispatchEvent(new PointerEvent('pointerover', { bubbles: true, clientX: labelRect.left, clientY: labelRect.top }));
  try {
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const tooltip = document.querySelector('#shared-tooltip');
    return { fullName: label.textContent === name, truncated: label.scrollWidth > label.clientWidth,
      tooltipMatches: tooltip?.matches(':popover-open') === true && tooltip.textContent === name,
      labelSeparated: labelRect.width > 0 && labelRect.right <= actionRect.left + 1 };
  } finally {
    button.dispatchEvent(new PointerEvent('pointerout', { bubbles: true, relatedTarget: document.body }));
  }
}

export async function inspectProjectRename(projectName, newName, inspectLabel, observedWait) {
  const waitFor = (predicate, stage) => observedWait(predicate, {
    message: 'Synthetic project rename did not reach the expected state: ' + stage,
  });
  const getRow = (name) => [...document.querySelectorAll('#project-list > li[data-project-name]')]
    .find((row) => row.dataset.projectName === name);
  const selectedId = await waitFor(async () => {
    const row = getRow(projectName);
    const selected = row?.querySelector('[data-session-select][aria-pressed="true"]');
    if (selected) return selected.dataset.sessionId;
    const first = row?.querySelector('[data-session-select]');
    if (first && !first.dataset.renameSelectionRequested) {
      first.dataset.renameSelectionRequested = 'true';
      first.click();
    }
    return null;
  }, 'selection');
  const openRename = async (name) => {
    const row = await waitFor(() => getRow(name), 'row');
    row.querySelector('[data-project-actions-trigger]').click();
    const button = row.querySelector('[data-rename-project]');
    const dialog = document.getElementById(button.dataset.renameDialogId);
    button.click();
    await waitFor(() => dialog.open, 'dialog');
    return dialog;
  };
  const rename = async (name, target) => {
    await waitFor(() => window.__ataraxiaGuiSmokeProjectIdle?.(name) === true, 'project workflow finished');
    const dialog = await openRename(name);
    const input = dialog.querySelector('[data-rename-input]');
    input.value = target;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    const submit = dialog.querySelector('button[type="submit"]');
    const error = dialog.querySelector('[role="alert"]');
    try {
      for (let attempt = 1; attempt <= 3; attempt += 1) {
        submit.click();
        const outcome = await waitFor(async () => {
          if (dialog.open && !submit.disabled && error?.textContent) return 'failed';
          if (!dialog.open && (await window.ataraxia.projects.list()).includes(target) && getRow(target)) return 'saved';
          return null;
        }, 'save');
        if (outcome === 'saved') return;
        const names = await window.ataraxia.projects.list();
        const code = error?.dataset.failureCode;
        const operation = error?.dataset.failureOperation;
        // 合成対象が未変更と確認できた場合だけ、一時的なWindows共有違反を再試行する。
        if (!(attempt < 3 && dialog.open && input.value === target && error?.dataset.failureCategory === 'filesystem-access'
            && ['EPERM', 'EBUSY'].includes(code) && operation === 'rename'
            && names.includes(name) && !names.includes(target))) break;
      }
      throw new Error('Synthetic rename did not complete.');
    } catch {
      const names = await window.ataraxia.projects.list();
      throw new Error('Synthetic project rename failed: ' + JSON.stringify({ dialogOpen: dialog.open,
        sourceStored: names.includes(name), targetStored: names.includes(target), targetRendered: Boolean(getRow(target)),
        sourceLength: name.length, targetLength: target.length,
        maxPathLength: dialog.querySelector('[role="alert"]')?.dataset.failureMaxPathLength ?? 'unknown',
        errorVisible: Boolean(dialog.querySelector('[role="alert"]')?.textContent),
        category: dialog.querySelector('[role="alert"]')?.dataset.failureCategory ?? 'unknown',
        code: dialog.querySelector('[role="alert"]')?.dataset.failureCode ?? 'none',
        operation: dialog.querySelector('[role="alert"]')?.dataset.failureOperation ?? 'none',
        connected: dialog.isConnected }));
    }
  };
  const dialog = await openRename(projectName);
  dialog.querySelector('button[type="button"]').click();
  await waitFor(() => !dialog.open, 'cancel');
  const renameCancelled = (await window.ataraxia.projects.list()).includes(projectName);
  await rename(projectName, newName);
  const labelLayout = await inspectLabel(newName);
  const selectionRetained = Boolean(await waitFor(() => getRow(newName)
    ?.querySelector('[data-session-select][aria-pressed="true"]')?.dataset.sessionId === selectedId, 'retained'));
  await rename(newName, projectName);
  const restored = (await window.ataraxia.projects.list()).includes(projectName) && !getRow(newName);
  return { renameCancelled, selectionRetained, restored, labelLayout };
}

// 名前変更後に再生成された行の操作も、現在のコントロールで確認する。
export async function inspectRecreatedProjectControls(projectName, sessionId, inspectArchive, inspectVisibility, observedWait) {
  const waitFor = (predicate) => observedWait(predicate, {
    message: 'Recreated synthetic project controls did not reach the expected state.',
  });
  const row = () => [...document.querySelectorAll('#project-list > li[data-project-name]')]
    .find((item) => item.dataset.projectName === projectName);
  const open = async (action, dialogFor) => {
    const project = await waitFor(row);
    project.querySelector('[data-project-actions-trigger]').click();
    const button = project.querySelector(action);
    const dialog = dialogFor(button);
    if (!button || !dialog) throw new Error('Recreated project action is missing.');
    button.click();
    await waitFor(() => dialog.open);
    return dialog;
  };
  const rename = await open('[data-rename-project]', (button) => document.getElementById(button?.dataset.renameDialogId));
  const name = rename.querySelector('[data-rename-input]');
  name.dispatchEvent(new Event('input', { bubbles: true }));
  rename.querySelector('button[type="button"]').click();
  await waitFor(() => !rename.open);
  const quick = await open('[data-quick-request-manage]', () => document.getElementById('quick-request-manager-' + projectName));
  const catalog = quick.querySelector('[data-quick-request-catalog]');
  catalog.dispatchEvent(new Event('input', { bubbles: true }));
  quick.lastElementChild.querySelector('button').click();
  await waitFor(() => !quick.open);
  const profile = await open('[data-project-agent-profile]', () => [...document.querySelectorAll('.project-agent-profile-dialog')]
    .find((dialog) => dialog.querySelector('select')?.getAttribute('aria-label')?.includes(projectName)));
  const select = profile.querySelector('select');
  await waitFor(() => select.options.length > 0);
  select.dispatchEvent(new Event('change', { bubbles: true }));
  profile.querySelector('.project-agent-profile-actions button:last-child').click();
  await waitFor(() => !profile.open);
  await inspectArchive(projectName, sessionId, inspectVisibility, observedWait);
  return true;
}

export async function inspectProjectDeletion(projectName, disposableName, observedWait) {
  const waitFor = (predicate) => observedWait(predicate, {
    message: 'Synthetic project deletion did not reach the expected state.',
  });
  const getRow = (name) => [...document.querySelectorAll('#project-list > li[data-project-name]')]
    .find((row) => row.dataset.projectName === name);
  const existing = await window.ataraxia.projects.list();
  if (!existing.includes(projectName) || existing.includes(disposableName)) throw new Error('Synthetic project ownership mismatch.');
  const selectedId = getRow(projectName)?.querySelector('[data-session-select][aria-pressed="true"]')?.dataset.sessionId;
  const originalAccordion = getRow(projectName)?.querySelector('[data-project-accordion]');
  const originalExpanded = originalAccordion?.getAttribute('aria-expanded');
  if (originalExpanded === 'true') originalAccordion.click();
  try {
    document.querySelector('#project-create-open').click();
    document.querySelector('#project-name').value = disposableName;
    document.querySelector('#project-create-button').click();
    await waitFor(async () => (await window.ataraxia.projects.list()).includes(disposableName) && getRow(disposableName));
    if (getRow(projectName)?.querySelector('[data-project-accordion]')?.getAttribute('aria-expanded') !== 'false') {
      throw new Error('Project list did not preserve its collapsed state after refresh.');
    }
  } finally {
    const accordion = getRow(projectName)?.querySelector('[data-project-accordion]');
    if (accordion && accordion.getAttribute('aria-expanded') !== originalExpanded) accordion.click();
  }
  if (selectedId) {
    const original = [...(getRow(projectName)?.querySelectorAll('[data-session-select]') ?? [])]
      .find((button) => button.dataset.sessionId === selectedId);
    original?.click();
    await waitFor(() => getRow(projectName)?.querySelector('[data-session-select][aria-pressed="true"]')?.dataset.sessionId === selectedId);
  }
  const disposableRow = await waitFor(() => getRow(disposableName));
  disposableRow.querySelector('[data-project-actions-trigger]').click();
  const renameAction = disposableRow.querySelector('[data-rename-project]');
  const renameDialog = document.getElementById(renameAction.dataset.renameDialogId);
  renameAction.click();
  await waitFor(() => renameDialog.open);
  renameDialog.querySelector('[data-rename-input]').value = projectName;
  renameDialog.querySelector('button[type="submit"]').click();
  await waitFor(() => renameDialog.querySelector('[role="alert"]')?.textContent
    && !renameDialog.querySelector('button[type="submit"]').disabled);
  const renameCollisionRejected = renameDialog.open && (await window.ataraxia.projects.list()).includes(disposableName)
    && renameDialog.querySelector('[data-rename-input]').value === projectName;
  renameDialog.querySelector('button[type="button"]').click();
  await waitFor(() => !renameDialog.open);
  const openDelete = async () => {
    const row = await waitFor(() => getRow(disposableName));
    row.querySelector('[data-project-actions-trigger]').click();
    row.querySelector('[data-delete-project]').click();
    const dialog = document.querySelector('#project-delete-dialog');
    await waitFor(() => dialog.open);
    return dialog;
  };
  const dialog = await openDelete();
  const cancelFocused = document.activeElement === document.querySelector('#project-delete-cancel');
  document.querySelector('#project-delete-cancel').click();
  await waitFor(() => !dialog.open);
  const cancelPreserved = (await window.ataraxia.projects.list()).includes(disposableName);
  await openDelete();
  document.querySelector('#project-delete-confirm').click();
  await waitFor(async () => !dialog.open && !(await window.ataraxia.projects.list()).includes(disposableName) && !getRow(disposableName));
  const deleted = !getRow(disposableName);
  if (selectedId) await waitFor(() => getRow(projectName)?.querySelector('[data-session-select][aria-pressed="true"]')
    ?.dataset.sessionId === selectedId);
  const selectionRetained = Boolean(selectedId && getRow(projectName)?.querySelector('[data-session-select][aria-pressed="true"]')
    ?.dataset.sessionId === selectedId);
  return { renameCollisionRejected, cancelFocused, cancelPreserved, deleted, selectionRetained };
}

export function inspectSessionArchiveVisibility(row, archivedList, sessionId) {
  const active = [...row.querySelectorAll(':scope > .project-sessions > ul [data-session-select]')]
    .some((button) => button.dataset.sessionId === sessionId);
  const archived = [...(archivedList?.querySelectorAll('[data-session-select]') ?? [])]
    .some((button) => button.dataset.sessionId === sessionId);
  return { activeListHasNoArchivedSession: !active, archiveSectionShowsSession: archived };
}

export async function inspectSessionArchiveRoundTrip(projectName, sessionId, inspectVisibility, observedWait) {
  const waitFor = (predicate) => observedWait(predicate, {
    message: 'Synthetic session archive did not reach the expected state.',
  });
  const row = [...document.querySelectorAll('#project-list > li[data-project-name]')]
    .find((item) => item.dataset.projectName === projectName);
  const dialog = document.getElementById('archived-sessions-dialog-' + projectName);
  const search = document.querySelector('#project-session-search');
  if (!row || !dialog || !search) throw new Error('Synthetic archive controls are missing.');
  const session = async () => (await window.ataraxia.sessions.list(projectName)).find((item) => item.id === sessionId);
  const before = await session();
  if (!before || before.archived) throw new Error('An active synthetic session is required.');
  const openAction = (container) => {
    const trigger = [...container.querySelectorAll('[data-session-actions-trigger]')]
      .find((item) => item.dataset.sessionActionsTrigger === sessionId);
    if (!trigger) throw new Error('Synthetic archive action trigger is missing.');
    trigger.click();
    const action = [...container.querySelectorAll('[data-session-flag="archived"]')]
      .find((item) => item.dataset.sessionId === sessionId);
    if (!action) throw new Error('Synthetic archive action is missing.');
    action.click();
  };
  openAction(row);
  await waitFor(async () => (await session())?.archived === true);
  row.querySelector('[data-view-archived-sessions]').click();
  await waitFor(() => dialog.open);
  const list = dialog.querySelector('[data-archived-session-list]');
  const visibility = inspectVisibility(row, list, sessionId);
  const archivedButton = [...(list?.querySelectorAll('[data-session-select]') ?? [])]
    .find((button) => button.dataset.sessionId === sessionId);
  const originalSearch = search.value;
  const searchStatus = document.querySelector('#project-session-search-status');
  search.value = before.title;
  search.dispatchEvent(new Event('input', { bubbles: true }));
  await waitFor(() => searchStatus?.textContent && document.querySelector('#project-list')?.getAttribute('aria-busy') !== 'true'
    && !row.hidden && archivedButton && !archivedButton.closest('li').hidden);
  const archivedSessionSearchable = true;
  search.value = originalSearch;
  search.dispatchEvent(new Event('input', { bubbles: true }));
  await waitFor(() => document.querySelector('#project-list')?.getAttribute('aria-busy') !== 'true');
  openAction(list);
  await waitFor(async () => (await session())?.archived === false);
  const restored = await session();
  await waitFor(() => [...row.querySelectorAll('[data-session-select]')]
    .some((button) => button.dataset.sessionId === sessionId));
  const classificationPreserved = ['tags', 'status', 'priority', 'updated_at']
    .every((key) => JSON.stringify(restored?.[key]) === JSON.stringify(before[key]));
  dialog.querySelector('[data-icon="dialog-close"]').click();
  await waitFor(() => !dialog.open);
  return { ...visibility,
    archivedSessionSearchable, classificationPreserved, restored: true, archiveDialogClosed: !dialog.open };
}

export async function inspectKnowledgeNoteRoundTrip(projectName, messages, observedWait) {
  const waitFor = (predicate, description) => observedWait(predicate, {
    message: 'Synthetic knowledge notes did not reach the expected state: ' + description,
  });
  const dialog = document.querySelector('#knowledge-note-import-dialog');
  const input = document.querySelector('#knowledge-note-import-json');
  const save = document.querySelector('#knowledge-note-import-save');
  const status = document.querySelector('#knowledge-note-import-status');
  const catalog = async () => (await window.ataraxia.knowledgeNotes.prepareEdit(projectName)).catalog;
  const open = async (selector) => {
    const row = [...document.querySelectorAll('#project-list > li[data-project-name]')]
      .find((item) => item.dataset.projectName === projectName);
    if (!row) throw new Error('Synthetic knowledge project is missing.');
    const menu = row.querySelector('.project-context-menu[popover]');
    if (!menu?.matches(':popover-open')) row.querySelector('[data-project-actions-trigger]')?.click();
    const button = row.querySelector(selector);
    if (!button || button.disabled) throw new Error('Synthetic knowledge action is unavailable.');
    button.click();
    await waitFor(() => dialog.open, 'open ' + selector);
  };
  const write = (value) => {
    input.value = value;
    input.dispatchEvent(new Event('input', { bubbles: true }));
  };
  const closeWith = async (button) => {
    const closed = new Promise((resolve, reject) => {
      const onClose = () => { clearTimeout(timer); resolve(); };
      const timer = setTimeout(() => {
        dialog.removeEventListener('close', onClose);
        reject(new Error('Synthetic knowledge dialog did not close.'));
      }, 8000);
      dialog.addEventListener('close', onClose, { once: true });
    });
    button.click();
    await closed;
  };
  const cancel = () => closeWith(document.querySelector('#knowledge-note-import-cancel'));
  const original = await catalog();
  await open('[data-edit-knowledge-notes]');
  const knowledgeEditPreviewShown = dialog.open && JSON.parse(input.value).notes.length === original.notes.length;
  write('{ invalid');
  save.click();
  await waitFor(() => !save.disabled && status.textContent.trim(), 'reject invalid JSON');
  const invalidRejected = dialog.open && JSON.stringify(await catalog()) === JSON.stringify(original);
  await cancel();
  const knowledgeEditCancelPreserved = JSON.stringify(await catalog()) === JSON.stringify(original);
  await open('[data-import-knowledge-notes]');
  const preview = JSON.parse(input.value);
  const note = preview.notes.find((entry) => entry.content === 'Synthetic Open WebUI knowledge note.');
  if (!note) throw new Error('Synthetic imported knowledge note is missing.');
  const knowledgeImportPreviewShown = dialog.open && Boolean(note);
  note.content = 'Synthetic knowledge note reviewed in visible UI.';
  write(JSON.stringify(preview));
  await closeWith(save);
  const knowledgeNoteSavedInUi = Boolean(await waitFor(() => !dialog.open
    && document.querySelector('#project-status').textContent === messages['知識メモを保存しました（{0}件追加）。'].replace('{0}', '1'), 'save status'));
  await waitFor(async () => !dialog.open && (await catalog()).notes.some((entry) => entry.id === note.id
    && entry.content === note.content), 'import save');
  const knowledgeNotePersisted = true;
  await open('[data-edit-knowledge-notes]');
  const editedCatalog = JSON.parse(input.value);
  editedCatalog.notes.find((entry) => entry.id === note.id).content = 'Synthetic edited knowledge note.';
  write(JSON.stringify(editedCatalog));
  await closeWith(save);
  const edited = await waitFor(async () => !dialog.open && (await catalog()).notes.some((entry) => entry.id === note.id
    && entry.content === 'Synthetic edited knowledge note.'), 'edit save');
  const importPreview = async (format, content) => {
    await open('[data-import-knowledge-notes]');
    const value = JSON.parse(input.value);
    const shown = dialog.open && document.querySelector('#knowledge-note-import-summary').textContent.includes(format)
      && value.notes.some((entry) => entry.content.includes(content));
    if (!shown) throw new Error('Synthetic knowledge preview is missing: ' + format);
    return { value, shown };
  };
  const confirmLast = async (value, content) => {
    value.notes.at(-1).content = content;
    write(JSON.stringify(value));
    await closeWith(save);
    return Boolean(await waitFor(async () => (await catalog()).notes.some((entry) => entry.content === content), 'format save'));
  };
  const world = await importPreview('sillytavern-world-info-json', 'Synthetic World Info note reviewed in visible UI.');
  const knowledgeWorldInfoPersisted = await confirmLast(world.value, 'Synthetic World Info note confirmed in visible UI.');
  const card = await importPreview('sillytavern-character-book', 'Synthetic Character Card JSON note reviewed in visible UI.');
  const beforeCardCancel = JSON.stringify(await catalog());
  await cancel();
  const knowledgeCharacterCardJsonCancelPreserved = JSON.stringify(await catalog()) === beforeCardCancel;
  const cardRetry = await importPreview('sillytavern-character-book', 'Synthetic Character Card JSON note reviewed in visible UI.');
  const knowledgeCharacterCardJsonPersisted = await confirmLast(cardRetry.value, 'Synthetic Character Card JSON note confirmed in visible UI.');
  const pdf = await importPreview('Open WebUI PDF note', 'Synthetic Open WebUI PDF note.');
  const knowledgePdfPersisted = await confirmLast(pdf.value, 'Synthetic Open WebUI PDF note confirmed in visible UI.');
  const book = await importPreview('sillytavern-character-book', 'Synthetic Character Book note reviewed in visible UI.');
  const knowledgeCharacterBookPersisted = await confirmLast(book.value, 'Synthetic Character Book note confirmed in visible UI.');
  return { cancelPreserved: knowledgeEditCancelPreserved, invalidRejected, imported: knowledgeNotePersisted, edited,
    knowledgeEditPreviewShown, knowledgeEditCancelPreserved, knowledgeImportPreviewShown, knowledgeNoteSavedInUi,
    knowledgeNotePersisted, knowledgeWorldInfoPreviewShown: world.shown, knowledgeWorldInfoPersisted,
    knowledgeCharacterCardJsonPreviewShown: card.shown && cardRetry.shown, knowledgeCharacterCardJsonCancelPreserved,
    knowledgeCharacterCardJsonPersisted, knowledgePdfPreviewShown: pdf.shown, knowledgePdfPersisted,
    knowledgeCharacterBookPreviewShown: book.shown, knowledgeCharacterBookPersisted };
}

export async function inspectQuickRequestRoundTrip(projectName, observedWait) {
  const waitFor = (predicate, description) => observedWait(predicate, {
    message: 'Synthetic quick requests did not reach the expected state: ' + description,
  });
  const row = [...document.querySelectorAll('#project-list > li[data-project-name]')]
    .find((item) => item.dataset.projectName === projectName);
  if (!row) throw new Error('Synthetic quick request project is missing.');
  if (!row.querySelector('.project-context-menu[popover]')?.matches(':popover-open')) {
    row.querySelector('[data-project-actions-trigger]')?.click();
  }
  row.querySelector('[data-quick-request-manage]')?.click();
  const dialog = [...document.querySelectorAll('dialog[id^="quick-request-manager-"]')]
    .find((item) => item.id === 'quick-request-manager-' + projectName);
  await waitFor(() => dialog?.open, 'open');
  const catalog = dialog.querySelector('[data-quick-request-catalog]');
  const input = dialog.querySelector('[data-quick-request-import]');
  const preview = dialog.querySelector('[data-quick-request-action="preview"]');
  const cancel = dialog.querySelector('[data-quick-request-action="cancel-preview"]');
  await waitFor(() => !catalog.disabled && !input.disabled && !preview.disabled && !cancel.disabled, 'catalog loaded');
  const stored = () => window.ataraxia.quickRequests.get(projectName);
  const original = await stored();
  const originalCatalog = catalog.value;
  input.value = JSON.stringify({ command: '/draft', name: '取込候補', content: 'Draft {{request}}', meta: { ignored: true } });
  input.dispatchEvent(new Event('input', { bubbles: true }));
  preview.click();
  await waitFor(() => {
    try { return JSON.parse(catalog.value).some((item) => item.name === '取込候補'); }
    catch { return false; }
  }, 'preview');
  const importPreviewShown = JSON.stringify(await stored()) === JSON.stringify(original);
  cancel.click();
  await waitFor(() => catalog.value === originalCatalog, 'cancel preview');
  const importPreviewCancelled = JSON.stringify(await stored()) === JSON.stringify(original);
  catalog.value = JSON.stringify([{ id: 'smoke-quick', name: '調査の下書き',
    request: 'For {{project}}, inspect {{topic | text: required}}' }]);
  catalog.dispatchEvent(new Event('input', { bubbles: true }));
  dialog.querySelector('form button[type="submit"]').click();
  const quickRequestPersisted = await waitFor(async () => (await stored()).some((item) => item.id === 'smoke-quick'), 'save');
  if (dialog.open) dialog.close('cancel');
  await waitFor(() => !dialog.open, 'close');
  return { importPreviewShown, importPreviewCancelled, quickRequestPersisted };
}
export async function inspectRecentSessionsDisclosure() {
  const pause = () => new Promise(resolve => setTimeout(resolve, 50));
  const navigation = document.querySelector('#workspace-project-toggle');
  const openedNavigation = navigation && !navigation.hidden && navigation.getAttribute?.('aria-expanded') === 'false';
  if (openedNavigation) navigation.click();
  let summary, details, wasOpen;
  try {
    for (let attempt = 0; attempt < 160; attempt++) {
      summary = document.querySelector('#recent-sessions-details > summary');
      details = summary?.parentElement;
      if (details && summary.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) break;
      if (attempt === 159) throw new Error('Recent sessions disclosure is not visible for the operation check.');
      await pause();
    }
    wasOpen = details.open;
    summary.scrollIntoView?.({ block: 'nearest' });
    if (wasOpen) summary.click();
    summary.click();
    for (let attempt = 0; attempt < 160; attempt++) {
      if (details.open && document.querySelectorAll('#recent-session-list [data-recent-session-select]').length) return true;
      await pause();
    }
    throw new Error('Recent sessions list has no entries or could not be opened.');
  } finally {
    if (wasOpen !== undefined && details.open !== wasOpen) summary.click();
    if (openedNavigation) navigation.click();
  }
}

export async function inspectSidebarRowStyles() {
  const details = document.querySelector('#recent-sessions-details');
  const wasOpen = details?.open;
  if (!details) throw new Error('Recent sessions disclosure is missing.');
  details.open = true;
  let accordion;
  let restoreAccordion = false;
  const previous = document.querySelector('[data-session-select][aria-pressed="true"]');
  const probe = document.createElement('span');
  probe.hidden = true;
  document.querySelector('#project-panel').append(probe);
  try {
    const recent = [...document.querySelectorAll('#recent-session-list [data-recent-session-select]')]
      .sort((left, right) => Number(right.dataset.sessionId === previous?.dataset.sessionId) - Number(left.dataset.sessionId === previous?.dataset.sessionId))
      .find((button) => [...document.querySelectorAll('#project-list [data-session-select]')]
        .some((other) => other.dataset.sessionId === button.dataset.sessionId && other.dataset.projectName === button.dataset.projectName));
    if (!recent) throw new Error('Matching synthetic session rows are missing.');
    const project = [...document.querySelectorAll('#project-list > li[data-project-name]')]
      .find((row) => row.dataset.projectName === recent.dataset.projectName);
    accordion = project?.querySelector('[data-project-accordion]');
    if (!accordion) throw new Error('Matching project row is missing.');
    restoreAccordion = accordion.getAttribute('aria-expanded') === 'false';
    if (restoreAccordion) accordion.click();
    const findSession = () => [...project.querySelectorAll('[data-session-select]')]
      .find((button) => button.dataset.sessionId === recent.dataset.sessionId);
    const session = findSession();
    if (!session) throw new Error('Project session row is missing.');
    session.click();
    const deadline = Date.now() + 8000;
    while (Date.now() < deadline && (findSession()?.getAttribute('aria-pressed') !== 'true'
        || document.querySelector('#recent-session-list [data-recent-session-select][data-session-id="' + recent.dataset.sessionId + '"]')?.getAttribute('aria-pressed') !== 'true')) {
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
    // 選択色の遷移がある場合だけ、その完了を待つ。
    const selectedRows = [findSession(), document.querySelector('#recent-session-list [data-recent-session-select][data-session-id="' + recent.dataset.sessionId + '"]')]
      .map((button) => button?.closest('.project-panel-list-row')).filter(Boolean);
    for (const row of selectedRows) getComputedStyle(row).backgroundColor;
    await Promise.all(selectedRows.flatMap((row) => row.getAnimations())
      .map((animation) => animation.finished.catch(() => {}))); 
    const recentButton = [...document.querySelectorAll('#recent-session-list [data-recent-session-select]')]
      .find((button) => button.dataset.sessionId === recent.dataset.sessionId && button.dataset.projectName === recent.dataset.projectName);
    const buttons = [findSession(), recentButton];
    const projectRow = accordion.closest('.project-row');
    const projectLabel = accordion.querySelector('[data-project-label]');
    if (!projectRow || !projectLabel || buttons.some((button) => !button)) throw new Error('Sidebar row labels are missing.');
    const projectStyle = getComputedStyle(projectRow);
    const projectLeft = projectLabel.getBoundingClientRect().left;
    const evidence = buttons.map((button) => {
      const row = button.closest('.project-panel-list-row');
      const label = button.querySelector('[data-session-label]');
      const style = row && getComputedStyle(row);
      const buttonStyle = getComputedStyle(button);
      if (!row || !label || !style) return { missing: true };
      const actions = [...row.querySelectorAll(':scope > .session-actions-trigger')];
      const actionColors = actions.length === 1 && actions.every((action) => {
        const actionStyle = getComputedStyle(action);
        const active = action.matches(':hover, :focus-visible, :active, [aria-expanded="true"]');
        const expectedBackground = active ? (() => {
          probe.style.backgroundColor = 'var(--accent-pressed)';
          return getComputedStyle(probe).backgroundColor;
        })() : 'rgba(0, 0, 0, 0)';
        return actionStyle.color === style.color && actionStyle.backgroundColor === expectedBackground;
      });
      probe.style.backgroundColor = 'color-mix(in srgb, var(--primary-text) ' + (row.matches(':hover, :focus-within') ? '18%' : '12%') + ', transparent)';
      return {
        selected: button.getAttribute('aria-pressed') === 'true',
        rounded: style.borderTopLeftRadius === projectStyle.borderTopLeftRadius && parseFloat(style.borderTopLeftRadius) > 0,
        fullWidth: Math.abs(row.getBoundingClientRect().width - row.parentElement.getBoundingClientRect().width) <= 1,
        aligned: Math.abs(label.getBoundingClientRect().left - projectLeft) <= 1 && buttonStyle.textAlign === 'left',
        transparent: buttonStyle.backgroundColor === 'rgba(0, 0, 0, 0)',
        selectedColor: style.backgroundColor === getComputedStyle(probe).backgroundColor,
        actionColors,
      };
    });
    if (evidence.some((entry) => !Object.values(entry).every(Boolean))) {
      throw new Error('Sidebar row styles failed: ' + JSON.stringify(evidence));
    }
    return evidence;
  } finally {
    probe.remove();
    if (previous?.isConnected && previous.getAttribute('aria-pressed') !== 'true') previous.click();
    if (restoreAccordion) accordion?.click();
    details.open = wasOpen;
  }
}
export async function inspectProjectCreateValidation() {
  const open = document.querySelector('#project-create-open');
  const dialog = document.querySelector('#project-create-dialog');
  const input = document.querySelector('#project-name');
  const submit = document.querySelector('#project-create-button');
  const cancel = document.querySelector('#project-create-cancel');
  if (![open, dialog, input, submit, cancel].every(Boolean)) throw new Error('Project creation controls missing.');
  const before = await window.ataraxia.projects.list();
  try {
    open.click();
    if (!dialog.open) throw new Error('Project creation dialog did not open.');
    input.value = '';
    submit.click();
    const after = await window.ataraxia.projects.list();
    const invalidProjectCreateRejected = input.validity.valueMissing === true
      && JSON.stringify(after) === JSON.stringify(before) && dialog.open;
    cancel.click();
    const deadline = Date.now() + 5000;
    while (Date.now() < deadline && (dialog.open || document.activeElement !== open)) {
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    return { invalidProjectCreateRejected, projectCreateDialogClosed: !dialog.open && document.activeElement === open };
  } finally {
    if (dialog.open) cancel.click();
  }
}

export function inspectPlanProjectMenu(projectName) {
  const row = [...document.querySelectorAll('#project-list > li')].find(item => item.dataset.projectName === projectName);
  const trigger = row?.querySelector('[data-project-actions-trigger]');
  if (!trigger) throw new Error('Synthetic project menu is missing.');
  trigger.click();
  try {
    const menu = row.querySelector('.project-context-menu');
    const action = id => menu.querySelector(`[data-project-menu-action="${id}"]`);
    return { open: menu.matches(':popover-open'), direct: ['create', 'import', 'archived', 'quick', 'refinement']
      .every(id => Boolean(action(id))), grouped: ['common', 'edit-prompt', 'import-prompt', 'versions', 'knowledge',
      'import-knowledge', 'permissions', 'profile', 'rag'].every(id => Boolean(action(id))) };
  } finally { trigger.click(); }
}
