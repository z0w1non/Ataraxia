// 表示・非表示の両スモークで同じ入力、保存、描画反映を検証する。
export async function inspectDisplaySettings(expected) {
  const find = (id) => document.querySelector(`#${id}`);
  const settings = find('settings-panel');
  const wasHidden = settings.hidden;
  if (wasHidden) find('settings-view-toggle').click();
  find('settings-tab-display').click();
  const details = find('display-settings-details');
  const api = window.ataraxia.guiTheme;
  const original = await api.getDisplaySettings();
  const keys = ['fontScalePercent', 'conversationWidthPercent', 'roleplayIconSize', 'reduceMotion', 'autoScroll'];
  const controls = ['gui-font-scale', 'gui-conversation-width', 'gui-roleplay-icon-size', 'gui-reduce-motion', 'gui-auto-scroll'].map(find);
  const numeric = (key) => key === 'fontScalePercent' || key === 'conversationWidthPercent' || key === 'roleplayIconSize';
  const apply = async (values) => {
    const font = find('gui-font-family');
    const requestedFont = values.fontFamily ?? (await api.getDisplaySettings()).fontFamily;
    font.value = requestedFont;
    font.dispatchEvent(new Event('change', { bubbles: true }));
    const fontDeadline = Date.now() + 8000;
    while ((await api.getDisplaySettings()).fontFamily !== requestedFont) {
      if (Date.now() >= fontDeadline) throw new Error('Display font was not saved.');
      await new Promise(resolve => setTimeout(resolve, 25));
    }
    const density = find('gui-density');
    const requestedDensity = values.density ?? (await api.getDisplaySettings()).density;
    density.value = requestedDensity;
    density.dispatchEvent(new Event('change', { bubbles: true }));
    const densityDeadline = Date.now() + 8000;
    while ((await api.getDisplaySettings()).density !== requestedDensity) {
      if (Date.now() >= densityDeadline) throw new Error('Display density was not saved.');
      await new Promise(resolve => setTimeout(resolve, 25));
    }
    for (let index = 0; index < controls.length; index++) {
      const control = controls[index];
      if (numeric(keys[index])) control.value = String(values[keys[index]]);
      else control.checked = values[keys[index]];
      control.dispatchEvent(new Event('input', { bubbles: true }));
      control.dispatchEvent(new Event('change', { bubbles: true }));
      const deadline = Date.now() + 8000;
      while (true) {
        const stored = await api.getDisplaySettings();
        if (stored[keys[index]] === values[keys[index]]) break;
        if (Date.now() >= deadline) throw new Error(`Display setting was not saved: ${keys[index]}`);
        await new Promise((resolve) => setTimeout(resolve, 25));
      }
    }
    const stored = await api.getDisplaySettings();
    const list = find('conversation-entries');
    return stored.fontFamily === requestedFont && document.documentElement.dataset.fontFamily === requestedFont
      && font.value === requestedFont && stored.density === requestedDensity && document.documentElement.dataset.density === requestedDensity
      && density.value === requestedDensity && keys.every((key) => stored[key] === values[key])
      && controls.every((control, index) => numeric(keys[index]) ? Number(control.value) === values[keys[index]] : control.checked === values[keys[index]])
      && list.style.fontSize === `${Math.round(values.fontScalePercent * 0.14 * 10) / 10}px`
      && list.style.getPropertyValue('--conversation-panel-width') === `${values.conversationWidthPercent}%`
      && list.style.getPropertyValue('--conversation-panel-max-width') === `${72 * values.conversationWidthPercent / 100}ch`
      && list.style.getPropertyValue('--roleplay-icon-size') === `${values.roleplayIconSize}px`
      && find('gui-roleplay-icon-size-value').value === `${values.roleplayIconSize} px`
      && document.documentElement.dataset.reduceMotion === String(values.reduceMotion);
  };
  try {
    if (expected) return { appliedAndRendered: await apply(expected) };
    if (document.fonts) {
      for (const face of ['400 14px "Ataraxia BIZ UD"', '700 14px "Ataraxia BIZ UD"', '400 14px "Ataraxia UDEV"']) {
        const loaded = await document.fonts.load(face, '日本語 ABC 123');
        if (!loaded.length || loaded.some(font => font.status !== 'loaded')) throw new Error('Bundled font could not be loaded.');
      }
      const sample = document.createElement('div');
      sample.style.cssText = 'position:fixed;left:-10000px;top:0;width:48px;overflow-wrap:anywhere;';
      sample.textContent = '日本語 ABC 123 日本語';
      const code = document.createElement('code');
      code.textContent = 'iiiiWWWW';
      sample.append(code);
      document.body.append(sample);
      const selection = window.getSelection();
      const previous = selection ? Array.from({ length: selection.rangeCount }, (_, index) => selection.getRangeAt(index).cloneRange()) : [];
      try {
        const range = document.createRange();
        range.selectNodeContents(sample);
        selection?.removeAllRanges(); selection?.addRange(range);
        if (!selection?.toString().includes('日本語 ABC 123') || sample.scrollHeight <= 0) throw new Error('Mixed text selection failed.');
        const context = document.createElement('canvas').getContext('2d');
        const style = getComputedStyle(code);
        if (!context || !style.fontFamily.includes('Ataraxia UDEV')) throw new Error('Code font was not applied.');
        context.font = `${style.fontSize} ${style.fontFamily}`;
        if (Math.abs(context.measureText('iiii').width - context.measureText('WWWW').width) > 0.1) throw new Error('Code font is not monospaced.');
        sample.style.fontFamily = '"Unavailable Ataraxia Font", sans-serif';
        if (sample.scrollWidth <= 0) throw new Error('Font fallback did not render.');
      } finally {
        selection?.removeAllRanges();
        for (const range of previous) selection?.addRange(range);
        sample.remove();
      }
    }
    const changed = { fontFamily: original.fontFamily === 'system' ? 'accessible' : 'system', density: original.density === 'compact' ? 'comfortable' : 'compact',
      fontScalePercent: original.fontScalePercent === 120 ? 130 : 120,
      conversationWidthPercent: original.conversationWidthPercent === 75 ? 85 : 75,
      roleplayIconSize: original.roleplayIconSize === 48 ? 32 : 48,
      reduceMotion: !original.reduceMotion, autoScroll: !original.autoScroll };
    const preview = find('display-settings-preview'), scale = find('gui-font-scale');
    const oldScale = scale.value;
    scale.value = String(changed.fontScalePercent);
    scale.dispatchEvent(new Event('input', { bubbles: true }));
    const host = find('display-preview-host');
    const previewUpdated = host.style.getPropertyValue('--font-size-body') ===
      Math.round(changed.fontScalePercent * 0.14 * 10) / 10 + 'px';
    scale.value = oldScale; scale.dispatchEvent(new Event('input', { bubbles: true }));
    const deadline = Date.now() + 8000;
    while (!host.shadowRoot?.querySelector('link')?.sheet && Date.now() < deadline) {
      await new Promise(resolve => setTimeout(resolve, 25));
    }
    const scene = host.shadowRoot;
    const project = scene?.querySelector('#project-panel');
    const answer = scene?.querySelector('#conversation-entries > [data-entry-kind="assistant_report"]');
    const workflowExpected = find('core-workflow-enabled').checked && find('gui-show-workflow-details').checked;
    const realProject = find('project-panel');
    if (!previewUpdated || !scene?.querySelector('link')?.sheet || !project || !answer
        || !scene.querySelector('.session-row[aria-label], .session-row [aria-pressed="true"]')
        || Boolean(answer.querySelector('.conversation-workflow-details')) !== workflowExpected
        || getComputedStyle(project).backgroundColor !== getComputedStyle(realProject).backgroundColor
        || getComputedStyle(answer).backgroundColor !== 'rgba(0, 0, 0, 0)') {
      throw new Error('Display preview does not match the application components.');
    }
    let changedAndRendered;
    let restoredAndRendered;
    try { changedAndRendered = await apply(changed); }
    finally { restoredAndRendered = await apply(original); }
    return { changedAndRendered, restoredAndRendered };
  } finally {
    if (wasHidden) find('settings-close').click();
  }
}
