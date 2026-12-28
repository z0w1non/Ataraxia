// 非表示 GUI 検証では合成例から効果音一件だけを実行する。
export async function inspectMixedMediaGoal() {
  const find = selector => document.querySelector(selector);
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
    find('#settings-tab-model-connection').click();
    find('[data-settings-subpage-button="media"]')?.click();
    if (!await wait(() => find('#mixed-goal-example').checkVisibility())) return false;
    find('#mixed-goal-example').click();
    const editor = find('#mixed-goal-plan');
    if (!await wait(() => { try { return JSON.parse(editor.value).items.length === 65; } catch { return false; } })) return false;
    const example = JSON.parse(editor.value);
    editor.value = JSON.stringify({ mode: 'active', maxJobs: 1, items: [example.items[35]] });
    find('#mixed-goal-save').click();
    if (!await wait(async () => (await window.ataraxia.mixedMediaGoal.read())?.plan.items.length === 1
        && !find('#mixed-goal-run').disabled)) return false;
    find('#mixed-goal-run').click();
    if (!await wait(async () => {
      const state = await window.ataraxia.mixedMediaGoal.read();
      return state?.plan.items[0].jobId && (await window.ataraxia.mixedMediaGoal.check(state.plan)).complete;
    })) return false;
    return true;
  } finally {
    if (!wasOpen) find('#settings-close').click();
    else {
      if (page) find(`[data-settings-page="${page}"]`)?.click();
      if (subpage) find(`[data-settings-subpage-button="${subpage}"]`)?.click();
    }
  }
}
