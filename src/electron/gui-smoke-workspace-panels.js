export async function inspectWorkspacePanels() {
  const { renderMarkdown, renderStreamingMarkdown } = await import('./markdown-renderer.js');
  const { createStreamingTextQueue } = await import('./streaming-text-queue.js');
  const stream = document.createElement('div'), final = document.createElement('div');
  const renders = [];
  let observed;
  const waitForRender = (predicate) => new Promise((resolve, reject) => {
    const deadline = AbortSignal.timeout(5000);
    const timeout = () => reject(new Error('Streaming render was not observed.'));
    deadline.addEventListener('abort', timeout, { once: true });
    observed = (text) => {
      if (!predicate(text)) return;
      deadline.removeEventListener('abort', timeout); observed = undefined; resolve();
    };
  });
  const queue = createStreamingTextQueue({ intervalMs: 10, render: (text, animate) => {
    renders.push(text); renderStreamingMarkdown(document, stream, text, animate ? 120 : 0); observed?.(text);
  } });
  try {
    const firstRendered = waitForRender(text => text.includes('先頭'));
    queue.update('先頭\n\n');
    await firstRendered;
    const first = stream.firstChild;
    const secondRendered = waitForRender(text => text.includes('👩‍💻'));
    queue.update('先頭\n\n👩‍💻 と e\u0301\n\n```js\nconst x = 1;\n```');
    await secondRendered;
    const animated = Boolean(stream.querySelector('.streaming-new-text'));
    queue.finish();
    renderMarkdown(document, final, '先頭\n\n👩‍💻 と e\u0301\n\n```js\nconst x = 1;\n```');
    if (!first || stream.firstChild !== first || !animated || !renders.length || stream.innerHTML !== final.innerHTML) {
      throw new Error('Streaming Markdown rendering did not preserve blocks or match final output.');
    }
  } finally { queue.dispose(); }
  const find = id => document.getElementById(id);
  const api = window.ataraxia.configuration;
  const original = (await api.get()).gui;
  async function waitFor(key, value) {
    const end = Date.now() + 8000;
    while ((await api.get()).gui[key] !== value) {
      if (Date.now() > end) throw new Error('Workspace setting did not persist: ' + key);
      await new Promise(resolve => setTimeout(resolve, 25));
    }
  }
  const toggle = find('workspace-details-toggle'), close = find('workspace-details-close');
  const settingsWasOpen = !find('settings-panel').hidden;
  if (settingsWasOpen) find('settings-close').click();
  let passed = false;
  try {
    if (toggle.getAttribute('aria-expanded') === 'true') { close.click(); await waitFor('details_open', false); }
    toggle.click(); await waitFor('details_open', true);
    const panel = find('workspace-details');
    if (panel.hidden || toggle.getAttribute('aria-expanded') !== 'true') throw new Error('Details did not open.');
    if (panel.querySelector('[data-detail-tab], [data-detail-page], #workspace-settings-open')) {
      throw new Error('Details contains a tab or duplicate settings action.');
    }
    const resize = find('workspace-details-resize');
    const measureBoundary = () => {
      const handle = resize.getBoundingClientRect(), details = panel.getBoundingClientRect(), button = close.getBoundingClientRect();
      const overlay = getComputedStyle(panel).position === 'fixed';
      const expectedHeight = overlay ? details.height : window.innerHeight;
      return { handle, details, button, aligned: Math.abs(handle.height - expectedHeight) <= 2
        && (!overlay || Math.abs(handle.top - details.top) <= 2)
        && button.top >= Math.max(0, handle.top)
        && button.bottom <= Math.min(window.innerHeight, handle.bottom, Math.max(0, handle.top) + 80)
        && Math.abs(handle.right - details.left) <= 2 && Math.abs(handle.width - button.width) <= 1 };
    };
    const layoutDeadline = Date.now() + 5000;
    let boundary = measureBoundary();
    while (!boundary.aligned && Date.now() < layoutDeadline) {
      await new Promise(resolve => requestAnimationFrame(resolve));
      boundary = measureBoundary();
    }
    if (!boundary.aligned) throw new Error('Details resize handle is not aligned with the panel boundary. '
      + JSON.stringify({ handle: [boundary.handle.right, boundary.handle.width, boundary.handle.height, boundary.handle.top],
        detailsLeft: boundary.details.left, detailsHeight: boundary.details.height, position: getComputedStyle(panel).position,
        button: [boundary.button.top, boundary.button.bottom, boundary.button.width],
        viewportHeight: window.innerHeight }));
    const originalWidth = original.details_width;
    const increase = originalWidth < 480;
    resize.dispatchEvent(new KeyboardEvent('keydown', { key: increase ? 'ArrowLeft' : 'ArrowRight', bubbles: true, cancelable: true }));
    const changedWidth = originalWidth + (increase ? 10 : -10);
    await waitFor('details_width', changedWidth);
    const defaultWidth = await api.getDefault('gui.details_width');
    if (originalWidth === defaultWidth) resize.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
    else resize.dispatchEvent(new KeyboardEvent('keydown', { key: increase ? 'ArrowRight' : 'ArrowLeft', bubbles: true, cancelable: true }));
    await waitFor('details_width', originalWidth);
    const sections = [...panel.querySelectorAll('.workspace-detail-section')];
    if (sections.length !== 3 || sections.some(section => !section.querySelector('h3') || !section.getClientRects().length)
        || !find('workspace-execution-status').textContent
        || (find('workspace-artifacts-open').hidden === find('workspace-artifacts-empty').hidden)) {
      throw new Error('Details sections are not visible together.');
    }
    const kind = find('workspace-media-kind'), initialKind = kind.value;
    const imageWidth = find('generated-image-width'), initialWidth = imageWidth.value;
    const series = find('generated-image-series'), initialSeries = series.checked;
    try {
      // 動画・音声・効果音も実際の詳細欄と専用画面の双方向同期を確認する。
      for (const [mediaKind, sourceId, candidate] of [['video', 'video-generation-frames', '25'],
        ['speech', 'speech-quality-attempts', '3'], ['effect', 'sound-effect-seed', '1234']]) {
        kind.value = mediaKind; kind.dispatchEvent(new Event('change', { bubbles: true }));
        const source = find(sourceId), mirror = find('workspace-media-' + sourceId);
        if (!source || !mirror || mirror.labels?.length !== 1) throw new Error('Media control is missing: ' + sourceId);
        const originalValue = source.value, changedValue = originalValue === candidate ? source.min : candidate;
        try {
          if (changedValue === originalValue) throw new Error('Media control has no alternate value: ' + sourceId);
          mirror.value = changedValue; mirror.dispatchEvent(new Event('input', { bubbles: true }));
          if (source.value !== changedValue) throw new Error('Media control did not update: ' + sourceId);
          source.value = originalValue; source.dispatchEvent(new Event('input', { bubbles: true }));
          if (mirror.value !== originalValue) throw new Error('Media control did not refresh: ' + sourceId);
        } finally { source.value = originalValue; source.dispatchEvent(new Event('input', { bubbles: true })); }
      }
      kind.value = 'image'; kind.dispatchEvent(new Event('change', { bubbles: true }));
      const width = find('workspace-media-generated-image-width');
      if (!width || !find('workspace-media-generated-image-model') || !find('workspace-media-generated-image-workflow')) {
        throw new Error('Image settings are missing from details.');
      }
      width.value = '800'; width.dispatchEvent(new Event('input', { bubbles: true }));
      if (imageWidth.value !== '800') throw new Error('Media settings did not update the generation form.');
      const seriesMirror = find('workspace-media-generated-image-series');
      seriesMirror.click();
      if (series.checked === initialSeries) throw new Error('Media checkbox did not update the generation form.');
      series.checked = initialSeries; series.dispatchEvent(new Event('change', { bubbles: true }));
      if (seriesMirror.checked !== initialSeries) throw new Error('Media checkbox did not refresh from the generation form.');
      kind.value = 'video'; kind.dispatchEvent(new Event('change', { bubbles: true }));
      if (!find('workspace-media-video-generation-frames') || !find('workspace-media-video-generation-lip-sync')
          || !find('workspace-media-video-generation-image')) throw new Error('Video settings are missing from details.');
      kind.value = 'music'; kind.dispatchEvent(new Event('change', { bubbles: true }));
      const part = find('music-part'), vocal = find('music-vocal'), initialPart = part.value, initialVocal = vocal.checked;
      try {
        const partMirror = find('workspace-media-music-part'), vocalMirror = find('workspace-media-music-vocal');
        if (!partMirror || !vocalMirror) throw new Error('Music settings are missing from details.');
        partMirror.value = 'bass'; partMirror.dispatchEvent(new Event('change', { bubbles: true }));
        await Promise.resolve();
        if (part.value !== 'bass' || !vocal.disabled || !vocalMirror.disabled) throw new Error('Music part did not update the generation form.');
      } finally {
        part.value = initialPart; part.dispatchEvent(new Event('change', { bubbles: true }));
        vocal.checked = initialVocal; vocal.dispatchEvent(new Event('change', { bubbles: true }));
      }
    } finally {
      imageWidth.value = initialWidth; imageWidth.dispatchEvent(new Event('input', { bubbles: true }));
      series.checked = initialSeries; series.dispatchEvent(new Event('change', { bubbles: true }));
      kind.value = initialKind; kind.dispatchEvent(new Event('change', { bubbles: true }));
    }
    const conversation = find('conversation-panel');
    // 検索欄へのフォーカスによるスクロールとレイアウト変更を区別する。
    const layout = () => [conversation.offsetLeft, conversation.offsetTop, conversation.offsetWidth, conversation.offsetHeight];
    const beforeSearch = layout();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'f', ctrlKey: true, bubbles: true, cancelable: true }));
    const afterSearch = layout();
    if (beforeSearch.some((value, index) => value !== afterSearch[index])
        || getComputedStyle(find('conversation-find')).position !== 'absolute') {
      throw new Error('Conversation search changed the panel position.');
    }
    const query = find('conversation-find-input');
    query.value = 'synthetic'; query.dispatchEvent(new Event('input', { bubbles: true }));
    if (find('conversation-find').hidden || document.activeElement !== query) throw new Error('Conversation search did not focus.');
    query.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    if (!find('conversation-find').hidden) throw new Error('Conversation search did not close.');
    const shortcut = new KeyboardEvent('keydown', { key: 'f', ctrlKey: true, bubbles: true, cancelable: true });
    document.dispatchEvent(shortcut);
    if (!shortcut.defaultPrevented || document.activeElement !== query || find('conversation-find').hidden) {
      throw new Error('Conversation search shortcut did not focus the input.');
    }
    find('conversation-find-next').focus();
    if (find('conversation-find').hidden) throw new Error('Search closed while moving between search controls.');
    find('conversation-find-previous').click();
    find('workspace-command-open').focus();
    if (!document.hasFocus() && !find('conversation-find').hidden) {
      query.dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: find('workspace-command-open') }));
    }
    if (!find('conversation-find').hidden) throw new Error('Search did not close on focus outside.');
    const sidebar = find('workspace-project-toggle');
    const sidebarClose = find('workspace-project-close');
    const sidebarResize = find('workspace-project-resize');
    const sidebarState = sidebar.getAttribute('aria-expanded');
    if (sidebar.hidden !== (sidebarState === 'true') || sidebarClose.hidden === sidebar.hidden) throw new Error('Project drawer controls do not match state.');
    const projectHandleRect = sidebarResize.getBoundingClientRect();
    const projectButtonRect = (sidebarState === 'true' ? sidebarClose : sidebar).getBoundingClientRect();
    const projectPanel = find('project-panel');
    const projectHeight = getComputedStyle(projectPanel).position === 'fixed'
      ? projectPanel.getBoundingClientRect().height : window.innerHeight;
    const projectSurface = getComputedStyle(find('project-panel'));
    for (const control of ['project-create-open', 'project-session-search', 'project-list', 'temporary-chat-open']) {
      const style = getComputedStyle(find(control));
      if (style.marginTop !== '0px' || style.marginBottom !== '0px') throw new Error('Project control has vertical margin: ' + control);
    }
    if (projectSurface.backgroundColor !== 'rgba(0, 0, 0, 0)' || projectSurface.borderTopWidth !== '0px'
        || projectSurface.borderTopLeftRadius !== '0px' || projectSurface.boxShadow !== 'none') {
      throw new Error('Project panel must have a transparent, square, borderless surface.');
    }
    if (!sidebarResize.hidden) {
      const line = getComputedStyle(sidebarResize, '::before');
      if (Math.abs(Number.parseFloat(line.width) - 4) > 0.5 || Number.parseFloat(line.borderTopLeftRadius) < 1
          || (!sidebarResize.parentElement.matches(':hover') && line.backgroundColor !== 'rgba(0, 0, 0, 0)')) {
        throw new Error('Project boundary line does not match the hover presentation.');
      }
    }
    if ((sidebarState === 'true' && (sidebarResize.hidden
        || Math.abs(projectHandleRect.height - projectHeight) > 2
        || Math.abs(projectHandleRect.width - projectButtonRect.width) > 1
        || Math.abs(projectHandleRect.left - find('project-panel').getBoundingClientRect().right) > 2))
        || (sidebarState !== 'true' && !sidebarResize.hidden)
        || Math.abs(projectButtonRect.top - boundary.button.top) > 1) {
      throw new Error('Project drawer boundary or button position is invalid.');
    }
    (sidebarState === 'true' ? sidebarClose : sidebar).click();
    if (sidebar.getAttribute('aria-expanded') === sidebarState) throw new Error('Project drawer did not change state.');
    (sidebarState === 'true' ? sidebar : sidebarClose).click();
    find('workspace-command-open').click();
    const palette = find('workspace-command-palette'), commandSearch = find('workspace-command-search');
    if (!palette.open || document.activeElement !== commandSearch) throw new Error('Action search did not open.');
    const paletteRect = palette.getBoundingClientRect();
    commandSearch.value = 'settings'; commandSearch.dispatchEvent(new Event('input', { bubbles: true }));
    if (!find('workspace-command-list').querySelector('button')) throw new Error('Action search did not find settings.');
    const resultRect = palette.getBoundingClientRect();
    const resultStyle = getComputedStyle(find('workspace-command-list').querySelector('button'));
    if (paletteRect.x !== resultRect.x || paletteRect.y !== resultRect.y || paletteRect.width !== resultRect.width
        || paletteRect.height !== resultRect.height || resultStyle.borderTopWidth !== '0px' || resultStyle.paddingTop !== '0px') {
      throw new Error('Action search geometry or button styling changed.');
    }
    commandSearch.value = 'library'; commandSearch.dispatchEvent(new Event('input', { bubbles: true }));
    find('workspace-command-list').querySelector('button')?.click();
    if (!find('workspace-library').open) throw new Error('Library did not open.');
    find('workspace-library-search').value = 'preset';
    find('workspace-library-search').dispatchEvent(new Event('input', { bubbles: true }));
    if (!find('workspace-library-list').querySelector('button')) throw new Error('Library search did not find presets.');
    const presetDeadline = Date.now() + 8000;
    let presetEntry;
    while (!(presetEntry = find('workspace-library-list').querySelector('[data-library-entry-category="preset"]'))
        && Date.now() < presetDeadline) await new Promise(resolve => setTimeout(resolve, 25));
    if (!presetEntry) throw new Error('Library preset entry did not load.');
    if (!presetEntry.querySelector('.library-operation-guidance')?.textContent) throw new Error('Library operation guidance is missing.');
    const presetId = presetEntry.dataset.libraryEntryIdentity;
    presetEntry.click();
    const presetSelect = find('model-parameter-preset-select');
    while ((presetSelect.value !== presetId || document.activeElement !== presetSelect)
        && Date.now() < presetDeadline) await new Promise(resolve => setTimeout(resolve, 25));
    if (presetSelect.value !== presetId || document.activeElement !== presetSelect) throw new Error('Library preset did not navigate to its entry.');
    const activePreset = await window.ataraxia.models.getParameterPresets();
    presetSelect.value = activePreset.active_preset_id;
    presetSelect.dispatchEvent(new Event('change', { bubbles: true }));
    find('settings-close').click();
    const roleplay = window.ataraxia.roleplay;
    const profileName = 'Synthetic library ' + crypto.randomUUID();
    let originalProfile, copiedProfile, importedProfile;
    try {
      originalProfile = await roleplay.save({ kind: 'persona', name: profileName, description: 'Synthetic description' });
      find('workspace-command-open').click();
      commandSearch.value = 'library'; commandSearch.dispatchEvent(new Event('input', { bubbles: true }));
      find('workspace-command-list').querySelector('button')?.click();
      find('workspace-library-search').value = profileName;
      find('workspace-library-search').dispatchEvent(new Event('input', { bubbles: true }));
      const deadline = Date.now() + 8000;
      let duplicateButton;
      while (!(duplicateButton = find('workspace-library-list').querySelector('[data-library-duplicate="' + originalProfile.id + '"]'))
          && Date.now() < deadline) await new Promise(resolve => setTimeout(resolve, 25));
      if (!duplicateButton) throw new Error('Library duplicate action did not load.');
      duplicateButton.click();
      const editorDeadline = Date.now() + 8000;
      let editor;
      while (!(editor = document.querySelector('dialog.roleplay-dialog[open]')) && Date.now() < editorDeadline) {
        await new Promise(resolve => setTimeout(resolve, 25));
      }
      if (!editor || editor.querySelector('[data-roleplay-description]').value !== 'Synthetic description') {
        throw new Error('Library duplicate did not open the selected profile.');
      }
      editor.querySelector('[data-roleplay-name]').value = profileName + ' copy';
      editor.querySelector('[data-roleplay-save]').click();
      const savedDeadline = Date.now() + 8000;
      while (!(copiedProfile = (await roleplay.list()).find(profile => profile.name === profileName + ' copy'))
          && Date.now() < savedDeadline) await new Promise(resolve => setTimeout(resolve, 25));
      if (!copiedProfile || copiedProfile.id === originalProfile.id) throw new Error('Library duplicate was not saved separately.');
      find('workspace-command-open').click();
      commandSearch.value = 'library'; commandSearch.dispatchEvent(new Event('input', { bubbles: true }));
      find('workspace-command-list').querySelector('button')?.click();
      const transfer = new DataTransfer();
      transfer.items.add(new File([JSON.stringify({ format: 'ataraxia-library', version: 1, category: 'roleplay',
        scope: { kind: 'global' }, entries: [originalProfile] })], 'synthetic-roleplay.json', { type: 'application/json' }));
      const file = find('workspace-library-import-file');
      file.files = transfer.files; file.dispatchEvent(new Event('change', { bubbles: true }));
      const importDeadline = Date.now() + 8000;
      while (find('workspace-library-import-preview').hidden && Date.now() < importDeadline) await new Promise(resolve => setTimeout(resolve, 25));
      if (find('workspace-library-import-preview').hidden) throw new Error('Roleplay import preview did not open.');
      find('workspace-library-import-review').click();
      let importEdit;
      while (!(importEdit = document.querySelector('[data-roleplay-import-edit]')) && Date.now() < importDeadline) {
        await new Promise(resolve => setTimeout(resolve, 25));
      }
      if (!importEdit) throw new Error('Roleplay import selection did not open.');
      importEdit.click();
      let importForm;
      while (!(importForm = document.querySelector('dialog.roleplay-dialog[open] [data-roleplay-save]')?.closest('form'))
          && Date.now() < importDeadline) await new Promise(resolve => setTimeout(resolve, 25));
      if (!importForm || importForm.querySelector('[data-roleplay-description]').value !== 'Synthetic description') {
        throw new Error('Roleplay import did not stage the selected profile.');
      }
      importForm.querySelector('[data-roleplay-name]').value = profileName + ' imported';
      importForm.querySelector('[data-roleplay-save]').click();
      while (!(importedProfile = (await roleplay.list()).find(profile => profile.name === profileName + ' imported'))
          && Date.now() < importDeadline) await new Promise(resolve => setTimeout(resolve, 25));
      if (!importedProfile || importedProfile.id === originalProfile.id || importedProfile.has_icon) {
        throw new Error('Roleplay import did not create an independent profile.');
      }
    } finally {
      if (importedProfile) await roleplay.remove(importedProfile.kind, importedProfile.id);
      if (copiedProfile) await roleplay.remove(copiedProfile.kind, copiedProfile.id);
      if (originalProfile) await roleplay.remove(originalProfile.kind, originalProfile.id);
    }
    find('workspace-command-open').click();
    find('workspace-command-close').click();
    if (palette.open) throw new Error('Action search did not close.');
    find('composer-model-settings').click();
    if (find('settings-panel').hidden || find('settings-tab-model-connection').getAttribute('aria-selected') !== 'true') {
      throw new Error('Model settings did not open.');
    }
    if (document.querySelector('#settings-category')) throw new Error('Settings category should be absent.');
    const navigationStyle = getComputedStyle(find('settings-navigation'));
    const tabStyle = getComputedStyle(find('settings-tab-model-connection'));
    if (navigationStyle.backgroundColor !== 'rgba(0, 0, 0, 0)' || tabStyle.backgroundColor === 'rgba(0, 0, 0, 0)'
        || tabStyle.borderTopWidth !== '0px' || tabStyle.textDecorationLine !== 'none') {
      throw new Error('Selected settings tab should have a background without an underline.');
    }
    for (const id of ['agent-profile-import-sillytavern', 'agent-profile-import-openwebui']) {
      if (!find(id).textContent.trim()) throw new Error('Profile actions should have visible labels.');
    }
    find('settings-tab-generation').click();
    if (find('settings-tab-generation').getAttribute('aria-selected') !== 'true'
        || find('settings-page-generation').hidden) throw new Error('Settings tab did not navigate.');
    const diagnosticActions = ['model-diagnostic-run', 'model-diagnostic-gpu'].map(find);
    const actionRow = diagnosticActions[0].parentElement;
    const rowStyle = getComputedStyle(actionRow);
    if (diagnosticActions.some(button => button.parentElement !== actionRow
        || getComputedStyle(button).justifyContent !== 'flex-start')
        || rowStyle.justifyContent !== 'flex-start' || rowStyle.flexWrap !== 'wrap'
        || Math.abs(diagnosticActions[0].getBoundingClientRect().left - actionRow.getBoundingClientRect().left) > 1) {
      throw new Error('Settings actions should start at the left and wrap in order.');
    }
    find('model-diagnostic-run').click();
    const diagnosticDeadline = Date.now() + 8000;
    while (!find('model-diagnostic-status').textContent && Date.now() < diagnosticDeadline) {
      await new Promise(resolve => setTimeout(resolve, 25));
    }
    if (!find('model-diagnostic-status').textContent || find('model-diagnostic-run').disabled) {
      throw new Error('Model diagnostic did not finish.');
    }
    const fields = [...find('model-parameter-grid').querySelectorAll('input')];
    const values = fields.map(field => field.value);
    if (!find('model-diagnostic-draft').disabled) {
      find('model-diagnostic-draft').click();
      fields.forEach((field, index) => { field.value = values[index]; field.dispatchEvent(new Event('input', { bubbles: true })); });
    }
    find('settings-close').click();
    passed = true;
  } finally {
    if ((toggle.getAttribute('aria-expanded') === 'true') !== original.details_open) {
      if (original.details_open) toggle.click(); else close.click();
      await waitFor('details_open', original.details_open);
    }
    if (settingsWasOpen) find('settings-view-toggle').click();
  }
  return { passed };
}

// 合成セッションを選択した後にのみ実行する。
export async function inspectScopedModelSettings() {
  const find = id => document.getElementById(id);
  const wait = async (predicate, scope, step) => {
    const deadline = Date.now() + 8000;
    while (!predicate() && Date.now() < deadline) await new Promise(resolve => setTimeout(resolve, 25));
    if (!predicate()) throw new Error(`Scoped settings failed: ${scope}/${step}: ${find('model-scoped-status').textContent}; `
      + `dialogs=${[...document.querySelectorAll('dialog[open]')].map(dialog => dialog.id).join(',')}; `
      + `history=${find('settings-change-history-status').textContent}; toastUndoHidden=${find('operation-toast-undo').hidden}`);
  };
  const waitForLibrary = async (predicate, manager) => {
    const deadline = Date.now() + 8000;
    while (!predicate() && Date.now() < deadline) await new Promise(resolve => setTimeout(resolve, 25));
    if (!predicate()) throw new Error(`Library manager did not open or close: ${manager}`);
  };
  find('workspace-command-open').click();
  const commandSearch = find('workspace-command-search');
  commandSearch.value = 'library'; commandSearch.dispatchEvent(new Event('input', { bubbles: true }));
  find('workspace-command-list').querySelector('button')?.click();
  const libraryProject = find('workspace-library-project');
  const projectScope = libraryProject.value || [...libraryProject.options].find(option => option.value)?.value;
  if (!find('workspace-library').open || !projectScope) throw new Error('Library did not list the synthetic project.');
  libraryProject.value = ''; libraryProject.dispatchEvent(new Event('change', { bubbles: true }));
  find('workspace-library-search').value = 'quick';
  find('workspace-library-search').dispatchEvent(new Event('input', { bubbles: true }));
  if (find('workspace-library-list').querySelector('button')) throw new Error('Project entries leaked into the global library.');
  const reopenLibrary = () => {
    if (!find('workspace-library').open) {
      find('workspace-command-open').click();
      commandSearch.value = 'library'; commandSearch.dispatchEvent(new Event('input', { bubbles: true }));
      find('workspace-command-list').querySelector('button')?.click();
    }
    libraryProject.value = projectScope; libraryProject.dispatchEvent(new Event('change', { bubbles: true }));
    find('workspace-library-search').value = '';
    find('workspace-library-search').dispatchEvent(new Event('input', { bubbles: true }));
  };
  reopenLibrary();
  const exportQuick = find('workspace-library-list').querySelector('[data-library-export="quick"]');
  if (!exportQuick) throw new Error('Library export action is missing.');
  exportQuick.click();
  await waitForLibrary(() => Boolean(find('workspace-library-status').textContent), 'export');
  if (!/書き出しました|exported/iu.test(find('workspace-library-status').textContent)) throw new Error('Library export failed.');
  const beforeImport = JSON.stringify(await window.ataraxia.quickRequests.get(projectScope));
  const snapshot = { format: 'ataraxia-library', version: 1, category: 'quick',
    scope: { kind: 'project', name: projectScope }, entries: [{ id: 'synthetic-import', name: 'Synthetic', prompt: 'Synthetic draft' }] };
  const transfer = new DataTransfer();
  transfer.items.add(new File([JSON.stringify(snapshot)], 'synthetic-library.json', { type: 'application/json' }));
  const importFile = find('workspace-library-import-file');
  importFile.files = transfer.files; importFile.dispatchEvent(new Event('change', { bubbles: true }));
  await waitForLibrary(() => !find('workspace-library-import-preview').hidden, 'import preview');
  find('workspace-library-import-review').click();
  const quickDialog = () => document.getElementById(`quick-request-manager-${projectScope}`);
  await waitForLibrary(() => quickDialog()?.open && quickDialog().querySelector('[data-quick-request-catalog]')?.value.includes('synthetic-import'),
    'quick import draft');
  quickDialog().querySelector('[data-quick-request-action="close"]').click();
  if (JSON.stringify(await window.ataraxia.quickRequests.get(projectScope)) !== beforeImport) throw new Error('Cancelled import changed the catalog.');
  const originalQuick = await window.ataraxia.quickRequests.get(projectScope);
  const syntheticQuick = { id: 'synthetic-' + crypto.randomUUID(), name: 'Synthetic duplicate source', request: 'Synthetic request' };
  try {
    await window.ataraxia.quickRequests.set(projectScope, [...originalQuick, syntheticQuick]);
    reopenLibrary();
    await waitForLibrary(() => find('workspace-library-list').querySelector('[data-library-duplicate="' + syntheticQuick.id + '"]'),
      'quick duplicate entry');
    find('workspace-library-list').querySelector('[data-library-duplicate="' + syntheticQuick.id + '"]').click();
    await waitForLibrary(() => quickDialog()?.open && quickDialog().querySelector('[data-quick-request-catalog]')?.value.includes(syntheticQuick.id + '-copy'),
      'quick duplicate draft');
    if ((await window.ataraxia.quickRequests.get(projectScope)).length !== originalQuick.length + 1) {
      throw new Error('Quick duplicate was saved before confirmation.');
    }
    quickDialog().querySelector('form [type="submit"]').click();
    const saveDeadline = Date.now() + 8000;
    let savedQuick;
    do {
      savedQuick = await window.ataraxia.quickRequests.get(projectScope);
      if (savedQuick.some(item => item.id === syntheticQuick.id + '-copy')) break;
      await new Promise(resolve => setTimeout(resolve, 25));
    } while (Date.now() < saveDeadline);
    if (!savedQuick.some(item => item.id === syntheticQuick.id + '-copy' && item.request === syntheticQuick.request)
        || !savedQuick.some(item => item.id === syntheticQuick.id && item.request === syntheticQuick.request)) {
      throw new Error('Quick duplicate did not preserve the source.');
    }
  } finally {
    if (quickDialog()?.open) quickDialog().querySelector('[data-quick-request-action="close"]').click();
    await window.ataraxia.quickRequests.set(projectScope, originalQuick);
  }
  const importManagers = [
    ['common', 'project', '#common-prompt-dialog[open]', '#common-prompt-text', '#common-prompt-cancel'],
    ['edit-prompt', 'project', '#prompt-component-import-dialog[open]', '#prompt-component-import-json', '#prompt-component-import-cancel'],
    ['refinement', 'project', '#response-refinement-manager[open]', '#response-refinement-catalog', '#response-refinement-manager-close'],
    ['knowledge', 'project', '#knowledge-note-import-dialog[open]', '#knowledge-note-import-json', '#knowledge-note-import-cancel'],
    ['memory', 'personal', '#personal-memory-manage-dialog[open]', '#personal-memory-catalog-json', '#personal-memory-manage-cancel'],
    ['profile', 'global', '#agent-profile-manage-dialog[open]', '#agent-profile-catalog-json', '#agent-profile-manage-cancel'],
  ];
  for (const [category, kind, dialog, editor, cancel] of importManagers) {
    reopenLibrary();
    const marker = `synthetic-import-${category}`;
    const entries = category === 'common' ? [marker] : [{ id: marker, name: marker }];
    const scope = kind === 'project' ? { kind, name: projectScope } : { kind };
    const data = new DataTransfer();
    data.items.add(new File([JSON.stringify({ format: 'ataraxia-library', version: 1, category, scope, entries })],
      'synthetic-library.json', { type: 'application/json' }));
    importFile.files = data.files; importFile.dispatchEvent(new Event('change', { bubbles: true }));
    await waitForLibrary(() => !find('workspace-library-import-preview').hidden, `${category} preview`);
    find('workspace-library-import-review').click();
    await waitForLibrary(() => document.querySelector(dialog) && document.querySelector(editor)?.value.includes(marker),
      `${category} import draft`);
    document.querySelector(cancel)?.click();
    await waitForLibrary(() => !document.querySelector(dialog), `${category} import cancel`);
  }
  reopenLibrary();
  const currentPrompt = await window.ataraxia.promptVersions.getCommon({ scope: 'project', projectName: projectScope });
  const versionName = 'Synthetic history ' + crypto.randomUUID();
  const historyData = new DataTransfer();
  historyData.items.add(new File([JSON.stringify({ format: 'ataraxia-library', version: 1, category: 'versions',
    scope: { kind: 'project', name: projectScope }, entries: [{ name: versionName, scope: 'project',
      created_at: '2026-01-01T00:00:00.000Z', common_prompt: 'Synthetic historical prompt', prompt_components: [] }] })],
  'synthetic-history.json', { type: 'application/json' }));
  importFile.files = historyData.files; importFile.dispatchEvent(new Event('change', { bubbles: true }));
  await waitForLibrary(() => !find('workspace-library-import-preview').hidden, 'history preview');
  find('workspace-library-import-review').click();
  await waitForLibrary(() => find('prompt-version-dialog').open && !find('prompt-version-import').hidden, 'history review');
  if (!find('prompt-version-import-preview').textContent.includes('Synthetic historical prompt')) throw new Error('History preview is missing.');
  find('prompt-version-import-save').click();
  const historyDeadline = Date.now() + 8000;
  let history;
  do {
    history = await window.ataraxia.promptVersions.list({ scope: 'project', projectName: projectScope });
    if (history.some(version => version.name === versionName)) break;
    await new Promise(resolve => setTimeout(resolve, 25));
  } while (Date.now() < historyDeadline);
  if (!history.some(version => version.name === versionName)
      || await window.ataraxia.promptVersions.getCommon({ scope: 'project', projectName: projectScope }) !== currentPrompt) {
    throw new Error('History import changed the current prompt or failed to save.');
  }
  find('prompt-version-close').click();
  await waitForLibrary(() => !find('prompt-version-dialog').open, 'history close');
  const managers = [
    ['edit-prompt', '#prompt-component-import-dialog[open]', '#prompt-component-import-cancel'],
    ['versions', '#prompt-version-dialog[open]', '#prompt-version-close'],
    ['quick', '.quick-request-manager[open]', '.quick-request-manager[open] [data-quick-request-action="close"]'],
    ['refinement', '#response-refinement-manager[open]', '#response-refinement-manager-close'],
    ['knowledge', '#knowledge-note-import-dialog[open]', '#knowledge-note-import-cancel'],
    ['memory', '#personal-memory-manage-dialog[open]', '#personal-memory-manage-cancel'],
    ['profile', '#agent-profile-manage-dialog[open]', '#agent-profile-manage-cancel'],
  ];
  for (const [manager, dialog, close] of managers) {
    reopenLibrary();
    const button = find('workspace-library-list').querySelector(`[data-library-manager="${manager}"]`);
    if (!button) throw new Error(`Library manager is missing: ${manager}`);
    button.click();
    await waitForLibrary(() => document.querySelector(dialog), manager);
    document.querySelector(close)?.click();
    await waitForLibrary(() => !document.querySelector(dialog), manager);
  }
  reopenLibrary();
  const presetBefore = JSON.stringify(await window.ataraxia.models.getParameterPresets());
  const presetData = new DataTransfer();
  presetData.items.add(new File([JSON.stringify({ format: 'ataraxia-library', version: 1, category: 'preset',
    scope: { kind: 'global' }, entries: [{ id: 'synthetic-library-preset', name: 'Synthetic library preset',
      origin: 'user', request_parameters: { temperature: 0.4 } }] })], 'synthetic-library.json', { type: 'application/json' }));
  importFile.files = presetData.files; importFile.dispatchEvent(new Event('change', { bubbles: true }));
  await waitForLibrary(() => !find('workspace-library-import-preview').hidden, 'preset preview');
  find('workspace-library-import-review').click();
  await waitForLibrary(() => find('model-parameter-preset-import-dialog').open, 'preset review');
  if (!find('model-parameter-preset-import-review').value.includes('synthetic-library-preset')) throw new Error('Preset draft was not staged.');
  find('model-parameter-preset-import-cancel').click();
  await waitForLibrary(() => !find('model-parameter-preset-import-dialog').open, 'preset cancel');
  if (JSON.stringify(await window.ataraxia.models.getParameterPresets()) !== presetBefore) throw new Error('Cancelled preset import changed the catalog.');
  find('settings-view-toggle').click();
  reopenLibrary();
  find('workspace-library-close').click();
  find('composer-model-settings').click();
  find('settings-tab-generation').click();
  const details = find('model-scoped-details');
  const level = find('model-scoped-level'), json = find('model-scoped-json');
  try {
    for (const scope of ['request', 'project', 'session']) {
      level.value = scope; level.dispatchEvent(new Event('change', { bubbles: true }));
      find('model-scoped-load').click();
      await wait(() => !json.disabled, scope, 'load');
      const previous = json.value;
      json.value = '{"max_tokens":1}'; find('model-scoped-save').click();
      await wait(() => !find('model-scoped-save').disabled && json.value.includes('1'), scope, 'save');
      json.value = previous; find('model-scoped-save').click();
      await wait(() => !find('model-scoped-save').disabled && json.value === previous, scope, 'restore');
      if (previous === '{}') {
        find('model-scoped-clear').click();
        await wait(() => !find('model-scoped-clear').disabled && json.value === '{}', scope, 'clear');
      }
    }
  } finally {
    find('settings-close').click();
  }
  const composer = find('conversation-request'), originalDraft = composer.value;
  const original = (await window.ataraxia.configuration.get()).gui.font_scale;
  const next = original === 140 ? 130 : original + 10;
  const review = find('settings-change-review');
  const submitSetting = value => {
    composer.value = `設定 gui.font_scale を ${value} に変更して`;
    composer.dispatchEvent(new Event('input', { bubbles: true }));
    find('conversation-submit').click();
  };
  try {
    submitSetting(next);
      await wait(() => composer.value === '', 'display', 'automatic application');
      if (review.open) throw new Error('Preapproved display setting unexpectedly requested review.');
    const deadline = Date.now() + 8000;
    while ((await window.ataraxia.configuration.get()).gui.font_scale !== next && Date.now() < deadline) {
      await new Promise(resolve => setTimeout(resolve, 25));
    }
    if ((await window.ataraxia.configuration.get()).gui.font_scale !== next) throw new Error('Reviewed display setting was not saved.');
    await wait(() => composer.value === '', 'display', 'draft cleared');
    const undo = find('operation-toast-undo');
    await wait(() => !undo.hidden, 'display', 'undo available');
    window.__ataraxiaGuiSmokeManualSettingsReview = true;
    undo.click();
    await wait(() => review.open, 'display', 'undo review');
    review.querySelector('[data-settings-review="save"]').click();
    const restoreDeadline = Date.now() + 8000;
    while ((await window.ataraxia.configuration.get()).gui.font_scale !== original && Date.now() < restoreDeadline) {
      await new Promise(resolve => setTimeout(resolve, 25));
    }
    if ((await window.ataraxia.configuration.get()).gui.font_scale !== original) throw new Error('Display setting was not restored.');
  } finally {
    window.__ataraxiaGuiSmokeManualSettingsReview = false;
    if (review.open) review.querySelector('[data-settings-review="cancel"]').click();
    if ((await window.ataraxia.configuration.get()).gui.font_scale !== original) await window.ataraxia.configuration.set('gui.font_scale', original);
    composer.value = originalDraft;
    composer.dispatchEvent(new Event('input', { bubbles: true }));
  }
  try {
    find('model-diagnostic-status').textContent = '';
    composer.value = 'PCのスペックに合わせてモデルのパラメータを調整して';
    composer.dispatchEvent(new Event('input', { bubbles: true }));
    find('conversation-submit').click();
    await wait(() => Boolean(find('model-diagnostic-status')?.textContent) && find('model-diagnostic-run')?.disabled === false
      && document.activeElement === find('model-diagnostic-objective') && composer.value === '', 'diagnostic', 'conversation');
  } finally {
    find('settings-close').click();
    composer.value = originalDraft;
    composer.dispatchEvent(new Event('input', { bubbles: true }));
  }
  return true;
}
