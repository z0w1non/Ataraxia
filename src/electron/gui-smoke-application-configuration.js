export async function inspectApplicationConfiguration(waitForState) {
  const fields = [
    ['application', 'config-project-name', 'SyntheticSettingsProject'],
    ['application', 'config-resources-root', 'SyntheticSettingsResources'],
    ['application', 'config-resources-user', 'SyntheticSettingsUser'],
    ['application', 'config-interface-language', 'toggle-language'],
    ['application', 'config-user-output-language', 'toggle-language'],
    ['display', 'config-stream-fade', 'toggle'],
    ['display', 'config-stream-interval', 'step'],
    ['display', 'config-stream-fade-duration', 'step'],
    ['generation', 'config-json-retry-limit', 'increment'],
    ['generation', 'config-workflow-budget-enabled', 'toggle'],
    ['generation', 'config-workflow-budget-calls', 'increment'],
    ['generation', 'config-workflow-budget-tokens', 'increment'],
    ['generation', 'config-workflow-budget-time', 'increment'],
    ['generation', 'config-context-enabled', 'toggle'],
    ['generation', 'config-context-trigger', 'increment'],
    ['generation', 'config-context-target', 'increment'],
    ['generation', 'config-context-role', 'append-synthetic'],
    ['generation', 'config-llm-input-format', 'toggle-format'],
    ['generation', 'config-json-pretty', 'toggle'],
    ['generation', 'config-json-indent', 'toggle-indent'],
    ['generation', 'config-workflow-max-roles', 'increment'],
  ];
  let waitPhase = 'initial';
  const waitFor = (predicate) => waitForState(predicate, {
    message: 'Synthetic settings operation did not complete. [' + waitPhase + ']',
  });
  const readPath = (config, path) => path.split('.').reduce((value, key) => value?.[key], config);
  const equal = (left, right) => JSON.stringify(left) === JSON.stringify(right);
  const draftAction = (control, index = 0) => {
    const group = control.dataset.settingsDraftGroup;
    if (!group) return;
    const row = [...document.querySelectorAll('.settings-draft-actions')].find(item => item.dataset.settingsDraftGroup === group);
    row?.querySelectorAll('button')[index]?.click();
  };
  const draftStatus = control => [...document.querySelectorAll('.settings-draft-actions')]
    .find(item => item.dataset.settingsDraftGroup === control.dataset.settingsDraftGroup)?.querySelector('[role="status"]');
  const saveDraft = async control => {
    draftAction(control);
    if (!control.dataset.settingsDraftGroup) return;
    await waitFor(() => ![...document.querySelectorAll('.settings-draft-actions')]
      .find(item => item.dataset.settingsDraftGroup === control.dataset.settingsDraftGroup)?.dataset.busy);
  };
  const controlValue = (control) => control.type === 'checkbox' ? control.checked
    : control.getAttribute('data-config-format') === 'json' ? JSON.parse(control.value)
    : control.type === 'number' ? Number(control.value) : control.value;
  const writeControl = (control, value) => {
    if (['config-interface-language', 'config-user-output-language'].includes(control.id)) {
      const input = document.getElementById(control.id + '-search');
      const option = [...control.options].find((item) => item.value === value);
      if (!input || !option) throw new Error('Synthetic language choice is unavailable.');
      input.value = option.textContent.trim();
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new Event('change', { bubbles: true }));
      return;
    }
    if (control.type === 'checkbox') control.checked = value;
    else if (control.getAttribute('data-config-format') === 'json') control.value = JSON.stringify(value, null, 2);
    else control.value = String(value);
    control.dispatchEvent(new Event('input', { bubbles: true }));
    control.dispatchEvent(new Event('change', { bubbles: true }));
  };
  const results = [];
  const opened = new Set();
  let resetCancelledUnchanged = false;
  let apiTypeRejected = false;
  let directChangeNoDialog = false, directChangeSaved = false, directChangeRestored = false;
  let modelStorageVerified = false;
  let navigationDraftVerified = false;
  const settingsPanel = document.querySelector('#settings-panel');
  const settingsWasHidden = settingsPanel.hidden;
  if (settingsWasHidden) document.querySelector('#settings-view-toggle').click();
  try {
    const initialConfiguration = await window.ataraxia.configuration.get();
    document.querySelector('#settings-tab-application')?.click();
    const storageControl = document.querySelector('#config-model-storage-directory');
    const originalStorage = initialConfiguration.model_storage_directory ?? '';
    document.querySelector('#model-storage-choose').click();
    await waitFor(() => Boolean(storageControl.value) && storageControl.value !== originalStorage);
    await saveDraft(storageControl);
    await waitFor(async () => (await window.ataraxia.configuration.get()).model_storage_directory === storageControl.value);
    const selectedStorage = (await window.ataraxia.configuration.get()).model_storage_directory;
    writeControl(storageControl, originalStorage);
    await saveDraft(storageControl);
    await waitFor(async () => !storageControl.disabled
      && (await window.ataraxia.configuration.get()).model_storage_directory === originalStorage);
    modelStorageVerified = Boolean(selectedStorage) && storageControl.value === originalStorage
      && Boolean(document.querySelector('#config-file-location')?.textContent);
    const reviewDialog = document.querySelector('#settings-change-review');
    const control = document.querySelector('#config-project-name');
    const original = initialConfiguration.project_name;
    const candidate = original === 'SyntheticReviewProject' ? 'SyntheticReviewProject2' : 'SyntheticReviewProject';
    window.__ataraxiaGuiSmokeManualSettingsReview = true;
    let openedReview = false;
    const observer = typeof MutationObserver === 'undefined' ? null : new MutationObserver(() => {
      if (reviewDialog.open) openedReview = true;
    });
    observer?.observe(reviewDialog, { attributes: true, attributeFilter: ['open'] });
    try {
      document.querySelector('#settings-tab-application')?.click();
      waitPhase = 'direct-save';
      writeControl(control, candidate);
      await saveDraft(control);
      await waitFor(async () => !control.disabled && (await window.ataraxia.configuration.get()).project_name === candidate);
      directChangeSaved = true;
      waitPhase = 'direct-restore';
      writeControl(control, original);
      await saveDraft(control);
      await waitFor(async () => !control.disabled && (await window.ataraxia.configuration.get()).project_name === original);
      directChangeRestored = control.value === original;
      directChangeNoDialog = !openedReview && !reviewDialog.open;
    } finally {
      observer?.disconnect();
      if (reviewDialog.open) reviewDialog.querySelector('[data-settings-review="cancel"]').click();
      window.__ataraxiaGuiSmokeManualSettingsReview = false;
    }
    const unsaved = document.querySelector('#settings-unsaved-dialog');
    const appTab = document.querySelector('#settings-tab-application');
    const displayTab = document.querySelector('#settings-tab-display');
    const closeUnsaved = async action => {
      const closed = new Promise(resolve => unsaved.addEventListener('close', resolve, { once: true }));
      document.querySelector('#settings-unsaved-' + action).click();
      await closed;
    };
    waitPhase = 'navigation-cancel';
    writeControl(control, candidate);
    displayTab.click();
    await waitFor(() => unsaved.open);
    await closeUnsaved('cancel');
    await waitFor(() => !unsaved.open && appTab.getAttribute('aria-selected') === 'true');
    const cancelled = control.value === candidate && (await window.ataraxia.configuration.get()).project_name === original;
    waitPhase = 'navigation-discard';
    displayTab.click();
    await waitFor(() => unsaved.open);
    await closeUnsaved('discard');
    await waitFor(() => !unsaved.open && displayTab.getAttribute('aria-selected') === 'true');
    const discarded = control.value === original;
    waitPhase = 'navigation-save';
    appTab.click();
    writeControl(control, candidate);
    displayTab.click();
    await waitFor(() => unsaved.open);
    await closeUnsaved('save');
    await waitFor(async () => !unsaved.open && displayTab.getAttribute('aria-selected') === 'true'
      && (await window.ataraxia.configuration.get()).project_name === candidate);
    appTab.click();
    writeControl(control, original);
    await saveDraft(control);
    navigationDraftVerified = cancelled && discarded && (await window.ataraxia.configuration.get()).project_name === original;
    for (const [tab, id, change] of fields) {
      document.querySelector('#settings-tab-' + tab)?.click();
      const control = document.getElementById(id);
      if (!control?.matches('[data-config-path]')) throw new Error('Synthetic settings control is missing: ' + id);
      const subpage = control.closest('[data-settings-subpage]')?.dataset.settingsSubpage;
      if (subpage) document.querySelector('[data-settings-subpage-button="' + subpage + '"]')?.click();
      const disclosures = [];
      for (let parent = control.parentElement; parent; parent = parent.parentElement) {
        if (parent.tagName === 'DETAILS') disclosures.unshift(parent);
      }
      for (const disclosure of disclosures) {
        if (!disclosure.open) { disclosure.querySelector(':scope > summary').click(); opened.add(disclosure); }
      }
      const visibleControl = change === 'toggle-language' ? document.getElementById(id + '-search') : control;
      if (!visibleControl?.getClientRects().length || visibleControl.disabled || control.disabled) {
        throw new Error('Synthetic settings control is unavailable: ' + id);
      }
      const path = control.dataset.configPath;
      const original = readPath(initialConfiguration, path);
      const candidate = change === 'toggle' ? !original
        : change === 'toggle-language' ? (original === 'Japanese' ? 'English' : 'Japanese')
        : change === 'toggle-format' ? (original === 'json' ? 'markdown' : 'json')
        : change === 'toggle-indent' ? (original === 8 ? 7 : original + 1)
        : change === 'increment' ? original + 1
        : change === 'step' ? original + Number(control.step) <= Number(control.max)
          ? original + Number(control.step) : original - Number(control.step)
        : change === 'append-synthetic' ? String(original) + '.synthetic-smoke'
        : original === change ? change + '2' : change;
      let saved = false;
      let restored = false;
      let rejected = null;
      try {
        waitPhase = 'field-save-' + fields.findIndex((field) => field[1] === id);
        writeControl(control, candidate);
        await saveDraft(control);
        await waitFor(async () => !control.disabled && equal(readPath(await window.ataraxia.configuration.get(), path), candidate));
        saved = true;
      } finally {
        if (control.disabled) await waitFor(() => !control.disabled);
        const current = saved ? candidate : readPath(await window.ataraxia.configuration.get(), path);
        if (!equal(current, original) || !equal(controlValue(control), original)) {
          waitPhase = 'field-restore-' + fields.findIndex((field) => field[1] === id);
          writeControl(control, original);
          await saveDraft(control);
          await waitFor(async () => !control.disabled && equal(readPath(await window.ataraxia.configuration.get(), path), original));
        }
        restored = equal(controlValue(control), original);
      }
      if (id === 'config-project-name' || id === 'config-resources-user') {
        waitPhase = 'invalid-identifier-' + fields.findIndex((field) => field[1] === id);
        const beforeInvalid = await window.ataraxia.configuration.get();
        control.value = '../synthetic';
        control.dispatchEvent(new Event('change', { bubbles: true }));
        const beforeStatus = draftStatus(control)?.textContent;
        draftAction(control);
        await waitFor(() => draftStatus(control)?.textContent !== beforeStatus);
        const invalidIdentifierRejected = equal(await window.ataraxia.configuration.get(), beforeInvalid);
        draftAction(control, 1);
        rejected = invalidIdentifierRejected;
      }
      if (id === 'config-json-indent' || id === 'config-stream-interval' || id === 'config-stream-fade-duration') {
        waitPhase = 'invalid-indent';
        const beforeInvalid = await window.ataraxia.configuration.get();
        try {
          writeControl(control, id === 'config-json-indent' ? 9 : id === 'config-stream-interval' ? 11 : 51);
          draftAction(control);
          const afterInvalid = await window.ataraxia.configuration.get();
          rejected = JSON.stringify(beforeInvalid) === JSON.stringify(afterInvalid)
            && !control.validity.valid;
          draftAction(control, 1);
        } finally {
          if (controlValue(control) !== original) {
            if (control.disabled) await waitFor(() => !control.disabled);
            writeControl(control, original);
            await saveDraft(control);
            await waitFor(() => !control.disabled);
          }
        }
      }
      results.push({ id, saved, restored, rejected });
    }
    document.querySelector('#settings-tab-application')?.click();
    const resetOpen = document.querySelector('#config-reset-open');
    const resetDialog = document.querySelector('#config-reset-dialog');
    const resetCancel = document.querySelector('#config-reset-cancel');
    if (!resetOpen || !resetDialog || !resetCancel) throw new Error('設定初期化の操作がありません。');
    const resetDisclosure = resetOpen.closest('details');
    if (resetDisclosure && !resetDisclosure.open) {
      resetDisclosure.querySelector(':scope > summary').click();
      opened.add(resetDisclosure);
    }
    const beforeReset = await window.ataraxia.configuration.get();
    waitPhase = 'reset';
    resetOpen.click();
    const resetOpened = resetDialog.open && document.activeElement === resetCancel;
    try {
      resetCancel.click();
      await waitFor(() => !resetDialog.open);
      resetCancelledUnchanged = resetOpened && equal(await window.ataraxia.configuration.get(), beforeReset);
    } finally {
      if (resetDialog.open) resetCancel.click();
    }
    document.querySelector('#settings-tab-model-connection')?.click();
    document.querySelector('[data-settings-subpage-button="connection"]')?.click();
    const apiType = document.querySelector('#model-profile-protocol');
    if (!apiType || !apiType.getClientRects().length) throw new Error('API方式の設定がありません。');
    const beforeApiType = await window.ataraxia.configuration.get();
    waitPhase = 'api';
    let rejected = false;
    try { await window.ataraxia.configuration.set('api_type', 'invalid-synthetic-api'); }
    catch { rejected = true; }
    apiTypeRejected = rejected && equal(await window.ataraxia.configuration.get(), beforeApiType);
    // 有効なKoboldCpp設定の保存は再起動を伴うため、この画面では拒否経路を操作する。
    document.querySelector('[data-settings-subpage-button="runtime"]')?.click();
    const parameters = document.getElementById('koboldcpp-startup-parameters');
    if (!parameters || parameters.getAttribute('data-config-format') !== 'json') throw new Error('Synthetic JSON setting is missing.');
    for (let parent = parameters.parentElement; parent; parent = parent.parentElement) {
      if (parent.tagName === 'DETAILS' && !parent.open) {
        parent.querySelector(':scope > summary').click();
        opened.add(parent);
      }
    }
    const beforeInvalid = await window.ataraxia.configuration.get();
    const originalParameters = beforeInvalid.koboldcpp.startup_parameters;
    const rejectText = async (text) => {
      waitPhase = 'parameters';
      parameters.value = text;
      parameters.dispatchEvent(new Event('input', { bubbles: true }));
      await saveDraft(parameters);
      const rejected = parameters.value === text && equal(await window.ataraxia.configuration.get(), beforeInvalid);
      draftAction(parameters, 1);
      await waitFor(() => parameters.value === JSON.stringify(originalParameters, null, 2));
      return rejected;
    };
    const invalidJsonRejected = await rejectText('{');
    const managedArgumentRejected = await rejectText(JSON.stringify([{ name: 'model', value: 'synthetic' }]));
    results.push({ id: parameters.id, saved: false, restored: parameters.value === JSON.stringify(originalParameters, null, 2),
      rejected: invalidJsonRejected && managedArgumentRejected, rejectionOnly: true });
  } finally {
    for (const disclosure of opened) if (disclosure.open) disclosure.querySelector(':scope > summary').click();
    document.querySelector('#settings-tab-display')?.click();
    if (settingsWasHidden && !settingsPanel.hidden) document.querySelector('#settings-close').click();
  }
  return { fields: results, resetCancelledUnchanged, apiTypeRejected, directChangeNoDialog, directChangeSaved, directChangeRestored, modelStorageVerified, navigationDraftVerified,
    passed: navigationDraftVerified && modelStorageVerified && directChangeNoDialog && directChangeSaved && directChangeRestored
    && resetCancelledUnchanged && apiTypeRejected && results.length === fields.length + 1
    && results.every((result) => (result.saved || result.rejectionOnly) && result.restored && result.rejected !== false) };
}

export async function inspectRecentSessionLimit(waitForState) {
  const waitFor = (predicate) => waitForState(predicate, {
    message: 'Recent session display did not reach the expected state.',
  });
  const toggle = document.querySelector('#settings-view-toggle');
  const close = document.querySelector('#settings-close');
  const input = document.querySelector('#gui-recent-sessions-max');
  const list = document.querySelector('#recent-session-list');
  const details = document.querySelector('#recent-sessions-details');
  const configPath = input.dataset.configPath;
  if (configPath !== 'gui.recent_sessions_max') throw new Error('Recent session setting is not bound.');
  const original = (await window.ataraxia.configuration.get()).gui.recent_sessions_max;
  const before = await window.ataraxia.sessions.recent();
  if (!Number.isSafeInteger(original) || original <= 0 || !before.some(({ session }) => !session.pinned && !session.unread)) {
    throw new Error('Recent session smoke requires a synthetic recent session and a positive limit.');
  }
  const write = (value) => {
    input.value = String(value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  };
  const action = index => [...document.querySelectorAll('.settings-draft-actions')]
    .find(row => row.dataset.settingsDraftGroup === input.dataset.settingsDraftGroup)?.querySelectorAll('button')[index]?.click();
  const openSettings = () => {
    if (document.querySelector('#settings-panel').hidden) toggle.click();
    document.querySelector('#settings-tab-display').click();
  };
  const closeSettings = async () => {
    const panel = document.querySelector('#settings-panel');
    const dialog = document.querySelector('#settings-unsaved-dialog');
    if (!panel.hidden) close.click();
    if (dialog.open) {
      const closed = new Promise(resolve => dialog.addEventListener('close', resolve, { once: true }));
      document.querySelector('#settings-unsaved-discard').click();
      await closed;
    }
    if (!panel.hidden) close.click();
    await waitFor(() => panel.hidden && !dialog.open);
  };
  const expected = before.filter(({ session }) => session.pinned || session.unread)
    .map((entry) => [entry.projectName, entry.session.id]);
  let limited = false;
  let rejected = false;
  let restored = false;
  try {
    openSettings();
    const disclosure = input.closest('details');
    if (disclosure && !disclosure.open) disclosure.querySelector(':scope > summary').click();
    write(0);
    action(0);
    await waitFor(async () => !input.disabled && (await window.ataraxia.configuration.get()).gui.recent_sessions_max === 0
      && JSON.stringify((await window.ataraxia.sessions.recent()).map((entry) => [entry.projectName, entry.session.id])) === JSON.stringify(expected)
      && list.children.length === expected.length && details.hidden === (expected.length === 0));
    write(101);
    action(0);
    await waitFor(() => !input.validity.valid);
    rejected = (await window.ataraxia.configuration.get()).gui.recent_sessions_max === 0
      && list.children.length === expected.length;
    action(1);
    await closeSettings();
    limited = !document.querySelector('#secondary-view').hidden && details.hidden === (expected.length === 0);
  } finally {
    openSettings();
    if (input.disabled) await waitFor(() => !input.disabled);
    if (Number(input.value) !== original || (await window.ataraxia.configuration.get()).gui.recent_sessions_max !== original) {
      write(original);
      action(0);
      await waitFor(async () => !input.disabled && (await window.ataraxia.configuration.get()).gui.recent_sessions_max === original
        && list.children.length === before.length && !details.hidden);
    }
    await closeSettings();
    const after = await window.ataraxia.sessions.recent();
    restored = JSON.stringify(after.map((entry) => [entry.projectName, entry.session.id]))
      === JSON.stringify(before.map((entry) => [entry.projectName, entry.session.id]))
      && !document.querySelector('#secondary-view').hidden && !details.hidden;
  }
  return { limited, rejected, restored, passed: limited && rejected && restored };
}

export async function inspectInitialSetup(waitForDom) {
  const panel = document.querySelector('#settings-panel'), wasOpen = !panel.hidden;
  const previousTab = document.querySelector('#settings-navigation [role="tab"][aria-selected="true"]');
  const preview = document.querySelector('#initial-setup-preview'), start = document.querySelector('#initial-setup-start');
  const details = document.querySelector('#initial-setup-details'), table = document.querySelector('#initial-setup-features table');
  let tableVisible = false, featureReview = false, reviewed = false, invalidated = false, stableProgressColumns = false, previousStatesRetained = false;
  const changed = [];
  try {
    if (!wasOpen) document.querySelector('#settings-view-toggle').click();
    document.querySelector('#settings-tab-features').click();
    await waitForDom(() => Boolean(table.querySelector('tbody tr[data-kind="asset"] input:not(:disabled)')
      && !start.disabled), { timeoutMs: 10000 });
    const knownStates = [...table.querySelectorAll('.setup-feature-state')]
      .filter(state => state.dataset.state && state.dataset.state !== 'checking');
    const refresh = document.querySelector('#initial-setup-refresh');
    refresh.click();
    previousStatesRetained = knownStates.length > 0 && knownStates.every(state => state.dataset.state !== 'checking');
    await waitForDom(() => !refresh.disabled && !start.disabled, { timeoutMs: 10000 });
    if (!previousStatesRetained) throw new Error('再確認中に機能追加の前回結果が失われました。');
    const rows = [...table.querySelectorAll('tbody tr')];
    tableVisible = table.getBoundingClientRect().height > 0 && table.querySelectorAll('thead th').length === 5
      && rows.every(r => r.cells.length === 5 && !r.querySelector('[rowspan]')) && !table.querySelector('details, summary');
    const amount = table.querySelector('.setup-feature-amount');
    if (amount) {
      const hidden = amount.hidden, original = amount.textContent;
      const headers = [...table.querySelectorAll('thead th')];
      try {
        amount.hidden = false;
        const samples = ['  9%    9.00 / 700.00 MB', ' 10%   70.00 / 700.00 MB', '100%  700.00 / 700.00 MB'];
        const widths = samples.map(value => {
          amount.textContent = value;
          return headers.map(cell => cell.getBoundingClientRect().width);
        });
        stableProgressColumns = widths.every(sample => sample.every((width, index) => Math.abs(width - widths[0][index]) < 0.5));
      } finally { amount.hidden = hidden; amount.textContent = original; }
    }
    const choose = row => { const i = row?.querySelector('input'); if (i && !i.disabled && !i.checked) { i.click(); changed.push(i); } };
    choose(rows.find(r => r.dataset.kind === 'asset' && !r.querySelector('input').disabled));
    preview.click(); await waitForDom(() => Boolean(details.textContent), { timeoutMs: 5000 });
    featureReview = Boolean(details.textContent);
    choose(rows.find(r => r.dataset.kind === 'connection')); choose(rows.find(r => r.dataset.kind === 'model'));
    preview.click(); await waitForDom(() => Boolean(details.textContent), { timeoutMs: 5000 });
    reviewed = !start.disabled;
    for (const i of changed) if (i.checked) i.click();
    invalidated = !start.disabled && !details.textContent;
  } finally {
    for (const i of changed) if (i.checked) i.click();
    if (wasOpen) previousTab?.click(); else document.querySelector('#settings-close').click();
  }
  return { reviewed, invalidated, featureReview, tableVisible, stableProgressColumns, previousStatesRetained,
    passed: reviewed && invalidated && featureReview && tableVisible && stableProgressColumns && previousStatesRetained };
}
