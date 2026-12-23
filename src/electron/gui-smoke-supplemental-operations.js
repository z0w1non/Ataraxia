import { waitForGuiDomState } from './gui-smoke-state-wait.js';

// 設定の保存と復元を確認してから次の操作へ進む。
export async function inspectFirstUseGuide() {
  const find = (name) => document.querySelector('#first-use-guide-' + name);
  const panel = find('panel');
  const focus = document.activeElement;
  const waitForConnection = () => new Promise((resolve, reject) => {
    const status = find('status');
    const observer = new MutationObserver(() => {
      if (status.dataset.connection === 'checking') return;
      observer.disconnect(); clearTimeout(timer);
      resolve(status.dataset.connection === 'connected');
    });
    const timer = setTimeout(() => { observer.disconnect(); reject(new Error('Guide connection timed out.')); }, 5000);
    observer.observe(status, { attributes: true, childList: true, subtree: true, characterData: true });
    find('check').click();
  });
  try {
    find('open').click();
    const opened = !panel.hidden && document.activeElement === find('title');
    const connected = await waitForConnection();
    find('project').click();
    const projectFocused = document.activeElement === document.querySelector('#project-list');
    find('model').click();
    const modelOpened = !document.querySelector('#settings-page-model-connection').hidden;
    document.querySelector('#settings-close').click();
    if (find('request').disabled) throw new Error('Guide requires a selected session.');
    find('request').click();
    const requestFocused = document.activeElement === document.querySelector('#conversation-request');
    find('close').click();
    return { passed: opened && connected && projectFocused && modelOpened && requestFocused && panel.hidden };
  } finally {
    if (!document.querySelector('#settings-panel').hidden) document.querySelector('#settings-close').click();
    if (!panel.hidden) find('close').click();
    if (focus?.isConnected) focus.focus();
  }
}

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
  inspectToggle = inspectPromptInspectionToggle, waitForDom = waitForGuiDomState) {
  const find = (selector) => {
    const element = document.querySelector(selector);
    if (!element) throw new Error('Missing smoke control: ' + selector);
    return element;
  };
  const waitFor = async (predicate, name) => {
    if (await waitForDom(predicate, { timeoutMs: 5000,
      attributeFilter: ['disabled', 'open', 'hidden', 'aria-disabled'] })) return;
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
export async function inspectRoleplayProfiles() {
  const api = window.ataraxia.roleplay;
  const name = 'Synthetic roleplay ' + crypto.randomUUID();
  let stage = 'settings-list';
  const wait = async (predicate) => {
    const deadline = Date.now() + 8000;
    while (Date.now() < deadline) {
      const value = await predicate();
      if (value) return value;
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    throw new Error('Roleplay UI state did not settle: ' + stage);
  };
  let owned;
  try {
    const group = await wait(() => document.querySelector('[data-roleplay-kind="character"]'));
    group.querySelector('[data-roleplay-add]').click();
    let modal = document.querySelector('dialog.roleplay-dialog[open]');
    if (!modal) throw new Error('Roleplay editor did not open.');
    modal.querySelector('[data-roleplay-name]').value = name;
    modal.querySelector('[data-roleplay-description]').value = '{{user}}';
    modal.querySelector('[data-roleplay-save]').click();
    stage = 'profile-save';
    owned = await wait(async () => (await api.list()).find((profile) => profile.kind === 'character' && profile.name === name));
    const canvas = document.createElement('canvas'); canvas.width = 80; canvas.height = 40;
    canvas.getContext('2d').fillRect(0, 0, 80, 40);
    const source = canvas.toDataURL('image/png');
    canvas.width = canvas.height = 40; canvas.getContext('2d').fillRect(0, 0, 40, 40);
    await api.save({ ...owned, icon: canvas.toDataURL('image/png'), source });
    stage = 'profile-row';
    const row = await wait(() => document.querySelector('[data-roleplay-id="' + owned.id + '"]'));
    row.querySelector('button').click();
    modal = document.querySelector('dialog.roleplay-dialog[open]');
    modal.querySelector('[data-roleplay-save]').click();
    stage = 'profile-icon';
    const refreshed = await wait(() => {
      const image = document.querySelector('[data-roleplay-id="' + owned.id + '"] img');
      return image && !image.hidden && image.getAttribute('src') && image.closest('[data-roleplay-id]');
    });
    refreshed.querySelector('button').click();
    modal = document.querySelector('dialog.roleplay-dialog[open]');
    modal.querySelector('[data-icon="edit-last"]').click();
    stage = 'crop-open';
    const crop = await wait(() => [...document.querySelectorAll('dialog.roleplay-dialog[open]')].at(-1) !== modal
      && [...document.querySelectorAll('dialog.roleplay-dialog[open]')].at(-1));
    const apply = crop.querySelector('[data-icon="save"]');
    stage = 'crop-ready';
    await wait(() => !apply.disabled);
      const cropCanvas = crop.querySelector('canvas');
      if (!cropCanvas || crop.querySelector('input[type="range"]')) throw new Error('Crop overlay is unavailable.');
      const bounds = cropCanvas.getBoundingClientRect();
      const pointer = (type, x, y) => cropCanvas.dispatchEvent(new PointerEvent(type, {
        pointerId: 1, button: 0, clientX: x, clientY: y, bubbles: true,
      }));
      pointer('pointerdown', bounds.right, bounds.bottom);
      pointer('pointermove', bounds.right - bounds.width / 4, bounds.bottom - bounds.height / 4);
      pointer('pointerup', bounds.right - bounds.width / 4, bounds.bottom - bounds.height / 4);
    apply.click();
    stage = 'crop-close';
    await wait(() => !crop.isConnected);
    modal.querySelector('[data-roleplay-description]').value = '{{char}}';
    modal.querySelector('[data-roleplay-save]').click();
    stage = 'profile-update';
    await wait(async () => (await api.list()).find((profile) => profile.id === owned.id && profile.description === '{{char}}'));
    const updated = await wait(() => document.querySelector('[data-roleplay-id="' + owned.id + '"]'));
    updated.querySelectorAll('button')[1].click();
    modal = document.querySelector('dialog.roleplay-dialog[open]');
    modal.querySelector('.dialog-actions button:last-child').click();
    stage = 'profile-remove';
    await wait(async () => !(await api.list()).some((profile) => profile.id === owned.id));
    owned = null;
    return true;
  } finally {
    if (owned && (await api.list()).some((profile) => profile.id === owned.id)) await api.remove(owned.kind, owned.id);
    document.querySelectorAll('dialog.roleplay-dialog[open]').forEach((modal) => modal.close());
  }
}

export async function inspectGuiSettingsNavigation(roleplayProbe) {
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
  let roleplayOperated;
  let searchBackgroundOpaque = false;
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
    const searchArea = document.querySelector('#settings-search-area');
    const searchBox = searchArea?.querySelector('.search-input');
    const opaque = (element) => {
      if (!element) return false;
      const color = getComputedStyle(element).backgroundColor;
      return color !== 'transparent' && !/rgba\([^)]*,\s*0(?:\.\d+)?\s*\)/u.test(color)
        && !/\/\s*0(?:\.\d+)?\s*\)/u.test(color);
    };
    searchBackgroundOpaque = opaque(searchArea) && opaque(searchBox) && getComputedStyle(searchArea).position === 'sticky';
    for (const tab of document.querySelectorAll('#settings-tab-list [data-settings-page]')) {
      const page = tab.dataset.settingsPage;
      tab.click();
      const content = document.querySelector('#settings-page-' + page);
      const details = content?.querySelector('details');
      const summary = details?.querySelector(':scope > summary');
      let disclosure = false;
      if (page === 'background') disclosure = Boolean(content?.querySelector('fieldset'));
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
      if (page === 'roleplay' && roleplayProbe) roleplayOperated = await roleplayProbe();
      if (page === 'application') {
        const details = content.querySelector('#application-paths-details');
        const wasOpen = details.open;
        const before = await window.ataraxia.configuration.get();
        const dialog = document.querySelector('#config-reset-dialog');
        try {
          if (!wasOpen) details.querySelector(':scope > summary').click();
          const openData = content.querySelector('#data-directory-open');
          const dataDirectoryOpened = Boolean(openData && openData.checkVisibility())
            && await window.ataraxia.configuration.openDataDirectory() === '';
          openData?.click();
          content.querySelector('#config-reset-open').click();
          const openedWithCancelFocused = dialog.open && dialog.matches(':modal')
            && document.activeElement === document.querySelector('#config-reset-cancel');
          document.querySelector('#config-reset-cancel').click();
          const after = await window.ataraxia.configuration.get();
          resetCancelledWithoutChanges = dataDirectoryOpened && openedWithCancelFocused && !dialog.open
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
  return { pages, modelConnectionFields, resetCancelledWithoutChanges, generationDisclosureOperated, searchBackgroundOpaque,
    ...(roleplayProbe ? { roleplayOperated } : {}), restored: originalTab.getAttribute('aria-selected') === 'true', closed: panel.hidden === wasHidden };
}

export function assessGuiSettingsNavigation(result) {
  const expected = ['display', 'background', 'roleplay', 'structured-state', 'application', 'model-connection', 'generation', 'mcp', 'command-policy', 'openapi', 'web-search'];
  return result?.restored === true && result.closed === true && result.searchBackgroundOpaque === true && result.resetCancelledWithoutChanges === true
    && result.generationDisclosureOperated === true
    && result.modelConnectionFields?.editedAndRestored === true && result.modelConnectionFields.saveFormAssociated === true
    && result.modelConnectionFields.savedUnchanged === true
    && Array.isArray(result.pages)
    && result.pages.length === expected.length && result.pages.every((entry, index) =>
      entry.page === expected[index] && ['selected', 'exclusive', 'visible', 'disclosure'].every((key) => entry[key] === true));
}
