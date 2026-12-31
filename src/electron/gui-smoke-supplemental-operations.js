import { waitForGuiDomState } from './gui-smoke-state-wait.js';

export async function inspectRelatedDirectories(projectName, sessionId) {
  const project = document.querySelector(`#project-list > li[data-project-name="${projectName}"]`);
  const session = project?.querySelector(`[data-session-actions-trigger="${sessionId}"]`);
  const fields = ['resources', 'koboldcpp'].every(kind =>
    Boolean(document.querySelector(`[data-open-related-directory="${kind}"]`)));
  const projectAction = Boolean(project?.querySelector('[data-open-project-directory]'));
  const sessionAction = Boolean(session && document.querySelector(`#session-actions-${sessionId} [data-session-menu-action="open-directory"]`));
  const before = JSON.stringify(await window.ataraxia.configuration.get());
  const opened = await Promise.all(['project', 'session'].map(kind =>
    window.ataraxia.configuration.openRelatedDirectory(kind === 'project' ? { kind, projectName } : { kind, projectName, sessionId })));
  let rejected = false;
  try { await window.ataraxia.configuration.openRelatedDirectory({ kind: 'resources', path: '../other' }); }
  catch { rejected = true; }
  return fields && projectAction && sessionAction && rejected && opened.every(item => item.status === 'opened')
    && before === JSON.stringify(await window.ataraxia.configuration.get());
}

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
    const recentSummary = recent.querySelector(':scope > summary');
    const recentWasOpen = recent.open;
    try {
      if (!recentWasOpen) recentSummary?.click();
      results.recentExpanded = Boolean(recentSummary && recent.open && recent.querySelector('#recent-session-list'));
    } finally {
      if (recent.open !== recentWasOpen) recentSummary?.click();
    }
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
    click('#media-tools-open');
    click('#media-session-gallery-open');
    await waitFor(() => !find('#settings-panel').hidden && Boolean(find('#media-gallery-session').textContent), 'conversation media');
    results.conversationMediaFiltered = !find('#media-gallery-clear-session').hidden;
    click('#media-gallery-clear-session');
    results.conversationMediaCleared = !find('#media-gallery-session').textContent && find('#media-gallery-clear-session').hidden;
    click('#settings-close');
  } finally {
    if (find('#media-tools-dialog').open) click('#media-tools-close');
    if (!find('#settings-panel').hidden) click('#settings-close');
    if (find('#emoji-picker-dialog').open) click('#emoji-picker-close');
    if (find('#personal-memory-insert-dialog').open) click('#personal-memory-insert-cancel');
    for (const selector of ['#workspace-reference-list [data-remove-reference-path]',
      '#workspace-media-attachment-list [data-remove-workspace-media-path]']) {
      for (const button of [...document.querySelectorAll(selector)]) button.click();
    }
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
  let owned, duplicate;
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
    const nameOffset = (row) => {
      const label = row.querySelector('.roleplay-profile-name');
      return label && label.getBoundingClientRect().left - row.getBoundingClientRect().left;
    };
    const withoutIcon = await wait(() => document.querySelector('[data-roleplay-id="' + owned.id + '"]'));
    const initialOffset = nameOffset(withoutIcon);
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
    if (typeof initialOffset !== 'number' || Math.abs(nameOffset(refreshed) - initialOffset) > 0.5) {
      throw new Error('Profile name alignment changed after adding an icon.');
    }
    refreshed.querySelector('button').click();
    modal = document.querySelector('dialog.roleplay-dialog[open]');
    modal.querySelector('[data-icon="image-crop"]').click();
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
    modal.querySelector('[data-roleplay-name]').value = name + ' updated';
    modal.querySelector('[data-roleplay-save]').click();
    stage = 'profile-update';
    await wait(async () => (await api.list()).find((profile) => profile.id === owned.id && profile.description === '{{char}}'));
    await wait(() => !modal.isConnected);
    const updated = await wait(() => {
      const row = document.querySelector('[data-roleplay-id="' + owned.id + '"]');
      return row?.textContent.includes(name + ' updated') && row;
    });
    const masks = ['edit-last', 'copy', 'trash'].map(icon =>
      getComputedStyle(updated.querySelector('[data-icon="' + icon + '"]'), '::before').maskImage);
    if (new Set(masks).size !== masks.length
        || !masks.every((mask, index) => mask.includes(['edit-last', 'copy', 'trash'][index] + '.svg'))) {
      throw new Error('Profile action icons must be distinct.');
    }
    stage = 'duplicate-cancel';
    updated.querySelector('[data-roleplay-duplicate]').click();
    modal = document.querySelector('dialog.roleplay-dialog[open]');
    if (!modal || modal.querySelector('[data-roleplay-description]').value !== '{{char}}') throw new Error('Duplicate draft is missing.');
    modal.querySelector('[data-icon="dialog-close"]').click();
    await wait(() => !modal.isConnected);
    if ((await api.list()).some(profile => profile.name === name + ' copy')) throw new Error('Cancelled duplicate was saved.');
    updated.querySelector('[data-roleplay-duplicate]').click();
    modal = document.querySelector('dialog.roleplay-dialog[open]');
    modal.querySelector('[data-roleplay-name]').value = name + ' copy';
    modal.querySelector('[data-roleplay-save]').click();
    stage = 'duplicate-save';
    duplicate = await wait(async () => (await api.list()).find(profile => profile.kind === 'character' && profile.name === name + ' copy'));
    if (duplicate.id === owned.id || !duplicate.has_icon || duplicate.description !== '{{char}}'
        || !(await api.iconSource('character', duplicate.id))) throw new Error('Duplicate did not preserve the profile.');
    await api.remove('character', duplicate.id);
    duplicate = null;
    (await wait(() => document.querySelector('[data-roleplay-id="' + owned.id + '"]'))).querySelectorAll('button')[1].click();
    modal = document.querySelector('dialog.roleplay-dialog[open]');
    modal.querySelector('.dialog-actions button:last-child').click();
    stage = 'profile-remove';
    await wait(async () => !(await api.list()).some((profile) => profile.id === owned.id));
    owned = null;
    return true;
  } finally {
    if (duplicate && (await api.list()).some(profile => profile.id === duplicate.id)) await api.remove(duplicate.kind, duplicate.id);
    if (owned && (await api.list()).some((profile) => profile.id === owned.id)) await api.remove(owned.kind, owned.id);
    document.querySelectorAll('dialog.roleplay-dialog[open]').forEach((modal) => modal.close());
  }
}

export async function inspectSettingsSpacing() {
  const tabs = [...document.querySelectorAll('#settings-tab-list [data-settings-page]')];
  const original = tabs.find(tab => tab.getAttribute('aria-selected') === 'true');
  const originalSubpage = document.querySelector('[data-settings-subpage-button][aria-current="page"]');
  const issues = [];
  const visible = element => Boolean(element?.checkVisibility({ checkVisibilityCSS: true }) && element.getClientRects().length);
  const frame = () => new Promise(resolve => requestAnimationFrame(resolve));
  try {
    for (const tab of tabs) {
      tab.click();
      const page = document.querySelector('[data-settings-content="' + tab.dataset.settingsPage + '"]');
      if (!page) { issues.push(tab.dataset.settingsPage); continue; }
      const subpages = [...new Set([...page.querySelectorAll('[data-settings-subpage]')].map(item => item.dataset.settingsSubpage))];
      for (const subpage of subpages.length ? subpages : [null]) {
        if (subpage) document.querySelector('[data-settings-subpage-button="' + subpage + '"]')?.click();
        await frame();
        if (tab.dataset.settingsPage === 'display') {
          const timing = document.querySelector('#stream-display-timing');
          const inputs = [...timing.querySelectorAll('input')];
          if (visible(timing) && (inputs.length !== 2 || Math.abs(inputs[0].getBoundingClientRect().left - inputs[1].getBoundingClientRect().left) > 1)) {
            issues.push('stream-display-timing alignment');
          }
        }
        for (const field of page.querySelectorAll('.ui-field, .display-setting-control, .model-parameter-field, .model-parameter-stop')) {
          if (!visible(field)) continue;
          const label = field.querySelector(':scope > label, :scope > .ui-label');
          const control = field.querySelector(':scope > input:not([type="checkbox"]):not([type="radio"]), :scope > select, :scope > textarea');
          if (visible(label) && visible(control)) {
            const a = label.getBoundingClientRect(), b = control.getBoundingClientRect();
            if (a.right > b.left && b.right > a.left && b.top <= a.bottom) issues.push('label:' + (control.id || label.htmlFor));
          }
          if (field.matches('.model-parameter-field') && visible(label) && visible(control)) {
            const range = field.querySelector(':scope > input[type="range"]');
            const a = label.getBoundingClientRect(), b = control.getBoundingClientRect();
            if (getComputedStyle(field).display !== 'grid' || b.top < a.bottom - 1
                || (range && (range.getBoundingClientRect().top < b.bottom - 1
                  || range.getBoundingClientRect().width < b.width - 1))) issues.push('parameter:' + control.id);
          }
          const next = field.nextElementSibling;
          if (!visible(next) || !next.matches('.ui-field, .display-setting-control, .model-parameter-field, .model-parameter-stop')) continue;
          const a = field.getBoundingClientRect(), b = next.getBoundingClientRect();
          if (a.right > b.left && b.right > a.left && b.top - a.bottom < 1) issues.push('gap:' + (field.querySelector('input, select, textarea')?.id || tab.dataset.settingsPage));
        }
      }
    }
  } finally {
    original?.click();
    originalSubpage?.click();
  }
  if (issues.length) throw new Error('設定の余白を確認してください: ' + [...new Set(issues)].join(', '));
  return tabs.length >= 8;
}

export async function inspectGuiSettingsNavigation(roleplayProbe) {
  const panel = document.querySelector('#settings-panel');
  const toggle = document.querySelector('#settings-view-toggle');
  const close = document.querySelector('#settings-close');
  const originalTab = document.querySelector('#settings-tab-list [aria-selected="true"]');
  const originalSubpage = document.querySelector('[data-settings-subpage-button][aria-current="page"]')?.dataset.settingsSubpageButton;
  if (!panel || !toggle || !close || !originalTab) throw new Error('Settings navigation is unavailable.');
  const wasHidden = panel.hidden;
  const focus = document.activeElement;
  const pages = [];
  let modelConnectionFields;
  let resetCancelledWithoutChanges = false;
  let generationDisclosureOperated = false;
  let roleplayOperated;
  let searchGroupTransparent = false;
  const waitFor = async (predicate, description) => {
    const deadline = Date.now() + 8000;
    while (Date.now() < deadline) {
      if (await predicate()) return;
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    throw new Error('Settings navigation smoke timed out: ' + description);
  };
  const navigate = async control => {
    control?.click();
    const dialog = document.querySelector('#settings-unsaved-dialog');
    if (dialog?.open) {
      const closed = new Promise(resolve => dialog.addEventListener('close', resolve, { once: true }));
      document.querySelector('#settings-unsaved-discard').click();
      await closed;
    }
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
    searchGroupTransparent = Boolean(searchArea && !opaque(searchArea) && opaque(searchBox)
      && getComputedStyle(searchArea).position === 'sticky');
    for (const tab of document.querySelectorAll('#settings-tab-list [data-settings-page]')) {
      const page = tab.dataset.settingsPage;
      await navigate(tab);
      const content = document.querySelector('#settings-page-' + page);
      const title = document.querySelector('#settings-content-title');
      let disclosure = Boolean(content && title?.checkVisibility() && title.textContent.trim());
      if (page === 'features') {
        await waitFor(() => content?.querySelectorAll('#initial-setup-features tbody tr').length >= 3
          && content.querySelector('#initial-setup-start')?.disabled === false, 'required setup rows and acquisition readiness');
        const rows = [...content.querySelectorAll('#initial-setup-features tbody tr')].slice(0, 3);
        disclosure = Boolean(content?.querySelector('#initial-setup-features')
          && content.querySelector('#initial-setup-start')
          && !content.querySelector('#initial-setup-features')?.closest('details')
          && !content.querySelector('#initial-setup-start').disabled
          && rows[0]?.dataset.kind === 'connection' && rows[1]?.dataset.kind === 'connection'
          && rows[2]?.dataset.kind === 'model'
          && [rows[0], rows[2]].every(row => {
            const input = row.querySelector('input[type="checkbox"]');
            return input?.checked && input.disabled;
          }));
      }
      if (page === 'lan-web') {
        const groups = [...content.querySelectorAll('details.ui-disclosure')];
        disclosure = groups.length === 2 && groups.every(group => {
          const wasOpen = group.open;
          group.querySelector('summary')?.click();
          const changed = group.open !== wasOpen;
          group.querySelector('summary')?.click();
          return changed && group.open === wasOpen;
        });
      }
      if (page === 'model-management') {
        const opener = content.querySelector('[data-open-local-model-import]');
        const dialog = document.querySelector('#local-model-import-dialog');
        const kind = document.querySelector('#local-model-import-kind');
        try {
          opener?.click();
          disclosure &&= Boolean(dialog?.open && kind?.value === 'main'
            && document.querySelector('#local-model-import-copy')?.disabled);
          if (kind) { kind.value = 'image-checkpoint'; kind.dispatchEvent(new Event('change', { bubbles: true })); }
          disclosure &&= Boolean(document.querySelector('#local-model-import-metadata')?.checkVisibility());
        } finally {
          if (dialog?.open) document.querySelector('#local-model-import-cancel')?.click();
        }
        disclosure &&= !dialog?.open;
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
        }
      }
      if (page === 'generation') {
        const details = content.querySelector('#model-generation-settings-details');
        generationDisclosureOperated = Boolean(details?.checkVisibility() && title?.checkVisibility()
          && title.textContent.trim() === document.querySelector('[data-settings-subpage-button][aria-current="page"]')?.textContent.trim());
      }
      if (page === 'model-connection') {
        document.querySelector('#settings-tab-model-management')?.click();
        document.querySelector('[data-settings-subpage-button="models"]')?.click();
        const candidates = document.querySelector('#text-model-catalog');
        const preview = document.querySelector('#text-model-catalog-preview');
        const details = document.querySelector('#text-model-details');
        const install = document.querySelector('#text-model-install');
        const repository = document.querySelector('#text-model-repository');
        const distribution = document.querySelector('#text-model-distribution');
        let textModelCatalogOperated = false;
        if (candidates && preview && details && install && repository && distribution) {
          await waitFor(() => candidates.options.length > 0 && !preview.disabled, 'text model candidates');
          const allCount = candidates.options.length;
          distribution.value = 'official'; distribution.dispatchEvent(new Event('change', { bubbles: true }));
          const filtered = candidates.options.length > 0 && candidates.options.length < allCount;
          distribution.value = ''; distribution.dispatchEvent(new Event('change', { bubbles: true }));
          preview.click();
          await waitFor(() => !install.disabled && details.textContent.includes('SHA-256'), 'text model preview');
          textModelCatalogOperated = filtered && candidates.checkVisibility() && details.textContent.includes('GiB');
          repository.dispatchEvent(new Event('input', { bubbles: true }));
          textModelCatalogOperated &&= install.disabled && !details.textContent;
        }
        document.querySelector('#settings-tab-model-connection')?.click();
        document.querySelector('[data-settings-subpage-button="runtime"]')?.click();
        const runtimeSelector = document.querySelector('#local-runtime-backend');
        const runtimeBackend = runtimeSelector.value;
        const connectionBeforeRuntimeSelection = document.querySelector('#model-profile-select').value;
        runtimeSelector.value = 'llama-cpp';
        runtimeSelector.dispatchEvent(new Event('change', { bubbles: true }));
        const runtimeSelectionChecks = {
          llamaVisible: !document.querySelector('[data-local-runtime-backend="llama-cpp"]').hidden,
          koboldHidden: document.querySelector('[data-local-runtime-backend="koboldcpp"]').hidden,
          connectionUnchanged: document.querySelector('#model-profile-select').value === connectionBeforeRuntimeSelection,
        };
        const runtimeSelectionIndependent = Object.values(runtimeSelectionChecks).every(Boolean);
        const runtimeSelectionDiagnostic = !runtimeSelectionIndependent ? {
          selector: runtimeSelector.value, status: document.querySelector('#local-runtime-active')?.textContent,
          panels: [...document.querySelectorAll('[data-local-runtime-backend]')].map(panel => [panel.dataset.localRuntimeBackend, panel.hidden])
        } : undefined;
        runtimeSelector.value = 'koboldcpp';
        runtimeSelector.dispatchEvent(new Event('change', { bubbles: true }));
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
        runtimeSelector.value = runtimeBackend;
        runtimeSelector.dispatchEvent(new Event('change', { bubbles: true }));
        const save = content?.querySelector('#model-settings-save-connection');
        const associated = save?.type === 'submit' && save.form === document.querySelector('#model-settings-form');
        let savedUnchanged = false;
        if (associated && edited.every(Boolean)) {
          const before = await window.ataraxia.models.getSettings();
          const select = document.querySelector('#model-profile-select');
          const original = before.active_connection_profile_id;
          const alternate = before.connection_profiles.find(profile => profile.id !== original);
          try {
            select.value = original;
            select.dispatchEvent(new Event('change', { bubbles: true }));
            await waitFor(() => select.value === original && save.disabled, 'active connection selection');
            if (alternate) {
              select.value = alternate.id;
              select.dispatchEvent(new Event('change', { bubbles: true }));
              await waitFor(() => select.value === alternate.id && !save.disabled, 'alternate connection selection');
              const canUse = !save.disabled;
              select.value = original;
              select.dispatchEvent(new Event('change', { bubbles: true }));
              await waitFor(() => select.value === original && save.disabled, 'restored connection selection');
              savedUnchanged = canUse && save.disabled;
            }
            const after = await window.ataraxia.models.getSettings();
            savedUnchanged &&= JSON.stringify(before) === JSON.stringify(after);
          } finally {
            if (select.value !== original) {
              select.value = original;
              select.dispatchEvent(new Event('change', { bubbles: true }));
            }
          }
        }
        modelConnectionFields = { editedAndRestored: edited.every(Boolean), textModelCatalogOperated, runtimeSelectionIndependent, runtimeSelectionDiagnostic,
          saveFormAssociated: associated, savedUnchanged };
      }
    }
  } finally {
    await navigate(originalTab);
    if (originalSubpage) await navigate(document.querySelector('[data-settings-subpage-button="' + originalSubpage + '"]'));
    if (wasHidden && !panel.hidden) await navigate(close);
    focus?.focus();
  }
  return { pages, modelConnectionFields, resetCancelledWithoutChanges, generationDisclosureOperated, searchGroupTransparent,
    ...(roleplayProbe ? { roleplayOperated } : {}), restored: originalTab.getAttribute('aria-selected') === 'true', closed: panel.hidden === wasHidden };
}

export function assessGuiSettingsNavigation(result) {
  const expected = ['application', 'features', 'display', 'background', 'roleplay', 'structured-state', 'model-management', 'model-connection', 'media-generation', 'generation', 'mcp', 'command-policy', 'openapi', 'lan-web', 'web-search'];
  return result?.restored === true && result.closed === true && result.searchGroupTransparent === true && result.resetCancelledWithoutChanges === true
    && result.generationDisclosureOperated === true
    && result.modelConnectionFields?.editedAndRestored === true && result.modelConnectionFields.saveFormAssociated === true
    && result.modelConnectionFields.textModelCatalogOperated === true
    && result.modelConnectionFields.runtimeSelectionIndependent === true
    && result.modelConnectionFields.savedUnchanged === true
    && Array.isArray(result.pages)
    && result.pages.length === expected.length && result.pages.every((entry, index) =>
      entry.page === expected[index] && ['selected', 'exclusive', 'visible', 'disclosure'].every((key) => entry[key] === true));
}

export function inspectInputTokenUsage() {
  const input = document.querySelector('#conversation-request');
  const usage = document.querySelector('#conversation-input-usage');
  const output = document.querySelector('#conversation-input-usage-output');
  const tools = document.querySelector('#conversation-composer-tools');
  if (!input || input.disabled || !usage || !output || !tools) return false;
  const previous = document.activeElement;
  const draft = input.value;
  const start = input.selectionStart, end = input.selectionEnd;
  const change = (value) => { input.value = value; input.dispatchEvent(new Event('input', { bubbles: true })); };
  try {
    input.focus();
    change('');
    const emptyHidden = usage.hidden;
    change('入力確認');
    return Boolean(emptyHidden && usage.checkVisibility() && output.textContent.trim()
      && usage.previousElementSibling?.id === 'conversation-composer-row'
      && (usage.compareDocumentPosition(tools) & Node.DOCUMENT_POSITION_FOLLOWING));
  } finally {
    change(draft);
    input.setSelectionRange(start, end);
    if (previous && previous !== input) previous.focus();
    else if (previous !== input) input.blur();
  }
}
