// 探索先の設定確認とファイル選択を合成データで検証する。
export async function inspectMediaModelSearch() {
  const find = selector => document.querySelector(selector);
  const failed = stage => { throw new Error('MEDIA_GOAL_SMOKE_FAILED:' + stage); };
  const wait = async predicate => {
    const deadline = Date.now() + 7000;
    while (Date.now() < deadline) { if (await predicate()) return true; await new Promise(resolve => setTimeout(resolve, 25)); }
    return false;
  };
    find('#settings-tab-media-generation').click();
    find('[data-settings-subpage-button="media-models"]')?.click();
    const searchField = find('#media-model-search-directories')?.closest('.ui-field');
    const addDirectory = searchField?.querySelector('fieldset button');
    if (!addDirectory) return failed('search-directory-control');
    addDirectory.click();
    if (!await wait(() => find('#settings-change-review').open)) return failed('add-review'
      + ':disabled=' + addDirectory.disabled + ':inert=' + Boolean(addDirectory.closest('[inert]'))
      + ':status=' + Boolean(searchField.querySelector('[role="status"]')?.textContent)
      + ':configStatus=' + Boolean(find('#application-config-status')?.textContent)
      + ':controlDisabled=' + find('#media-model-search-directories').disabled
      + ':inputChanged=' + (find('#media-model-search-directories').value !== '[]'));
    find('[data-settings-review="save"]').click();
    if (!await wait(async () => (await window.ataraxia.configuration.get()).media_model_search_directories.length === 1
        && !find('#media-model-file-list').disabled)) return failed('add-save');
    const files = find('#media-model-file-list');
    if (files.options.length < 2) return failed('file-list');
    files.value = files.options[1].value; files.dispatchEvent(new Event('change', { bubbles: true }));
    const removeDirectory = searchField.querySelector('li button');
    if (!removeDirectory || !files.value) return failed('selection');
    removeDirectory.click();
    if (!await wait(() => find('#settings-change-review').open)) return failed('remove-review');
    find('[data-settings-review="save"]').click();
    if (!await wait(async () => (await window.ataraxia.configuration.get()).media_model_search_directories.length === 0
        && !find('#media-model-file-list').disabled)) return failed('remove-save');
    return true;
}

// 非表示 GUI 検証では合成例から効果音一件だけを実行する。
export async function inspectMixedMediaGoal() {
  const find = selector => document.querySelector(selector);
  const failed = stage => { throw new Error('MEDIA_GOAL_SMOKE_FAILED:' + stage); };
  const wait = async predicate => {
    const deadline = Date.now() + 7000;
    while (Date.now() < deadline) { if (await predicate()) return true; await new Promise(resolve => setTimeout(resolve, 25)); }
    return false;
  };
  const panel = find('#settings-panel'), wasOpen = !panel.hidden;
  const page = find('[data-settings-page][aria-selected="true"]')?.dataset.settingsPage;
  const subpage = find('[data-settings-subpage-button][aria-current="page"]')?.dataset.settingsSubpageButton;
  if (!wasOpen) find('#settings-view-toggle').click();
  try {
    find('#settings-tab-media-generation').click();
    find('[data-settings-subpage-button="automation"]')?.click();
    if (!await wait(() => find('#mixed-goal-example').checkVisibility())) return failed('automation-page');
    if (!find('#agent-media-instruction')?.checkVisibility() || !find('#agent-media-propose')?.checkVisibility()
        || !find('#agent-media-run')?.disabled || !find('#agent-media-cancel')?.disabled) return failed('agent-controls');
    if (!find('#agent-media-lora')?.checkVisibility() || !find('#agent-media-lora-strength')?.disabled) return failed('agent-lora');
    const lora = find('#agent-media-lora'), strength = find('#agent-media-lora-strength'), proposal = find('#agent-media-proposal');
    if (!await wait(() => lora.options.length > 1)) return failed('agent-lora-list');
    const previousProposal = proposal.value, previousStrength = strength.value;
    try {
      proposal.value = JSON.stringify({ type: 'image', settings: { prompt: 'Synthetic smoke' } });
      lora.selectedIndex = 1; lora.dispatchEvent(new Event('change', { bubbles: true }));
      strength.value = '0.6'; strength.dispatchEvent(new Event('input', { bubbles: true }));
      const selected = JSON.parse(proposal.value).settings.loras?.[0];
      if (strength.disabled || selected?.id !== lora.value || selected?.strength !== 0.6) return failed('agent-lora-selection');
      find('#agent-media-lora-add').click();
      const extraRow = document.querySelectorAll('#agent-media-lora-list .lora-list-row')[1];
      const extra = extraRow?.querySelector('select'), extraStrength = extraRow?.querySelector('input');
      if (!extra || !extraStrength) return failed('agent-lora-add');
      extra.selectedIndex = 1; extra.dispatchEvent(new Event('change', { bubbles: true }));
      extraStrength.value = '0.3'; extraStrength.dispatchEvent(new Event('input', { bubbles: true }));
      if (JSON.parse(proposal.value).settings.loras?.length !== 2) return failed('agent-lora-multiple');
      extraRow.querySelector('button[data-icon="trash"]').click();
      lora.selectedIndex = 0; lora.dispatchEvent(new Event('change', { bubbles: true }));
      if (JSON.parse(proposal.value).settings.lora !== undefined || JSON.parse(proposal.value).settings.loras !== undefined
          || !strength.disabled) return failed('agent-lora-reset');
    } finally {
      lora.selectedIndex = 0; strength.value = previousStrength; proposal.value = previousProposal;
      proposal.dispatchEvent(new Event('input', { bubbles: true }));
    }
    // 保存済み一覧の取得はローカル IPC のみで、外部照合を開始しない。
    find('#remote-media-list').click();
    if (!await wait(() => find('#remote-media-record').options.length > 0
        && /\/ \d+$/u.test(find('#remote-media-status').textContent))) return failed('remote-list');
    find('#mixed-goal-example').click();
    const editor = find('#mixed-goal-plan');
    if (!await wait(() => { try { return JSON.parse(editor.value).items.length === 65; } catch { return false; } })) return failed('example');
    const example = JSON.parse(editor.value);
    const form = editor.closest('.ui-field')?.querySelector('.structured-json-form');
    const budget = form?.querySelector('input[type="number"]');
    if (!budget || !form.querySelector('select')) return failed('structured-form');
    budget.value = '64'; budget.dispatchEvent(new Event('input', { bubbles: true }));
    if (JSON.parse(editor.value).maxJobs !== 64 || JSON.parse(editor.value).items.length !== 65) return failed('budget');
    editor.value = JSON.stringify({ mode: 'active', maxJobs: 1, items: [example.items[35]] });
    find('#mixed-goal-save').click();
    if (!await wait(async () => (await window.ataraxia.mixedMediaGoal.read())?.plan.items.length === 1
        && !find('#mixed-goal-run').disabled)) return failed('goal-save');
    find('#mixed-goal-run').click();
    if (!await wait(async () => {
      const state = await window.ataraxia.mixedMediaGoal.read();
      return state?.plan.items[0].jobId && (await window.ataraxia.mixedMediaGoal.check(state.plan)).complete;
    })) return failed('goal-run');
    return true;
  } finally {
    if (!wasOpen) find('#settings-close').click();
    else {
      if (page) find(`[data-settings-page="${page}"]`)?.click();
      if (subpage) find(`[data-settings-subpage-button="${subpage}"]`)?.click();
    }
  }
}
