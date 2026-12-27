// 表示版と非表示版で背景選択・保存・描画を検査する。
export async function inspectGuiBackground(exerciseSources = false, waitForState, measureFrames, verifyVideo = true) {
  const find = (id) => document.getElementById(id);
  const wait = (predicate) => waitForState(predicate, { timeoutMs: 15000,
    message: "Background UI state timed out: " + String(predicate) });
  const wasHidden = find("settings-panel").hidden;
  if (wasHidden) find("settings-view-toggle").click();
  const api = window.ataraxia.guiBackground;
  const previous = await api.get();
  const backgroundDetails = find("background-settings-details");
  const openBackground = () => {
    find("settings-tab-background").click();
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
        row.querySelector('[data-icon="remove-directory-reference"]').click();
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
    const scope = find('gui-background-scope');
    scope.value = 'global'; scope.dispatchEvent(new Event('change', { bubbles: true }));
    const scoped = await api.getScoped({});
    const position = find('gui-background-position'), dialog = find('gui-background-position-dialog');
    await wait(() => !position.disabled && Boolean(document.documentElement.style.getPropertyValue('--gui-background-size')));
    position.click();
    const canvas = find('gui-background-preview'), scale = find('gui-background-scale');
    canvas.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
    scale.value = '2'; scale.dispatchEvent(new Event('input', { bubbles: true }));
    find('gui-background-center').click();
    find('gui-background-position-cancel').click();
    const positionCancelled = !dialog.open && (await api.getScoped({})).scopes.global.scale === scoped.scopes.global.scale;
    position.click(); scale.value = '1.5'; scale.dispatchEvent(new Event('input', { bubbles: true }));
    find('gui-background-position-save').click();
    await wait(async () => (await api.getScoped({})).scopes.global.scale === 1.5);
    const positionSaved = !dialog.open && document.documentElement.style.getPropertyValue('--gui-background-size').length > 0;
    const updated = await api.getScoped({});
    await api.setScoped({ scope: 'global', expected: updated.scopes.global, value: scoped.scopes.global });
    document.dispatchEvent(new Event('gui-background-context-changed'));
    if (!positionCancelled || !positionSaved) throw new Error('Background position controls failed.');
    if (exerciseSources && document.hidden === false) {
      const autoSelect = find('gui-background-auto-select');
      await wait(() => !autoSelect.disabled);
      autoSelect.click();
      await wait(async () => (await api.getScoped({})).scopes.global.autoSelect === true);
      const automatic = await api.getScoped({});
      await api.setScoped({ scope: 'global', expected: automatic.scopes.global, value: scoped.scopes.global });
      document.dispatchEvent(new Event('gui-background-context-changed'));
      const tagDialog = find('gui-background-tags-dialog'), tagMedia = find('gui-background-tag-media');
      const originalTags = (await api.getTags()).tags[sample.id] ?? [];
      await wait(() => Boolean(imageButton(sample.name)));
      find('gui-background-tags').click();
      await wait(() => tagDialog.open);
      await wait(() => [...tagMedia.options].some(option => option.value === sample.id));
      tagMedia.value = sample.id; tagMedia.dispatchEvent(new Event('change', { bubbles: true }));
      await wait(() => tagMedia.value === sample.id && !find('gui-background-tag-save').disabled);
      const tagText = find('gui-background-tag-text'); tagText.value = 'manual';
      tagText.dispatchEvent(new Event('input', { bubbles: true }));
      find('gui-background-tag-save').click();
      await wait(async () => (await api.getTags()).tags[sample.id]?.[0] === 'manual');
      find('gui-background-tag-propose').click();
      await wait(() => !find('gui-background-tag-review').hidden);
      find('gui-background-tag-discard').click();
      if ((await api.getTags()).tags[sample.id]?.[0] !== 'manual') throw new Error('Manual background tags were changed.');
      find('gui-background-tag-propose').click();
      await wait(() => !find('gui-background-tag-review').hidden);
      find('gui-background-tag-replace').click();
      await wait(async () => (await api.getTags()).tags[sample.id]?.includes('synthetic'));
      if (await api.chooseTagged({ answer: 'synthetic', current: '' }) !== sample.id) throw new Error('Background tag matching failed.');
      const stored = (await api.getTags()).tags[sample.id] ?? [];
      await api.saveTags({ id: sample.id, expected: stored, tags: originalTags });
      find('gui-background-tag-close').click();
      // 非表示ウィンドウでは動画の再生確認を行わない。
      if (verifyVideo && !document.hidden) {
      const { createBackgroundViewportUi, validateBackgroundMedia } = await import('./background-viewport-ui.js');
      const { syntheticBackgroundVideo: url } = await import('./synthetic-background-video.js');
      await validateBackgroundMedia(document, url);
      let rejected = false;
      try { await validateBackgroundMedia(document, 'data:video/webm;base64,AAAA'); } catch { rejected = true; }
      if (!rejected) throw new Error('Invalid background video was accepted.');
      const frame = document.createElement('iframe'); frame.title = 'Synthetic background verification';
      frame.style.cssText = 'position:fixed;width:120px;height:90px;bottom:0;right:0;pointer-events:none';
      document.body.append(frame);
      const inner = frame.contentDocument;
      for (const id of ['gui-background-position', 'gui-background-position-dialog']) inner.body.append(find(id).cloneNode(true));
      let failed = false;
      const surface = createBackgroundViewportUi({ document: inner, onSave() {}, onError() { failed = true; },
        getEditValue: () => ({ x: 0.5, y: 0.5, scale: 1, playing: true }) });
      try {
        const view = { x: 0.5, y: 0.5, scale: 1, playing: true };
        surface.update(url, view);
        const video = inner.querySelector('#gui-background-video-layer video');
        await wait(() => failed || (video.videoWidth === 64 && !video.paused));
        if (failed) throw new Error('Synthetic background video failed.');
        const original = video.getAttribute('src');
        surface.update(url, { ...view, scale: 2, x: 0.8, playing: false });
        if (!video.paused || video.getAttribute('src') !== original || !video.muted || !video.loop) {
          throw new Error('Background video position or playback was reset.');
        }
      } finally { surface.dispose(); frame.remove(); }
      }
    }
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
      const panels = ['conversation-panel', 'settings-panel', 'project-panel'].map((id) => find(id));
      let blurred = true;
      for (const selection of ['light', 'dark']) {
        await setTheme(selection);
        if (exerciseSources && !document.hidden) {
          const tab = find('settings-tab-background');
          if (getComputedStyle(tab).cursor !== 'pointer') throw new Error('Settings tab cursor is incorrect.');
          const surface = document.createElement('div');
          surface.style.cssText = 'position:fixed;top:4px;left:4px;z-index:2147483647;display:flex;background:transparent';
          const button = document.createElement('button');
          button.type = 'button';
          const input = document.createElement('input');
          const disabled = document.createElement('button');
          disabled.type = 'button';
          const drag = document.createElement('div'), resize = document.createElement('div');
          const move = document.createElement('canvas');
          button.textContent = 'Action'; disabled.textContent = 'Disabled'; disabled.disabled = true;
          input.type = 'text'; drag.draggable = true; drag.textContent = 'Drag';
          resize.className = 'workspace-resize'; resize.style.cssText = 'position:relative;width:24px;height:24px;inset:auto';
          move.id = 'gui-background-preview'; move.width = 24; move.height = 24;
          surface.append(button, input, disabled, drag, resize, move); document.body.append(surface);
          try {
            for (const [element, cursor] of [[button, 'pointer'], [input, 'text'], [disabled, 'not-allowed'],
              [drag, 'grab'], [resize, 'col-resize'], [move, 'move']]) {
              const rect = element.getBoundingClientRect();
              const hit = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2);
              if (!element.contains(hit) || getComputedStyle(hit).cursor !== cursor) {
                throw new Error('Incorrect cursor for ' + cursor);
              }
            }
          } finally { surface.remove(); }
        }
        blurred &&= panels.every((panel) => {
          const style = getComputedStyle(panel);
          const expectedSurface = style.backgroundColor === 'rgba(0, 0, 0, 0)';
          return style.backdropFilter === 'blur(12px)' && style.opacity === '1' && expectedSurface;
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
    if (wasHidden) find("settings-close").click();
    else find("settings-tab-display").click();
  }
  const restored = await api.get();
  const controlsDisabledWithoutImage = previous.selected !== "" || [find("gui-panel-opacity"), find("gui-panel-blur"),
    find("gui-panel-blur-disabled"), find("gui-panel-surface-reset")].every((control) => control.disabled);
  return { passed: passed && sourcesPassed && restored.selected === previous.selected && controlsDisabledWithoutImage,
    ...(frameMeasurements ? { frameMeasurements } : {}) };
}
