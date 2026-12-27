export async function inspectGuiColorContrast(inspectStates, themeSavedMessage, waitForDom) {
  const flushLayout = () => document.documentElement.getBoundingClientRect();
  const settleThemeTransitions = async () => {
    flushLayout();
    const transitions = document.getAnimations().filter((animation) =>
      typeof animation.transitionProperty === 'string' && animation.playState === 'running');
    let timer;
    try {
      await Promise.race([
        Promise.all(transitions.map((animation) => animation.finished.catch(() => {}))),
        new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('Theme transitions did not settle.')), 5000); }),
      ]);
    } finally { clearTimeout(timer); }
  };
  const parseColor = (value) => {
    const values = value.match(/[\d.]+/gu)?.map(Number);
    if (values?.length < 3 || !values) return null;
    const scale = value.startsWith('color(srgb ') ? 255 : 1;
    return [values[0] * scale, values[1] * scale, values[2] * scale, values[3] ?? 1];
  };
  const composite = (foreground, background) => {
    const alpha = foreground[3];
    return [0, 1, 2].map((index) => foreground[index] * alpha + background[index] * (1 - alpha)).concat(1);
  };
  const luminance = (color) => color.slice(0, 3).map((channel) => {
    const value = channel / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  }).reduce((total, value, index) => total + value * [0.2126, 0.7152, 0.0722][index], 0);
  const contrastRatio = (first, second) => {
    const values = [luminance(first), luminance(second)].sort((a, b) => b - a);
    return (values[0] + 0.05) / (values[1] + 0.05);
  };
  const hasVisibleAncestors = (element) => {
    for (let current = element; current; current = current.parentElement) {
      const style = getComputedStyle(current);
      if (current.hidden || style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) return false;
    }
    return true;
  };
  const inspect = () => {
    const controls = [...document.querySelectorAll('button, input, select, textarea')].filter((element) =>
      element.getClientRects().length > 0 && hasVisibleAncestors(element)
      && !element.matches(':disabled') && element.type !== 'hidden'
      && !element.matches('input[type="checkbox"], input[type="radio"]'));
    const failures = [];
    const textFailures = [];
    let visibleTextNodeCount = 0;
    const readEffectiveBackground = (element) => {
      let background = [255, 255, 255, 1];
      const ancestors = [];
      for (let current = element; current; current = current.parentElement) ancestors.push(current);
      const backgroundLayers = [];
      let opacity = 1;
      for (const ancestor of ancestors.reverse()) {
        const ancestorStyle = getComputedStyle(ancestor);
        const layer = parseColor(ancestorStyle.backgroundColor);
        if (layer) background = composite(layer, background);
        opacity *= Number(ancestorStyle.opacity);
        backgroundLayers.push({ id: ancestor.id || null, tag: ancestor.tagName.toLowerCase(),
          background: ancestorStyle.backgroundColor, drawerToken: ancestorStyle.getPropertyValue('--drawer').trim(),
          surfaceToken: ancestorStyle.getPropertyValue('--surface').trim(),
          colorScheme: ancestorStyle.colorScheme });
      }
      return { background, backgroundLayers, opacity };
    };
    const authoredBackgrounds = (element) => {
      const matches = [];
      for (const sheet of document.styleSheets) {
        let rules;
        try { rules = sheet.cssRules; } catch { continue; }
        for (const rule of rules) {
          if (!rule.selectorText || !rule.style) continue;
          const background = rule.style.getPropertyValue('background') || rule.style.getPropertyValue('background-color');
          if (!background) continue;
          try {
            if (element.matches(rule.selectorText)) matches.push({ selector: rule.selectorText, background });
          } catch { /* Ignore selectors that cannot be evaluated against an element. */ }
        }
      }
      return matches;
    };
    for (const element of controls) {
      const style = getComputedStyle(element);
      const { background, backgroundLayers, opacity } = readEffectiveBackground(element);
      const foreground = parseColor(style.color);
      if (!foreground) { failures.push({ id: element.id, tag: element.tagName.toLowerCase(), reason: 'unparsed-foreground' }); continue; }
      const textColor = composite([...foreground.slice(0, 3), foreground[3] * opacity], background);
      const currentRatio = contrastRatio(textColor, background);
      if (currentRatio < 4.5) failures.push({ id: element.id, tag: element.tagName.toLowerCase(), ratio: currentRatio,
        foreground: style.color, background: style.backgroundColor, backgroundImage: style.backgroundImage,
        computedBackground: style.background,
        drawerToken: style.getPropertyValue('--drawer').trim(), colorScheme: style.colorScheme, backgroundLayers,
        authoredBackgrounds: authoredBackgrounds(element), appearance: style.appearance,
        forcedColorsActive: matchMedia('(forced-colors: active)').matches,
        forcedColorAdjust: style.getPropertyValue('forced-color-adjust') });
      if (element.matches('input, textarea') && element.placeholder) {
        const placeholder = parseColor(getComputedStyle(element, '::placeholder').color);
        if (placeholder) {
          const placeholderRatio = contrastRatio(composite(placeholder, background), background);
          if (placeholderRatio < 4.5) failures.push({ id: element.id, tag: element.tagName.toLowerCase(), placeholderRatio,
            placeholder: getComputedStyle(element, '::placeholder').color, background: style.backgroundColor,
            backgroundImage: style.backgroundImage, computedBackground: style.background,
            drawerToken: style.getPropertyValue('--drawer').trim(),
            colorScheme: style.colorScheme, backgroundLayers, authoredBackgrounds: authoredBackgrounds(element),
            appearance: style.appearance, forcedColorsActive: matchMedia('(forced-colors: active)').matches,
            forcedColorAdjust: style.getPropertyValue('forced-color-adjust') });
        }
      }
    }
    const textWalker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (textWalker.nextNode()) {
      const node = textWalker.currentNode;
      if (!node.textContent.trim()) continue;
      const element = node.parentElement;
      if (!element || element.closest('script, style, noscript, [aria-hidden="true"]')) continue;
      if (!hasVisibleAncestors(element)) continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      const rect = range.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) continue;
      const style = getComputedStyle(element);
      const { background, backgroundLayers, opacity } = readEffectiveBackground(element);
      const foreground = parseColor(style.color);
      if (!foreground) continue;
      visibleTextNodeCount += 1;
      const fontSize = Number.parseFloat(style.fontSize);
      const fontWeight = Number.parseInt(style.fontWeight, 10);
      const requiredRatio = fontSize >= 24 || (fontSize >= 18.66 && fontWeight >= 700) ? 3 : 4.5;
      const ratio = contrastRatio(composite([...foreground.slice(0, 3), foreground[3] * opacity], background), background);
      if (ratio < requiredRatio) textFailures.push({ id: element.id || null, tag: element.tagName.toLowerCase(), ratio,
        requiredRatio, foreground: style.color, background: style.backgroundColor,
        backgroundImage: style.backgroundImage, drawerToken: style.getPropertyValue('--drawer').trim(),
        primaryTextToken: style.getPropertyValue('--primary-text').trim(),
        secondaryTextToken: style.getPropertyValue('--secondary-text').trim(),
        activeAnimations: element.getAnimations().map((animation) => ({ playState: animation.playState,
          currentTime: animation.currentTime, transitionProperty: animation.transitionProperty ?? null,
          duration: animation.effect?.getTiming().duration ?? null })),
        transitionProperty: style.transitionProperty, transitionDuration: style.transitionDuration,
        colorScheme: style.colorScheme, backgroundLayers });
    }
    const indicators = [...document.querySelectorAll('input[type="checkbox"], input[type="radio"]')]
      .filter((element) => element.getClientRects().length > 0 && hasVisibleAncestors(element))
      .map((element) => {
        const style = getComputedStyle(element);
        const indicatorColor = parseColor(style.backgroundColor);
        const { background: surroundingBackground } = readEffectiveBackground(element.parentElement);
        const ratio = indicatorColor ? contrastRatio(composite(indicatorColor, surroundingBackground), surroundingBackground) : null;
        return { id: element.id || null, type: element.type, checked: element.checked,
          disabled: element.matches(':disabled'), ratio, foreground: style.backgroundColor,
          background: 'rgb(' + surroundingBackground.slice(0, 3).map(Math.round).join(', ') + ')' };
      });
    const indicatorContrast = { count: indicators.length,
      failures: indicators.filter((indicator) => !Number.isFinite(indicator.ratio) || indicator.ratio < 3) };
    const conversationIcons = [...document.querySelectorAll('#conversation-panel button.ui-button.icon-button')]
      .filter((element) => element.getClientRects().length > 0 && hasVisibleAncestors(element))
      .map((element) => {
        const style = getComputedStyle(element);
        return { id: element.id || null, background: style.backgroundColor, backgroundImage: style.backgroundImage,
          hovered: element.matches(':hover'), active: element.matches(':active') };
      });
    const rootStyle = getComputedStyle(document.documentElement);
    return { controlCount: controls.length, failures, visibleTextNodeCount, textFailures, indicatorContrast, conversationIcons,
      resolvedTheme: document.documentElement.dataset.theme,
      rootForeground: rootStyle.color,
      paletteTokens: { appBackground: rootStyle.getPropertyValue('--app-background').trim(),
        surface: rootStyle.getPropertyValue('--surface').trim(), drawer: rootStyle.getPropertyValue('--drawer').trim(),
        primaryText: rootStyle.getPropertyValue('--primary-text').trim(),
        secondaryText: rootStyle.getPropertyValue('--secondary-text').trim() } };
  };
  const themeSelect = document.querySelector('#gui-theme-select');
  const originalTheme = themeSelect.value;
  const originalResolvedTheme = document.documentElement.dataset.theme;
  const rootStyleBeforeAudit = getComputedStyle(document.documentElement);
  const originalPaletteTokens = ['app-background', 'drawer', 'primary-text', 'secondary-text']
    .map((token) => rootStyleBeforeAudit.getPropertyValue('--' + token).trim());
  const waitForTheme = (theme) => waitForDom(() => !themeSelect.disabled && themeSelect.value === theme
    && document.querySelector('#project-status').textContent === themeSavedMessage,
  { timeoutMs: 5000, events: ['change'] });
  const selectTheme = async (theme) => {
    const alreadySelected = themeSelect.value === theme;
    if (!alreadySelected) {
      themeSelect.value = theme;
      themeSelect.dispatchEvent(new Event('change', { bubbles: true }));
    }
    const saved = alreadySelected || await waitForTheme(theme);
    if (saved) {
      await settleThemeTransitions();
    }
    const resolvedMatches = theme === 'system' || document.documentElement.dataset.theme === theme;
    return saved && resolvedMatches;
  };
  const lightThemeApplied = await selectTheme('light');
  const settingsPanel = document.querySelector('#settings-panel');
  const settingsToggle = document.querySelector('#settings-view-toggle');
  const originalTab = document.querySelector('[data-settings-page][aria-selected="true"]');
  const displayDetails = document.querySelector('#display-settings-details');
  const displayWasOpen = displayDetails.open;
  const mainView = inspect();
  settingsToggle.click();
  document.querySelector('#settings-tab-display').click();
  displayDetails.open = true;
  flushLayout();
  const settingsView = inspect();
  const lightStates = await inspectStates();
  const darkThemeApplied = await selectTheme('dark');
  const darkSettingsView = inspect();
  const darkStates = await inspectStates();
  document.querySelector('#settings-close').click();
  flushLayout();
  const darkMainView = inspect();
  settingsToggle.click();
  flushLayout();
  const selectionRestored = await selectTheme(originalTheme);
  const restoredRootStyle = getComputedStyle(document.documentElement);
  const restoredPaletteTokens = ['app-background', 'drawer', 'primary-text', 'secondary-text']
    .map((token) => restoredRootStyle.getPropertyValue('--' + token).trim());
  const themeRestored = selectionRestored && document.documentElement.dataset.theme === originalResolvedTheme
    && JSON.stringify(restoredPaletteTokens) === JSON.stringify(originalPaletteTokens);
  displayDetails.open = displayWasOpen;
  originalTab?.click();
  document.querySelector('#settings-close').click();
  flushLayout();
  return { mainView, settingsView, darkMainView, darkSettingsView, lightStates, darkStates, lightThemeApplied, darkThemeApplied, themeRestored,
    viewRestored: settingsPanel.hidden };
}

export function assessGuiColorContrast(audit) {
  const views = ['mainView', 'settingsView', 'darkMainView', 'darkSettingsView'];
  const transparentConversationIcons = (icons) => Array.isArray(icons)
    && icons.some((icon) => icon.id === 'settings-view-toggle')
    && icons.some((icon) => icon.hovered === false && icon.active === false)
    && icons.every((icon) => typeof icon.hovered === 'boolean' && typeof icon.active === 'boolean'
      && (icon.hovered || icon.active
        || (icon.background === 'rgba(0, 0, 0, 0)' && icon.backgroundImage === 'none')));
  return Boolean(audit?.lightThemeApplied && audit.darkThemeApplied && audit.themeRestored && audit.viewRestored
    && assessGuiControlStateSamples(audit.lightStates) && assessGuiControlStateSamples(audit.darkStates)
    && views.every((name) => {
      const view = audit[name];
      return view?.controlCount > 0 && view.visibleTextNodeCount > 0
        && Array.isArray(view.failures) && view.failures.length === 0
        && Array.isArray(view.textFailures) && view.textFailures.length === 0
        && Array.isArray(view.indicatorContrast?.failures) && view.indicatorContrast.failures.length === 0
        && (name.toLowerCase().includes('settings') || transparentConversationIcons(view.conversationIcons))
        && (!name.toLowerCase().includes('settings') || view.indicatorContrast.count > 0);
    }));
}

// 失敗時は再現に必要な状態を残し、大量の祖先描画情報で原因が埋もれるのを防ぐ。
export function summarizeGuiColorContrast(audit) {
  const summarizeFailure = ({ id, tag, ratio, placeholderRatio, reason, foreground, background }) =>
    ({ id, tag, ratio, placeholderRatio, reason, foreground, background });
  const result = { lightThemeApplied: audit?.lightThemeApplied, darkThemeApplied: audit?.darkThemeApplied,
    themeRestored: audit?.themeRestored, viewRestored: audit?.viewRestored,
    lightStates: audit?.lightStates, darkStates: audit?.darkStates };
  for (const name of ['mainView', 'settingsView', 'darkMainView', 'darkSettingsView']) {
    const view = audit?.[name];
    result[name] = view && { controlCount: view.controlCount, visibleTextNodeCount: view.visibleTextNodeCount,
      failures: view.failures?.map(summarizeFailure), textFailures: view.textFailures?.map(summarizeFailure),
      indicatorContrast: { count: view.indicatorContrast?.count, failures: view.indicatorContrast?.failures },
      conversationIcons: view.conversationIcons?.filter((icon) =>
        !icon.hovered && !icon.active && (icon.background !== 'rgba(0, 0, 0, 0)' || icon.backgroundImage !== 'none')) };
  }
  return result;
}
// 実際の設定タブに状態を適用し、Chromiumの計算済み描画値を読む。
export async function inspectGuiControlStateSamples() {
  const tabs = [...document.querySelectorAll('#settings-navigation [role="tab"]')];
  const original = tabs.find((tab) => tab.getAttribute('aria-selected') === 'true');
  const target = tabs.find((tab) => tab !== original && !tab.disabled);
  if (!original || !target) throw new Error('Settings tabs are missing for state inspection.');
  const sample = () => {
    const style = getComputedStyle(target);
    return { visible: target.getClientRects().length > 0, foreground: style.color,
      background: style.backgroundColor, decoration: style.textDecorationLine, fontWeight: style.fontWeight,
      opacity: Number(style.opacity), disabled: target.disabled === true };
  };
  const settle = async () => {
    target.getBoundingClientRect();
    const transitions = target.getAnimations().filter((animation) => animation.playState === 'running'
      && Number.isFinite(animation.effect?.getComputedTiming().endTime));
    let timer;
    try {
      await Promise.race([
        Promise.all(transitions.map((animation) => animation.finished.catch(() => {}))),
        new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('Tab transitions did not settle.')), 4000); }),
      ]);
    } finally { clearTimeout(timer); }
  };
  const waitForState = async (predicate) => {
    await settle();
    let value = sample();
    const deadline = performance.now() + 4000;
    while (!predicate(value) && performance.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, 16));
      value = sample();
    }
    return value;
  };
  const differs = (left, right) => left.foreground !== right.foreground || left.decoration !== right.decoration
    || left.fontWeight !== right.fontWeight || left.background !== right.background || left.opacity !== right.opacity;
  const wasDisabled = target.disabled;
  try {
    await settle();
    const normal = sample();
    target.click();
    const selected = { ...await waitForState((value) => differs(value, normal)), selected: target.getAttribute('aria-selected') === 'true' };
    original.click();
    await settle();
    target.disabled = true;
    const disabled = await waitForState((value) => differs(value, normal));
    return { normal, selected, disabled };
  } finally {
    target.disabled = wasDisabled;
    original.click();
  }
}

export function assessGuiControlStateSamples(samples) {
  const valid = (sample) => sample?.visible === true && typeof sample.foreground === 'string'
    && /^(?:rgba?\(|color\(srgb )/u.test(sample.foreground) && typeof sample.background === 'string'
    && /^(?:rgba?\(|color\(srgb )/u.test(sample.background);
  return Boolean(valid(samples?.normal) && valid(samples?.selected) && valid(samples?.disabled)
    && samples.selected.selected === true && samples.disabled.disabled === true
    && (samples.normal.foreground !== samples.selected.foreground || samples.normal.background !== samples.selected.background
      || (typeof samples.selected.decoration === 'string' && samples.normal.decoration !== samples.selected.decoration)
      || (typeof samples.selected.fontWeight === 'string' && samples.normal.fontWeight !== samples.selected.fontWeight))
    && (samples.normal.foreground !== samples.disabled.foreground || samples.normal.background !== samples.disabled.background
      || samples.normal.opacity !== samples.disabled.opacity));
}

