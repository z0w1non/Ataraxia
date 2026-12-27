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
  let reviewValues = false, reviewDefaultSelected = false, reviewCancelPreserved = false, reviewScopeShown = false;
  try {
    const initialConfiguration = await window.ataraxia.configuration.get();
    const reviewDialog = document.querySelector('#settings-change-review');
    const reviewControl = document.querySelector('#config-project-name');
    const reviewOriginal = initialConfiguration.project_name;
    const reviewDefault = await window.ataraxia.configuration.getDefault('project_name');
    window.__ataraxiaGuiSmokeManualSettingsReview = true;
    try {
      document.querySelector('#settings-tab-application')?.click();
      writeControl(reviewControl, 'SyntheticReviewProject');
      waitPhase = 'review-open';
      await waitFor(() => reviewDialog.open);
      reviewValues = reviewDialog.querySelector('[data-settings-review="current"]').textContent === reviewOriginal
        && reviewDialog.querySelector('[data-settings-review="next"]').textContent === 'SyntheticReviewProject'
        && reviewDialog.querySelector('[data-settings-review="default"]').textContent === reviewDefault;
      reviewScopeShown = Boolean(reviewDialog.querySelector('[data-settings-review="scope"]').textContent.trim());
      if (!reviewValues || !reviewScopeShown) {
        throw new Error('設定確認の値が一致しません。');
      }
      reviewDialog.querySelector('[data-settings-review="reset"]').click();
      reviewDefaultSelected = reviewDialog.querySelector('[data-settings-review="next"]').textContent === reviewDefault;
      if (!reviewDefaultSelected) {
        throw new Error('初期値の選択が反映されません。');
      }
      reviewDialog.querySelector('[data-settings-review="cancel"]').click();
      waitPhase = 'review-cancel';
      await waitFor(() => !reviewControl.disabled && reviewControl.value === reviewOriginal);
      reviewCancelPreserved = equal(await window.ataraxia.configuration.get(), initialConfiguration);
      if (!reviewCancelPreserved) throw new Error('取消後に設定が変わりました。');
    } finally {
      if (reviewDialog.open) reviewDialog.querySelector('[data-settings-review="cancel"]').click();
      window.__ataraxiaGuiSmokeManualSettingsReview = false;
    }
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
        await waitFor(async () => !control.disabled && equal(readPath(await window.ataraxia.configuration.get(), path), candidate));
        saved = true;
      } finally {
        if (control.disabled) await waitFor(() => !control.disabled);
        const current = saved ? candidate : readPath(await window.ataraxia.configuration.get(), path);
        if (!equal(current, original) || !equal(controlValue(control), original)) {
          waitPhase = 'field-restore-' + fields.findIndex((field) => field[1] === id);
          writeControl(control, original);
          await waitFor(async () => !control.disabled && equal(readPath(await window.ataraxia.configuration.get(), path), original));
        }
        restored = equal(controlValue(control), original);
      }
      if (id === 'config-project-name' || id === 'config-resources-user') {
        waitPhase = 'invalid-identifier-' + fields.findIndex((field) => field[1] === id);
        const beforeInvalid = await window.ataraxia.configuration.get();
        control.value = '../synthetic';
        control.dispatchEvent(new Event('change', { bubbles: true }));
        await waitFor(() => !control.disabled && control.value === original
          && Boolean(document.querySelector('#application-config-status')?.textContent.trim()));
        const invalidIdentifierRejected = equal(await window.ataraxia.configuration.get(), beforeInvalid);
        rejected = invalidIdentifierRejected;
      }
      if (id === 'config-json-indent' || id === 'config-stream-interval' || id === 'config-stream-fade-duration') {
        waitPhase = 'invalid-indent';
        const beforeInvalid = await window.ataraxia.configuration.get();
        try {
          writeControl(control, id === 'config-json-indent' ? 9 : id === 'config-stream-interval' ? 11 : 51);
          await waitFor(() => !control.disabled && controlValue(control) === original
            && Boolean(document.querySelector('#application-config-status')?.textContent.trim()));
          const afterInvalid = await window.ataraxia.configuration.get();
          const status = document.querySelector('#application-config-status');
          const toast = document.querySelector('#operation-toast-container');
          rejected = JSON.stringify(beforeInvalid) === JSON.stringify(afterInvalid)
            && Boolean(status?.textContent.trim()) && Boolean(toast && !toast.hidden);
        } finally {
          if (controlValue(control) !== original) {
            if (control.disabled) await waitFor(() => !control.disabled);
            writeControl(control, original);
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
    const apiType = document.querySelector('#config-api-type');
    if (!apiType || !apiType.getClientRects().length) throw new Error('API方式の設定がありません。');
    const beforeApiType = await window.ataraxia.configuration.get();
    try {
      waitPhase = 'api';
      writeControl(apiType, 'invalid-synthetic-api');
      await waitFor(() => !apiType.disabled && apiType.value === beforeApiType.api_type);
      apiTypeRejected = equal(await window.ataraxia.configuration.get(), beforeApiType);
    } finally {
      if (apiType.disabled) await waitFor(() => !apiType.disabled);
      if (apiType.value !== beforeApiType.api_type) {
        writeControl(apiType, beforeApiType.api_type);
        await waitFor(() => !apiType.disabled);
      }
    }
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
      document.getElementById('startup-parameter-save').click();
      await waitFor(() => !parameters.disabled && parameters.value === JSON.stringify(originalParameters, null, 2)
        && Boolean(document.querySelector('#application-config-status')?.textContent.trim()));
      return equal(await window.ataraxia.configuration.get(), beforeInvalid);
    };
    const invalidJsonRejected = await rejectText('{');
    const managedArgumentRejected = await rejectText(JSON.stringify([{ name: 'model', value: 'synthetic' }]));
    results.push({ id: parameters.id, saved: false, restored: parameters.value === JSON.stringify(originalParameters, null, 2),
      rejected: invalidJsonRejected && managedArgumentRejected, rejectionOnly: true });
  } finally {
    for (const disclosure of opened) if (disclosure.open) disclosure.querySelector(':scope > summary').click();
    document.querySelector('#settings-tab-display')?.click();
  }
  const reviewSaved = results.some((result) => result.id === 'config-project-name' && result.saved && result.restored);
  return { fields: results, resetCancelledUnchanged, apiTypeRejected, reviewValues, reviewDefaultSelected,
    reviewCancelPreserved, reviewScopeShown, reviewSaved,
    passed: reviewValues && reviewDefaultSelected && reviewCancelPreserved && reviewScopeShown && reviewSaved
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
  const openSettings = () => {
    if (document.querySelector('#settings-panel').hidden) toggle.click();
    document.querySelector('#settings-tab-display').click();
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
    await waitFor(async () => !input.disabled && (await window.ataraxia.configuration.get()).gui.recent_sessions_max === 0
      && JSON.stringify((await window.ataraxia.sessions.recent()).map((entry) => [entry.projectName, entry.session.id])) === JSON.stringify(expected)
      && list.children.length === expected.length && details.hidden === (expected.length === 0));
    write(101);
    await waitFor(() => !input.disabled && Number(input.value) === 0
      && Boolean(document.querySelector('#application-config-status')?.textContent.trim()));
    rejected = (await window.ataraxia.configuration.get()).gui.recent_sessions_max === 0
      && list.children.length === expected.length;
    close.click();
    limited = !document.querySelector('#secondary-view').hidden && details.hidden === (expected.length === 0);
  } finally {
    openSettings();
    if (input.disabled) await waitFor(() => !input.disabled);
    if (Number(input.value) !== original || (await window.ataraxia.configuration.get()).gui.recent_sessions_max !== original) {
      write(original);
      await waitFor(async () => !input.disabled && (await window.ataraxia.configuration.get()).gui.recent_sessions_max === original
        && list.children.length === before.length && !details.hidden);
    }
    close.click();
    const after = await window.ataraxia.sessions.recent();
    restored = JSON.stringify(after.map((entry) => [entry.projectName, entry.session.id]))
      === JSON.stringify(before.map((entry) => [entry.projectName, entry.session.id]))
      && !document.querySelector('#secondary-view').hidden && !details.hidden;
  }
  return { limited, rejected, restored, passed: limited && rejected && restored };
}
