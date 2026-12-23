// 表示版と非表示版で背景選択・保存・描画を検査する。
export async function inspectGuiBackground(exerciseSources = false, waitForState, measureFrames) {
  const find = (id) => document.getElementById(id);
  const wait = (predicate) => waitForState(predicate, { timeoutMs: 15000,
    message: "Background UI state timed out: " + String(predicate) });
  const wasHidden = find("settings-panel").hidden;
  if (wasHidden) find("settings-view-toggle").click();
  const api = window.ataraxia.guiBackground;
  const previous = await api.get();
  const backgroundDetails = find("background-settings-details");
  const backgroundWasOpen = backgroundDetails.open;
  const openBackground = () => {
    find("settings-tab-background").click();
    if (!backgroundDetails.open) backgroundDetails.querySelector(':scope > summary').click();
  };
  const imageButton = (name) => [...find("gui-background-images").querySelectorAll("button")].find((button) => button.textContent.trim() === name);
  const clickImage = async (name, selected) => {
    const button = imageButton(name);
    if (!button) throw new Error("Missing background thumbnail: " + name);
    button.click();
    await wait(async () => (await api.get()).selected === selected && imageButton(name)?.getAttribute("aria-pressed") === String(Boolean(selected)));
  };
  let passed = false, sourcesPassed = !exerciseSources, frameMeasurements;
  openBackground();
  try {
    if (exerciseSources) {
      const add = find("gui-background-add-folder");
      await wait(() => !add.disabled);
      add.click();
      await wait(async () => (await api.get()).folders.some((item) => item.name.endsWith("synthetic-background-folder")));
      const added = (await api.get()).folders.find((item) => item.name.endsWith("synthetic-background-folder"));
      try {
        await wait(() => Boolean(imageButton("synthetic-folder.png")));
        const image = (await api.get()).images.find((item) => item.name === "synthetic-folder.png");
        await clickImage(image.name, image.id);
        await clickImage(image.name, "");
      } finally {
        const row = [...find("gui-background-folders").children].find((item) => item.firstElementChild.textContent === added.name);
        if (!row) throw new Error("Missing background folder row.");
        row.querySelector("button").click();
        await wait(async () => !(await api.get()).folders.some((item) => item.id === added.id));
      }
      const after = await api.get();
      sourcesPassed = after.folders.length === previous.folders.length && !after.images.some((item) => item.name === "synthetic-folder.png");
    }
    const sample = (await api.get()).images.find((item) => item.name === "synthetic.png");
    if (!sample) throw new Error("Synthetic background is missing.");
    if ((await api.get()).selected !== sample.id) await clickImage(sample.name, sample.id);
    await wait(() => document.documentElement.dataset.guiBackground === "true");
    const saved = await api.get();
    const rendered = getComputedStyle(document.documentElement).backgroundImage.includes('data:image/png');
    find("settings-tab-display").click();
    const display = await window.ataraxia.guiTheme.getDisplaySettings();
    const theme = await window.ataraxia.guiTheme.get();
    const themeSelect = find('gui-theme-select');
    const setTheme = async (selection) => {
      themeSelect.value = selection;
      themeSelect.dispatchEvent(new Event('change', { bubbles: true }));
      await wait(() => !themeSelect.disabled && themeSelect.value === selection
        && (!['light', 'dark'].includes(selection) || document.documentElement.dataset.theme === selection));
    };
    const opacity = find('gui-panel-opacity'), blur = find('gui-panel-blur'), disabled = find('gui-panel-blur-disabled');
    const reset = find('gui-panel-surface-reset');
    const setSurface = async (surface) => {
      opacity.value = String(surface.opacityPercent);
      blur.value = String(surface.blurPixels);
      disabled.checked = surface.blurDisabled;
      opacity.dispatchEvent(new Event('input', { bubbles: true }));
      opacity.dispatchEvent(new Event('change', { bubbles: true }));
      await wait(async () => {
        const current = (await window.ataraxia.guiTheme.getDisplaySettings()).panelSurface;
        return current.opacityPercent === surface.opacityPercent && current.blurPixels === surface.blurPixels
          && current.blurDisabled === surface.blurDisabled;
      });
    };
    let surfacePassed = false;
    try {
      await wait(() => !opacity.disabled && !reset.disabled);
      await setSurface({ opacityPercent: 45, blurPixels: 12, blurDisabled: false });
      const panels = ['conversation-panel', 'settings-panel', 'project-sidebar'].map((id) => find(id));
      let blurred = true;
      for (const selection of ['light', 'dark']) {
        await setTheme(selection);
        blurred &&= panels.every((panel) => {
          const style = getComputedStyle(panel);
          return style.backdropFilter === 'blur(12px)' && style.opacity === '1'
            && /\/\s*0\.45\s*\)$/u.test(style.backgroundColor);
        });
      }
      if (measureFrames) {
        frameMeasurements = [];
        for (const order of [[false, true], [true, false], [false, true]]) {
          const pair = {};
          for (const blurDisabled of order) {
            await setSurface({ opacityPercent: 45, blurPixels: 12, blurDisabled });
            pair[blurDisabled ? 'unblurred' : 'blurred'] = await measureFrames({ count: 24 });
          }
          frameMeasurements.push(pair);
        }
        await setSurface({ opacityPercent: 45, blurPixels: 12, blurDisabled: false });
      }
      await setSurface({ opacityPercent: 0, blurPixels: 30, blurDisabled: false });
      const popup = document.createElement('div');
      popup.setAttribute('popover', 'manual');
      popup.textContent = 'Synthetic popup';
      document.body.append(popup);
      let popupVisible = false;
      try {
        popup.showPopover();
        const rect = popup.getBoundingClientRect();
        popupVisible = popup.matches(':popover-open') && rect.width > 0 && rect.height > 0
          && panels.every((panel) => getComputedStyle(panel).backdropFilter === 'blur(30px)');
      } finally { popup.remove(); }
      await setSurface({ opacityPercent: 45, blurPixels: 12, blurDisabled: true });
      const unblurred = panels.every((panel) => getComputedStyle(panel).backdropFilter === 'none') && blur.disabled;
      reset.click();
      await wait(async () => {
        const current = (await window.ataraxia.guiTheme.getDisplaySettings()).panelSurface;
        return current.opacityPercent === 80 && current.blurPixels === 0 && !current.blurDisabled;
      });
      surfacePassed = blurred && popupVisible && unblurred && !blur.disabled;
    } finally {
      try { await setSurface(display.panelSurface); }
      finally { await setTheme(theme.selection); }
    }
    passed = saved.selected === sample.id && rendered && surfacePassed;
  } finally {
    openBackground();
    const current = await api.get();
    if (current.selected !== previous.selected) {
      if (current.selected) {
        const selected = current.images.find((item) => item.id === current.selected);
        if (selected) await clickImage(selected.name, "");
      }
      if (previous.selected) {
        const original = previous.images.find((item) => item.id === previous.selected);
        if (original) await clickImage(original.name, original.id);
      }
    }
    if (backgroundDetails.open !== backgroundWasOpen) backgroundDetails.querySelector(':scope > summary').click();
    if (wasHidden) find("settings-close").click();
    else find("settings-tab-display").click();
  }
  const restored = await api.get();
  const controlsDisabledWithoutImage = previous.selected !== "" || [find("gui-panel-opacity"), find("gui-panel-blur"),
    find("gui-panel-blur-disabled"), find("gui-panel-surface-reset")].every((control) => control.disabled);
  return { passed: passed && sourcesPassed && restored.selected === previous.selected && controlsDisabledWithoutImage,
    ...(frameMeasurements ? { frameMeasurements } : {}) };
}
