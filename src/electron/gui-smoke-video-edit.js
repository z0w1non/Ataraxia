export async function inspectVideoEditing() {
  const find = selector => document.querySelector(selector);
  const wait = async predicate => {
    const end = Date.now() + 5000;
    while (Date.now() < end) { if (predicate()) return true; await new Promise(resolve => setTimeout(resolve, 25)); }
    return false;
  };
  const wasOpen = !find('#settings-panel').hidden;
  const page = find('[data-settings-page][aria-selected="true"]')?.dataset.settingsPage;
  const subpage = find('[data-settings-subpage-button][aria-current="page"]')?.dataset.settingsSubpageButton;
  const videoModel = find('#video-generation-model');
  const originalModel = videoModel.value;
  const videoFields = ['prompt', 'negative', 'width', 'height', 'frames', 'steps', 'seed', 'cfg']
    .map(key => [find('#video-generation-' + key), find('#video-generation-' + key).value]);
  if (!wasOpen) find('#settings-view-toggle').click();
  try {
    find('#settings-tab-media-generation').click(); find('[data-settings-subpage-button="video"]')?.click();
    if (!await wait(() => find('#video-edit-form').checkVisibility())) return { failed: 'form-visibility' };
    // 変換と口唇同期は LTX の操作なので、初期モデルに依存せず検査する。
    videoModel.value = ''; videoModel.dispatchEvent(new Event('change', { bubbles: true }));
    const loraList = find('#video-generation-lora-list');
    const loraAdd = find('#video-generation-lora-add');
    const beforeLoras = loraList.children.length;
    loraAdd.click(); loraAdd.click();
    const multipleLoras = loraList.children.length === beforeLoras + 2
      && [...loraList.children].every(row => row.querySelector('select') && row.querySelector('input')
        && row.querySelector('[data-icon="trash"]') && row.querySelector('[data-icon="reorder"]'));
    const firstRow = loraList.firstElementChild, lastRow = loraList.lastElementChild;
    lastRow.querySelector('[data-icon="reorder"]').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }));
    const reordered = loraList.lastElementChild !== lastRow && loraList.firstElementChild !== firstRow;
    while (loraList.children.length > beforeLoras) loraList.lastElementChild.querySelector('[data-icon="trash"]').click();
    const generationRestore = find('#video-generation-reuse');
    const restoreInitiallyDisabled = Boolean(generationRestore?.checkVisibility() && generationRestore.disabled);
    const transform = find('#video-generation-transform');
    transform.click();
    const transformControls = !find('#video-generation-start').disabled && !find('#video-generation-strength').disabled
      && find('#video-generation-image').disabled && find('#video-generation-run').disabled;
    transform.click();
    const lipSync = find('#video-generation-lip-sync');
    lipSync.click();
    const lipSyncControls = !find('#video-generation-audio').disabled && find('#video-generation-steps').disabled
      && find('#video-generation-cfg').value === '1' && find('#video-generation-run').disabled;
    lipSync.click();
    const model = find('#video-generation-model'), initialModel = model.value;
    model.value = 'wan22-ti2v-5b'; model.dispatchEvent(new Event('change', { bubbles: true }));
    const wanControls = !model.disabled && transform.disabled && lipSync.disabled && find('#video-generation-end-image').disabled;
    model.value = initialModel; model.dispatchEvent(new Event('change', { bubbles: true }));
    if (!wanControls || transform.disabled || lipSync.disabled) return { failed: 'model-controls', wanControls,
      transformDisabled: transform.disabled, lipSyncDisabled: lipSync.disabled };
    find('#video-edit-refresh').click();
    if (!await wait(() => find('#video-edit-status').dataset.result === 'listed')) return { failed: 'list' };
    find('#video-edit-select').click();
    if (!await wait(() => find('#video-edit-source').options.length === 1)) return { failed: 'select' };
    const script = find('#video-edit-subtitle-script');
    script.value = 'First\nSecond'; script.dispatchEvent(new Event('input', { bubbles: true }));
    find('#video-edit-subtitle-generate').click();
    const subtitles = find('#video-edit-subtitles');
    const generatedSubtitles = subtitles.value.includes('00:00:04,000') && subtitles.value.includes('Second');
    subtitles.value = ''; script.value = ''; script.dispatchEvent(new Event('input', { bubbles: true }));
    const search = find('#video-edit-search');
    search.value = 'no matching video'; search.dispatchEvent(new Event('input', { bubbles: true }));
    const filtered = find('#video-edit-source').options.length === 0;
    search.value = ''; search.dispatchEvent(new Event('input', { bubbles: true }));
    find('#video-edit-favorite').click();
    const favorited = await wait(() => find('#video-edit-favorite').getAttribute('aria-pressed') === 'true');
    find('#video-edit-favorites').checked = true; find('#video-edit-favorites').dispatchEvent(new Event('change'));
    const favoriteFiltered = find('#video-edit-source').options.length === 1;
    find('#video-edit-favorites').checked = false; find('#video-edit-favorites').dispatchEvent(new Event('change'));
    find('#video-edit-crop').click();
    const cropVisible = !find('#video-edit-crop-fields').hidden;
    find('#video-edit-submit').click();
    const saved = await wait(() => find('#video-edit-source').options.length === 2);
    const description = find('#video-edit-description'); description.value = 'Synthetic scene';
    description.dispatchEvent(new Event('input', { bubbles: true }));
    find('#video-edit-quality').click();
    const quality = await wait(() => find('#video-edit-status').textContent.includes('合成動画評価'));
    description.value = ''; description.dispatchEvent(new Event('input', { bubbles: true }));
    const manuscript = find('#media-composition-manuscript'), storyboard = find('#media-composition-storyboard');
    const imagePrompt = find('#generated-image-prompt');
    const background = find('#generated-image-postprocess-background');
    const backgroundMethod = find('#generated-image-postprocess-background-method');
    const imageCount = find('#generated-image-count'), countBefore = imageCount.value;
    const imageCompare = find('#generated-image-compare');
    const imageComparisonControl = Boolean(imageCompare?.type === 'button' && imageCompare.dataset.i18n === 'gui_generated_image_compare');
    const backgroundBefore = background.checked, methodBefore = backgroundMethod.value;
    imageCount.value = '1'; imageCount.dispatchEvent(new Event('input', { bubbles: true }));
    background.checked = false; background.dispatchEvent(new Event('change', { bubbles: true }));
    const methodInitiallyDisabled = backgroundMethod.disabled;
    background.click(); backgroundMethod.value = 'birefnet'; backgroundMethod.dispatchEvent(new Event('change', { bubbles: true }));
    const imagePostprocess = methodInitiallyDisabled && !backgroundMethod.disabled && backgroundMethod.value === 'birefnet';
    background.checked = backgroundBefore; backgroundMethod.value = methodBefore;
    imageCount.value = countBefore; imageCount.dispatchEvent(new Event('input', { bubbles: true }));
    background.dispatchEvent(new Event('change', { bubbles: true }));
    const original = [manuscript.value, storyboard.value, imagePrompt.value];
    let drafted = false;
    try {
      manuscript.value = '映像：合成の港\nナレーション：船が出ます。';
      storyboard.value = '{"width":640,"height":360,"scenes":[]}';
      imagePrompt.value = '';
      find('#media-composition-draft').click();
      const scene = JSON.parse(storyboard.value).scenes[0];
      find('#media-composition-story-prompt').click();
      drafted = scene?.source === null && scene.narration?.text === '船が出ます。' && imagePrompt.value === '合成の港'
        && !find('#media-composition-generate-scene').disabled && !find('#media-composition-generate-remaining').disabled;
    } finally {
      [manuscript.value, storyboard.value, imagePrompt.value] = original;
      imagePrompt.dispatchEvent(new Event('input', { bubbles: true }));
    }
    find('#video-edit-reveal').click();
    const checks = { multipleLoras, reordered, restoreInitiallyDisabled, transformControls, lipSyncControls, generatedSubtitles, filtered,
      favorited, favoriteFiltered, cropVisible, saved, quality, drafted, imagePostprocess, imageComparisonControl };
    return Object.values(checks).every(Boolean) ? true : checks;
  } finally {
    videoModel.value = originalModel; videoModel.dispatchEvent(new Event('change', { bubbles: true }));
    for (const [field, value] of videoFields) field.value = value;
    find('#video-edit-crop').checked = false;
    find('#video-edit-crop').dispatchEvent(new Event('change'));
    if (!wasOpen) find('#settings-close').click();
    else {
      if (page) find(`[data-settings-page="${page}"]`)?.click();
      if (subpage) find(`[data-settings-subpage-button="${subpage}"]`)?.click();
    }
  }
}
