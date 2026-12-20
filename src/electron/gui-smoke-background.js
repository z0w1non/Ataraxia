// 表示版と非表示版で同じ背景選択・保存・描画経路を検査する。
export async function inspectGuiBackground(exerciseSources = false) {
  const find = (id) => document.getElementById(id);
  const wait = async (predicate) => {
    const end = Date.now() + 15000;
    while (!predicate()) {
      if (Date.now() > end) throw new Error('Background UI state timed out: ' + String(predicate));
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
  };
  const wasHidden = find('settings-panel').hidden;
  await wait(() => {
    if (!find('settings-panel').hidden) return true;
    find('settings-view-toggle').click();
    return !find('settings-panel').hidden;
  });
  find('settings-tab-display').click();
  const details = find('display-settings-details');
  const wasOpen = details.open;
  if (!wasOpen) details.querySelector(':scope > summary').click();
  const image = find('gui-background-image');
  const original = image.value;
  const change = (value) => {
    image.value = value;
    image.dispatchEvent(new Event('change', { bubbles: true }));
  };
  let passed = false;
  let sourcesPassed = !exerciseSources;
  try {
    if (exerciseSources) {
      const api = window.ataraxia.guiBackground;
      const previous = await api.get();
      const importButton = find('gui-background-import');
      const addFolder = find('gui-background-add-folder');
      const folder = find('gui-background-folder');
      const removeFolder = find('gui-background-remove-folder');
      await wait(() => !importButton.disabled);
      importButton.click();
      await wait(() => !importButton.disabled && [...image.options].some((option) => option.textContent === 'synthetic-import.png'));
      await wait(() => !addFolder.disabled);
      addFolder.click();
      await wait(() => !addFolder.disabled && [...image.options].some((option) => option.textContent === 'synthetic-folder.png'));
      const added = (await api.get()).folders.find((item) => item.name.endsWith('synthetic-background-folder'));
      if (!added) throw new Error('Synthetic background folder was not saved.');
      try {
        change([...image.options].find((option) => option.textContent === 'synthetic-folder.png').value);
        await wait(() => !image.disabled && document.documentElement.dataset.guiBackground === 'true');
        const selected = await api.get();
        if (selected.selected !== image.value) throw new Error('Folder image was not saved.');
      } finally {
        folder.value = added.id;
        folder.dispatchEvent(new Event('change', { bubbles: true }));
        removeFolder.click();
        await wait(() => ![...folder.options].some((option) => option.value === added.id));
      }
      const after = await api.get();
      sourcesPassed = after.selected === '' && after.folders.length === previous.folders.length
        && after.images.some((entry) => entry.name === 'synthetic-import.png')
        && !after.images.some((entry) => entry.name === 'synthetic-folder.png');
      if (original) {
        change(original);
        await wait(() => !image.disabled && image.value === original);
      }
    }
    const sample = [...image.options].find((option) => option.textContent === 'synthetic.png');
    if (!sample) throw new Error('Synthetic background is missing.');
    change(sample.value);
    await wait(() => document.documentElement.dataset.guiBackground === 'true');
    const saved = await window.ataraxia.guiBackground.get();
    const rendered = getComputedStyle(document.documentElement).backgroundImage.includes('data:image/png');
    passed = saved.selected === sample.value && rendered;
  } finally {
    if (image.value !== original) {
      change(original);
      await wait(() => !image.disabled && image.value === original);
    }
    if (!wasOpen && details.open) details.querySelector(':scope > summary').click();
    if (wasHidden) find('settings-close').click();
  }
  const restored = await window.ataraxia.guiBackground.get();
  return { passed: passed && sourcesPassed && restored.selected === original && image.value === original };
}
