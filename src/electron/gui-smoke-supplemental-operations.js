// 設定の保存と復元を確認してから次の操作へ進む。
export async function inspectPromptInspectionToggle(control = document.querySelector('#prompt-inspection-enabled')) {
  if (!control || control.disabled) throw new Error('Prompt inspection setting is unavailable.');
  const initial = control.checked;
  const waitForValue = async (value) => {
    const deadline = Date.now() + 5000;
    while (Date.now() < deadline) {
      if (!control.disabled && control.checked === value
          && (await window.ataraxia.configuration.get()).gui.prompt_inspection === value) return;
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
    throw new Error('Prompt inspection setting did not reach the expected value.');
  };
  try {
    window.__ataraxiaGuiSmokeSetChecked('#prompt-inspection-enabled', !initial);
    await waitForValue(!initial);
  } finally {
    const deadline = Date.now() + 5000;
    while (control.disabled && Date.now() < deadline) await new Promise((resolve) => setTimeout(resolve, 10));
    if (control.disabled) throw new Error('Prompt inspection setting is still saving.');
    if (control.checked !== initial) window.__ataraxiaGuiSmokeSetChecked('#prompt-inspection-enabled', initial);
    await waitForValue(initial);
  }
  return true;
}

// Runs inside the renderer with synthetic smoke data only.
export async function inspectGuiSupplementalOperations(referenceName = 'reference-smoke.md', expectedContinuationAvailable = true,
  inspectToggle = inspectPromptInspectionToggle) {
  const find = (selector) => {
    const element = document.querySelector(selector);
    if (!element) throw new Error('Missing smoke control: ' + selector);
    return element;
  };
  const waitFor = async (predicate, name) => {
    const deadline = Date.now() + 5000;
    while (Date.now() < deadline) {
      if (predicate()) return;
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    throw new Error('Supplemental smoke timed out: ' + name);
  };
  const input = find('#conversation-request');
  const draft = input.value;
  const focus = document.activeElement;
  const hash = location.hash;
  const recent = find('#recent-sessions-details');
  const recentOpen = recent.open;
  const results = {};
  const click = (selector) => {
    const element = find(selector);
    if (element.disabled) throw new Error('Disabled smoke control: ' + selector);
    element.click();
    return element;
  };
  const setDraft = (value) => {
    input.value = value;
    input.dispatchEvent(new Event('input', { bubbles: true }));
  };
  try {
    click('#skip-navigation-link');
    results.skipNavigation = document.activeElement === find('#primary-view');
    history.replaceState(null, '', location.pathname + location.search + hash);
    click('#recent-sessions-details > summary');
    results.recentExpanded = recent.open !== recentOpen;
    click('#recent-sessions-details > summary');
    click('#emoji-picker-open');
    results.emojiOpened = find('#emoji-picker-dialog').open;
    click('#emoji-picker-close');
    results.emojiClosed = !find('#emoji-picker-dialog').open;
    results.inspectionToggled = await inspectToggle();
    const continuation = find('#continue-reporter');
    await waitFor(() => continuation.disabled === !expectedContinuationAvailable, 'continuation initial availability');
    const availabilityMatches = continuation.disabled === !expectedContinuationAvailable;
    setDraft('Synthetic unsent draft');
    const disabledWithDraft = continuation.disabled;
    setDraft('');
    await waitFor(() => continuation.disabled === !expectedContinuationAvailable, 'continuation availability');
    window.__ataraxiaGuiSmokeMarkInspected(continuation, 'continuation-availability',
      availabilityMatches && disabledWithDraft && continuation.disabled === !expectedContinuationAvailable);
    results.continuationAvailability = true;
    click('#conversation-attachment-pick');
    await waitFor(() => find('#workspace-reference-list').textContent.includes(referenceName), 'reference');
    results.referenceSelected = true;
    await waitFor(() => find('#workspace-media-attachment-list').textContent.includes('media-smoke.png'), 'image');
    results.imageSelected = true;
    await waitFor(() => find('#workspace-media-attachment-list').textContent.includes('media-smoke.wav'), 'audio');
    results.audioSelected = true;
    click('#personal-memory-insert');
    await waitFor(() => find('#personal-memory-insert-dialog').open, 'memory dialog');
    click('#personal-memory-insert-cancel');
    results.memoryCancelled = !find('#personal-memory-insert-dialog').open;
  } finally {
    if (find('#emoji-picker-dialog').open) click('#emoji-picker-close');
    if (find('#personal-memory-insert-dialog').open) click('#personal-memory-insert-cancel');
    for (const selector of ['#workspace-reference-list [data-remove-reference-path]',
      '#workspace-media-attachment-list [data-remove-workspace-media-path]']) {
      for (const button of [...document.querySelectorAll(selector)]) button.click();
    }
    if (recent.open !== recentOpen) recent.querySelector('summary').click();
    setDraft(draft);
    history.replaceState(null, '', location.pathname + location.search + hash);
    focus?.focus();
  }
  if (!Object.values(results).every(Boolean)) throw new Error('Supplemental smoke failed: ' + JSON.stringify(results));
  return results;
}

// 表示版と非表示版で同じタブ選択・開閉・復元を検証する。
export async function inspectGuiSettingsNavigation() {
  const panel = document.querySelector('#settings-panel');
  const toggle = document.querySelector('#settings-view-toggle');
  const close = document.querySelector('#settings-close');
  const originalTab = document.querySelector('#settings-tab-list [aria-selected="true"]');
  if (!panel || !toggle || !close || !originalTab) throw new Error('Settings navigation is unavailable.');
  const wasHidden = panel.hidden;
  const focus = document.activeElement;
  const pages = [];
  let modelConnectionFields;
  let resetCancelledWithoutChanges = false;
  let generationDisclosureOperated = false;
  const waitFor = async (predicate, description) => {
    const deadline = Date.now() + 8000;
    while (Date.now() < deadline) {
      if (await predicate()) return;
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    throw new Error('Settings navigation smoke timed out: ' + description);
  };
  try {
    if (wasHidden) toggle.click();
    for (const tab of document.querySelectorAll('#settings-tab-list [data-settings-page]')) {
      const page = tab.dataset.settingsPage;
      tab.click();
      const content = document.querySelector('#settings-page-' + page);
      const details = content?.querySelector('details');
      const summary = details?.querySelector(':scope > summary');
      let disclosure = false;
      if (summary && details) {
        const initial = details.open;
        try {
          summary.click();
          const toggled = details.open !== initial;
          summary.click();
          disclosure = toggled && details.open === initial;
        } finally {
          if (details.open !== initial) summary.click();
        }
      }
      pages.push({ page, selected: tab.getAttribute('aria-selected') === 'true',
        exclusive: document.querySelectorAll('#settings-tab-list [aria-selected="true"]').length === 1,
        visible: Boolean(content && !content.hidden && content.checkVisibility({ checkVisibilityCSS: true })),
        disclosure });
      if (page === 'application') {
        const details = content.querySelector('#application-paths-details');
        const wasOpen = details.open;
        const before = await window.ataraxia.configuration.get();
        const dialog = document.querySelector('#config-reset-dialog');
        try {
          if (!wasOpen) details.querySelector(':scope > summary').click();
          content.querySelector('#config-reset-open').click();
          const openedWithCancelFocused = dialog.open && dialog.matches(':modal')
            && document.activeElement === document.querySelector('#config-reset-cancel');
          document.querySelector('#config-reset-cancel').click();
          const after = await window.ataraxia.configuration.get();
          resetCancelledWithoutChanges = openedWithCancelFocused && !dialog.open
            && JSON.stringify(before) === JSON.stringify(after);
        } finally {
          if (dialog.open) document.querySelector('#config-reset-cancel').click();
          if (details.open !== wasOpen) details.querySelector(':scope > summary').click();
        }
      }
      if (page === 'generation') {
        const details = content.querySelector('#model-generation-settings-details');
        const summary = details?.querySelector(':scope > summary');
        if (details && summary) {
          const wasOpen = details.open;
          try {
            summary.click();
            const toggled = details.open !== wasOpen;
            summary.click();
            generationDisclosureOperated = toggled && details.open === wasOpen;
          } finally { if (details.open !== wasOpen) summary.click(); }
        }
      }
      if (page === 'model-connection') {
        const fields = ['koboldcpp-install-directory', 'koboldcpp-executable', 'koboldcpp-release-tag', 'koboldcpp-sha256'];
        const edited = fields.map((id) => {
          const field = content?.querySelector('#' + id);
          if (!field || field.disabled || field.readOnly) return false;
          const disclosures = [];
          for (let parent = field.parentElement; parent && parent !== content; parent = parent.parentElement) {
            if (parent instanceof HTMLDetailsElement) disclosures.push([parent, parent.open]);
          }
          const original = field.value;
          const probe = 'synthetic-smoke-' + id;
          try {
            for (const [details] of [...disclosures].reverse()) details.open = true;
            field.value = probe;
            field.dispatchEvent(new Event('input', { bubbles: true }));
            return field.checkVisibility({ checkVisibilityCSS: true }) && field.value === probe;
          } finally {
            field.value = original;
            field.dispatchEvent(new Event('input', { bubbles: true }));
            for (const [details, open] of disclosures) details.open = open;
          }
        });
        const save = content?.querySelector('#model-settings-save-connection');
        const associated = save?.type === 'submit' && save.form === document.querySelector('#model-settings-form');
        let savedUnchanged = false;
        if (associated && edited.every(Boolean)) {
          await waitFor(() => !save.disabled, 'connection save available');
          const before = await window.ataraxia.models.getSettings();
          let submitted = false;
          const recordSubmit = (event) => { if (event.submitter === save) submitted = true; };
          save.form.addEventListener('submit', recordSubmit);
          try {
            save.click();
            await waitFor(() => submitted && !save.disabled, 'connection save');
            const status = document.querySelector('#model-settings-status').textContent;
            const after = await window.ataraxia.models.getSettings();
            savedUnchanged = ['モデル設定を保存しました。次の生成から適用されます。', 'Model settings saved. They apply to the next generation.'].includes(status)
              && JSON.stringify(before) === JSON.stringify(after);
          } finally { save.form.removeEventListener('submit', recordSubmit); }
        }
        modelConnectionFields = { editedAndRestored: edited.every(Boolean),
          saveFormAssociated: associated, savedUnchanged };
      }
    }
  } finally {
    originalTab.click();
    if (wasHidden && !panel.hidden) close.click();
    focus?.focus();
  }
  return { pages, modelConnectionFields, resetCancelledWithoutChanges, generationDisclosureOperated, restored: originalTab.getAttribute('aria-selected') === 'true', closed: panel.hidden === wasHidden };
}

export function assessGuiSettingsNavigation(result) {
  const expected = ['display', 'application', 'model-connection', 'generation', 'mcp', 'command-policy', 'openapi', 'web-search'];
  return result?.restored === true && result.closed === true && result.resetCancelledWithoutChanges === true
    && result.generationDisclosureOperated === true
    && result.modelConnectionFields?.editedAndRestored === true && result.modelConnectionFields.saveFormAssociated === true
    && result.modelConnectionFields.savedUnchanged === true
    && Array.isArray(result.pages)
    && result.pages.length === expected.length && result.pages.every((entry, index) =>
      entry.page === expected[index] && ['selected', 'exclusive', 'visible', 'disclosure'].every((key) => entry[key] === true));
}
