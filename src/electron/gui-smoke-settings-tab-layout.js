const settingsPages = ['application', 'features', 'display', 'background', 'roleplay', 'structured-state', 'model-management', 'model-connection', 'media-generation', 'generation', 'mcp', 'command-policy', 'openapi', 'lan-web', 'web-search'];

export function shouldRunFullSettingsLayoutAudit(environment) {
  return environment?.ATARAXIA_FULL_LAYOUT_AUDIT === '1';
}

export function settingsRectanglesOverlap(first, second) {
  return Math.min(first.right, second.right) - Math.max(first.left, second.left) > 1
    && Math.min(first.bottom, second.bottom) - Math.max(first.top, second.top) > 1;
}

export function assessSettingsTabLayout(sample) {
  if (!sample?.restored || !Array.isArray(sample.pages) || sample.pages.length !== settingsPages.length) return false;
  return settingsPages.every((id) => {
    const matches = sample.pages.filter((page) => page.id === id);
    return matches.length === 1 && matches[0].selected === true && Array.isArray(matches[0].controls)
      && matches[0].controls.length > 0 && matches[0].controls.every((control) => control.reachable === true
        && Array.isArray(control.overlaps) && control.overlaps.length === 0)
      && Array.isArray(matches[0].textOverlaps) && matches[0].textOverlaps.length === 0;
  });
}

export function assessSettingsLayoutVariants(variants) {
  return Array.isArray(variants) && variants.length === 4
    && ['light', 'dark'].every((theme) => [1, 2].every((zoom) => {
      const matches = variants.filter((variant) => variant?.theme === theme && variant.zoom === zoom);
      if (matches.length !== 1) return false;
      const { viewport, layout } = matches[0];
      return Number.isFinite(viewport?.width) && viewport.width > 0
        && Number.isFinite(viewport?.height) && viewport.height > 0 && assessSettingsTabLayout(layout);
    }));
}

export function assessHiddenEnglishSettingsLayout(evidence) {
  return evidence?.visible === false && evidence.labelsVerified === true
    && typeof evidence.language === 'string' && /^en(?:-|$)/iu.test(evidence.language)
    && Boolean(evidence.zoomEvaluation) && assessSettingsLayoutVariants(evidence.settingsLayoutVariants);
}

export function summarizeSettingsLayoutFailures(variants) {
  return (variants ?? []).filter(({ layout }) => !assessSettingsTabLayout(layout)).map(({ theme, zoom, viewport, layout }) => ({
    theme, zoom, viewport, restored: layout?.restored,
    pages: (layout?.pages ?? []).filter((page) => !page.selected || page.textOverlaps.length
      || page.controls.some((control) => !control.reachable || control.overlaps.length)).map(({ id, selected, textOverlaps, controls }) => ({
      id, selected, textOverlaps, controls: controls.filter((control) => !control.reachable || control.overlaps.length),
    })),
  }));
}

// 配置検査ではテーマを外側で切り替え、各テーマ内で拡大率を巡回する。
export async function inspectGroupedSettingsVariants({ getTheme, setTheme, getZoom, setZoom, inspect }) {
  const originalTheme = await getTheme();
  const originalZoom = getZoom();
  const variants = [];
  try {
    for (const theme of ['light', 'dark']) {
      await setTheme(theme);
      for (const zoom of [1, 2]) {
        await setZoom(zoom);
        const { viewport, layout } = await inspect();
        variants.push({ theme, zoom, viewport, layout });
      }
    }
    return variants;
  } finally {
    try { await setZoom(originalZoom); }
    finally { await setTheme(originalTheme); }
  }
}

// 実際のテーマ属性を一時変更し、保存値には触れずに配置を測る。
export async function inspectSettingsThemeLayouts(inspectLayout, overlaps, zoom) {
  const root = document.documentElement;
  const original = root.dataset.theme;
  const variants = [];
  try {
    for (const theme of ['light', 'dark']) {
      root.dataset.theme = theme;
      // 非表示ウィンドウでも計算済みの配置を取得する。
      root.getBoundingClientRect();
      const layout = await inspectLayout(overlaps);
      variants.push({ theme: root.dataset.theme, zoom, viewport: { width: innerWidth, height: innerHeight }, layout });
    }
  } finally {
    if (original === undefined) delete root.dataset.theme;
    else root.dataset.theme = original;
    root.getBoundingClientRect();
  }
  return variants;
}

export async function inspectSettingsLayoutVariants(window) {
  const contents = window.webContents;
  const bounds = window.getBounds();
  const zoom = contents.getZoomFactor();
  const opened = await contents.executeJavaScript(`(() => {
    const panel = document.querySelector('#settings-panel');
    const wasHidden = panel.hidden;
    if (wasHidden) document.querySelector('#settings-view-toggle').click();
    return wasHidden;
  })()`, true);
  try {
    window.setSize(1024, 720);
    return await inspectGroupedSettingsVariants({
      getTheme: () => contents.executeJavaScript('document.documentElement.dataset.theme ?? null', true),
      setTheme: (theme) => contents.executeJavaScript(`(() => {
        const root = document.documentElement;
        if (${JSON.stringify(theme)} === null) delete root.dataset.theme;
        else root.dataset.theme = ${JSON.stringify(theme)};
        root.getBoundingClientRect();
      })()`, true),
      getZoom: () => contents.getZoomFactor(),
      setZoom: async (factor) => {
        contents.setZoomFactor(factor);
        await contents.executeJavaScript('new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))', true);
      },
      inspect: () => contents.executeJavaScript(`(async () => ({
        layout: await (${inspectSettingsTabLayout.toString()})((${settingsRectanglesOverlap.toString()})),
        viewport: { width: innerWidth, height: innerHeight }
      }))()`, true),
    });
  } finally {
    contents.setZoomFactor(zoom);
    window.setBounds(bounds);
    if (opened) await contents.executeJavaScript(`document.querySelector('#settings-close').click()`, true);
  }
}

export async function inspectUnthrottledSettingsLayoutVariants(window, inspect = inspectSettingsLayoutVariants) {
  const wasThrottled = window.webContents.getBackgroundThrottling();
  window.webContents.setBackgroundThrottling(false);
  try {
    return await inspect(window);
  } finally {
    window.webContents.setBackgroundThrottling(wasThrottled);
  }
}

// Chromium内で実行し、各タブの開示内も拡大状態で測定する。
export async function inspectSettingsTabLayout(overlaps) {
  const panel = document.querySelector('#settings-panel');
  const scrollport = document.scrollingElement;
  const tabs = [...document.querySelectorAll('#settings-navigation [role="tab"]')];
  const original = tabs.find((tab) => tab.getAttribute('aria-selected') === 'true');
  if (!panel || panel.hidden || !scrollport || !original) throw new Error('Settings layout audit requires an open settings view.');
  const scrollTop = scrollport.scrollTop;
  const scrollLeft = scrollport.scrollLeft;
  const disclosures = [...panel.querySelectorAll('details')].map((detail) => ({ detail, open: detail.open }));
  const pages = [];
  try {
    for (const tab of tabs) {
      tab.click();
      const id = tab.dataset.settingsPage;
      const page = [...panel.querySelectorAll('[data-settings-content]')].find((item) => item.dataset.settingsContent === id);
      if (!page || page.hidden || tab.getAttribute('aria-selected') !== 'true') throw new Error('Settings tab did not activate.');
      for (const detail of page?.querySelectorAll('details') ?? []) {
        if (!detail.open) detail.querySelector(':scope > summary')?.click();
      }
      page.getBoundingClientRect();
      const controls = [];
      const textNodes = [];
      const walker = document.createTreeWalker(page, NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) {
        const node = walker.currentNode;
        if (node.textContent.trim() && node.parentElement?.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })
            && !node.parentElement.closest('dialog:not([open]), script, style, select, textarea')) textNodes.push(node);
      }
      const textRects = textNodes.map((node) => {
        const value = node.textContent;
        const range = document.createRange();
        range.setStart(node, value.length - value.trimStart().length);
        range.setEnd(node, value.trimEnd().length);
        const parent = node.parentElement;
        const cell = parent.closest('.setup-feature-table :is(td, th)');
        const owner = cell ? `setup:${cell.parentElement.dataset.kind ?? 'header'}:${cell.cellIndex}:${parent.className || parent.tagName.toLowerCase()}`
          : parent.id || parent.tagName.toLowerCase();
        return { owner, rects: [...range.getClientRects()] };
      });
      const textOverlaps = [];
      for (let first = 0; first < textRects.length; first++) {
        for (let second = first + 1; second < textRects.length; second++) {
          if (textRects[first].rects.some((a) => textRects[second].rects.some((b) => overlaps(a, b)))) {
            textOverlaps.push([textRects[first].owner, textRects[second].owner]);
          }
        }
      }
      for (const control of page?.querySelectorAll('button, input, select, textarea, summary') ?? []) {
        if (!control.getClientRects().length
            || !control.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) continue;
        control.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' });
        const rect = control.getBoundingClientRect();
        const hit = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
        const reachable = rect.width > 0 && rect.height > 0
          && rect.left >= -1 && rect.right <= innerWidth + 1 && rect.top >= -1 && rect.bottom <= innerHeight + 1
          && (hit === control || control.contains(hit));
        const intersections = [];
        for (const node of textNodes) {
          if (control.contains(node)) continue;
          const range = document.createRange();
          range.selectNodeContents(node);
          for (const textRect of range.getClientRects()) {
            if (overlaps(rect, textRect)) intersections.push({ textOwner: node.parentElement.id || node.parentElement.tagName.toLowerCase(),
              labelFor: node.parentElement.getAttribute('for'), controlType: control.type || control.tagName.toLowerCase(),
              controlRect: { left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom },
              textRect: { left: textRect.left, top: textRect.top, right: textRect.right, bottom: textRect.bottom } });
          }
        }
        controls.push({ id: control.id || control.tagName.toLowerCase(), reachable, overlaps: intersections,
          ...(!reachable ? { rect: { left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom },
            viewport: { width: innerWidth, height: innerHeight }, hit: hit?.id || hit?.tagName || null } : {}) });
      }
      pages.push({ id, selected: tab.getAttribute('aria-selected') === 'true' && page?.hidden === false, controls, textOverlaps });
    }
  } finally {
    for (const { detail, open } of disclosures.reverse()) {
      if (detail.open !== open) detail.querySelector(':scope > summary')?.click();
    }
    original.click();
    panel.getBoundingClientRect();
    scrollport.scrollTo({ top: scrollTop, left: scrollLeft, behavior: 'instant' });
    scrollport.getBoundingClientRect();
  }
  return { pages, restored: original.getAttribute('aria-selected') === 'true'
    && disclosures.every(({ detail, open }) => detail.open === open)
    && Math.abs(scrollport.scrollTop - scrollTop) <= 1 && Math.abs(scrollport.scrollLeft - scrollLeft) <= 1 };
}

export async function inspectPlanSettings() {
function inspectSettingsSelectFieldLayouts() {
  const nav = document.querySelector('#settings-navigation');
  const original = nav.querySelector('[role="tab"][aria-selected="true"]');
  const originalChild = nav.querySelector('[data-settings-subpage-button][aria-current="page"]')?.dataset.settingsSubpageButton;
  const scroll = document.scrollingElement, top = scroll.scrollTop, left = scroll.scrollLeft;
  const failures = [];
  let count = 0;
  try {
    for (const tab of [...nav.querySelectorAll('[role="tab"]')]) {
      tab.click();
      const children = [...nav.querySelectorAll('[data-settings-subpage-button]')].map(button => button.dataset.settingsSubpageButton);
      const previous = nav.querySelector('[data-settings-subpage-button][aria-current="page"]')?.dataset.settingsSubpageButton;
      for (const child of children.length ? children : [null]) {
        if (child) nav.querySelector('[data-settings-subpage-button="' + child + '"]')?.click();
        const page = document.querySelector('[data-settings-content="' + tab.dataset.settingsPage + '"]');
        for (const select of page.querySelectorAll('select')) {
          if (!select.getClientRects().length || !select.checkVisibility({ checkVisibilityCSS: true })) continue;
          const label = [...select.labels].find(item => item.getClientRects().length && item.checkVisibility({ checkVisibilityCSS: true }));
          if (!label) continue;
          const field = label.closest('.ui-field, .display-setting-control');
          if (!field || !field.contains(select)) { failures.push(select.id); continue; }
          let labelRect = label.getBoundingClientRect();
          if (label === field && label.querySelector('.ui-label')) {
            labelRect = label.querySelector('.ui-label').getBoundingClientRect();
          } else if (label === field) {
            const text = [...label.childNodes].find(node => node.nodeType === Node.TEXT_NODE && node.textContent.trim());
            if (!text) { failures.push(select.id); continue; }
            const range = document.createRange(); range.selectNodeContents(text); labelRect = range.getBoundingClientRect();
          }
          const control = select.closest('.select-file-control') ?? select;
          const rect = control.getBoundingClientRect(), width = field.getBoundingClientRect().width;
          const gap = parseFloat(getComputedStyle(field).columnGap) || 0;
          const min = 12 * parseFloat(getComputedStyle(document.documentElement).fontSize);
          const fits = labelRect.width + min + gap <= width;
          const sameRow = Math.min(labelRect.bottom, rect.bottom) - Math.max(labelRect.top, rect.top) > 1;
          if ((fits && (!sameRow || labelRect.right > rect.left + 1)) || (!sameRow && rect.top < labelRect.bottom - 1)) failures.push(select.id);
          if (getComputedStyle(field).gridTemplateColumns.startsWith('subgrid')) {
            for (const sibling of field.parentElement.querySelectorAll(':scope > .ui-field')) {
              if (!sibling.getClientRects().length || !getComputedStyle(sibling).gridTemplateColumns.startsWith('subgrid')) continue;
              const siblingLabel = sibling.querySelector(':scope > label');
              const siblingControl = sibling.querySelector(':scope > :is(select, input, .select-file-control)');
              if (!siblingLabel || !siblingControl) continue;
              const l = siblingLabel.getBoundingClientRect(), c = siblingControl.getBoundingClientRect();
              if (Math.min(l.bottom, c.bottom) - Math.max(l.top, c.top) > 1 && sameRow && Math.abs(c.left - rect.left) > 1) failures.push(select.id + ': alignment');
            }
          }
          count++;
        }
      }
      if (previous) nav.querySelector('[data-settings-subpage-button="' + previous + '"]')?.click();
    }
  } finally {
    original?.click();
    if (originalChild) nav.querySelector('[data-settings-subpage-button="' + originalChild + '"]')?.click();
    scroll.scrollTo({ top, left, behavior: 'instant' });
  }
  if (count < 30 || failures.length) throw new Error('Settings select layout failed: ' + JSON.stringify({ count, failures }));
  return true;
}

  const selectFieldLayouts = await inspectSettingsSelectFieldLayouts();
  const find = selector => document.querySelector(selector);
  const wait = async predicate => {
    const deadline = Date.now() + 5000;
    while (!predicate()) {
      if (Date.now() > deadline) throw new Error('Settings feature state timed out.');
      await new Promise(resolve => setTimeout(resolve, 25));
    }
  };
  const original = find('#settings-navigation [role="tab"][aria-selected="true"]');
  try {
    find('#settings-tab-model-connection').click();
    const child = find('#settings-navigation .settings-subpage');
    const modelButton = find('#text-model-install');
    const navigationTextOnly = Boolean(child && ['none', 'normal'].includes(getComputedStyle(child, '::before').content));
    const modelActionIcon = Boolean(modelButton && getComputedStyle(modelButton, '::before').maskImage !== 'none');
    find('[data-settings-subpage-button="runtime"]').click();
    await wait(() => !find('#startup-parameter-add').disabled);
    const parameterJson = find('#koboldcpp-startup-parameters'), originalParameters = parameterJson.value;
    const parameterRows = find('#startup-parameter-rows'), initialRows = parameterRows.children.length;
    find('#startup-parameter-add').click();
    const parameterRow = parameterRows.lastElementChild;
    const fields = [...parameterRow.querySelectorAll('input, select')];
    const header = parameterRows.previousElementSibling;
    const parameterLayout = parameterRows.children.length === initialRows + 1
      && header && !header.hidden && fields.length === 2
      && Math.abs(fields[0].getBoundingClientRect().top - fields[1].getBoundingClientRect().top) < 2
      && parameterRow.querySelector('[data-icon="trash"]')?.getAttribute('aria-label');
    parameterRow.querySelector('[data-icon="trash"]').click();
    parameterJson.value = originalParameters;
    const panels = [...document.querySelectorAll('[data-local-runtime-backend]')];
    const hidden = panels.map(panel => panel.hidden);
    try {
      panels.forEach(panel => { panel.hidden = panel.dataset.localRuntimeBackend !== 'llama-cpp'; });
      const llamaRows = find('#llama-startup-parameter-rows'), llamaJson = find('#llama-startup-parameters');
      const originalLlama = llamaJson.value, count = llamaRows.children.length;
      const llamaBuild = find('#llama-cpp-build'), originalBuild = llamaBuild.value;
      llamaBuild.value = 'auto';
      llamaBuild.dispatchEvent(new Event('change', { bubbles: true }));
      const automaticBuildAvailable = llamaBuild.value === 'auto';
      llamaBuild.value = originalBuild;
      llamaBuild.dispatchEvent(new Event('change', { bubbles: true }));
      find('#llama-startup-parameter-add').click();
      const row = llamaRows.lastElementChild, inputs = [...row.querySelectorAll('input, select')];
        const llamaStatus = find('#llama-cpp-status');
        const llamaIndicator = find('#llama-cpp-indicator');
        const valid = automaticBuildAvailable && llamaRows.children.length === count + 1 && !llamaRows.previousElementSibling.hidden
          && !document.querySelector('[data-config-path="llama_cpp.managed"]')
          && llamaStatus.dataset.persistentStatus === 'true' && llamaStatus.getAttribute('role') === 'status'
          && Boolean(find('#llama-cpp-status-text').textContent.trim()) && Boolean(llamaIndicator.dataset.state)
        && inputs.length === 2 && Math.abs(inputs[0].getBoundingClientRect().top - inputs[1].getBoundingClientRect().top) < 2
        && find('#llama-cpp-toggle').getClientRects().length > 0;
      row.querySelector('[data-icon="trash"]').click();
      llamaJson.value = originalLlama;
      if (!valid) throw new Error('llama.cpp startup parameter layout is invalid.');
    } finally {
      panels.forEach((panel, index) => { panel.hidden = hidden[index]; });
    }
    find('#settings-tab-roleplay').click();
    await wait(() => document.querySelectorAll('#roleplay-profiles [data-roleplay-kind]').length === 2);
    const roleplay = [...document.querySelectorAll('#roleplay-profiles [data-roleplay-kind]')];
    const roleplayGap = roleplay.length === 2 && roleplay[0].parentElement === roleplay[1].parentElement
      && parseFloat(getComputedStyle(roleplay[0].parentElement).rowGap) > 0;
    const roleplayAddLast = roleplay.every(group => group.lastElementChild?.matches('[data-roleplay-add]'));
    find('#settings-tab-openapi').click();
    const scheme = find('#openapi-credential-scheme');
    const oldScheme = scheme.value;
    scheme.value = '';
    scheme.dispatchEvent(new Event('input', { bubbles: true }));
    await wait(() => find('#openapi-credential-save').disabled && find('#openapi-credential-delete').disabled);
    const emptyCredentialDisabled = !find('#openapi-credential-status').textContent.trim();
    scheme.value = oldScheme;
    scheme.dispatchEvent(new Event('input', { bubbles: true }));
    find('#settings-tab-lan-web').click();
    await wait(() => find('#lan-web-status').textContent.trim().length > 0);
    const stopped = find('#lan-web-stop').disabled;
    const rows = find('#lan-web-addresses');
    const before = rows.children.length;
    find('#lan-web-add').click();
    const added = rows.children.length === before + 1;
    const first = rows.lastElementChild;
    find('#lan-web-add').click();
    const second = rows.lastElementChild;
    const transfer = new DataTransfer();
    first.querySelector('.settings-reorder-handle').dispatchEvent(new DragEvent('dragstart', { bubbles: true, dataTransfer: transfer }));
    second.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: transfer }));
    const dragTargetHighlighted = second.classList.contains('settings-reorder-over');
    second.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: transfer }));
    const reordered = rows.lastElementChild === first;
    rows.lastElementChild.querySelector('button:not(.settings-reorder-handle)').click();
    rows.lastElementChild.querySelector('button:not(.settings-reorder-handle)').click();
    const removed = rows.children.length === before;
    return { selectFieldLayouts, roleplayGap, emptyCredentialDisabled, stopped, added, reordered, removed,
      navigationTextOnly, modelActionIcon, dragTargetHighlighted, parameterLayout: Boolean(parameterLayout), roleplayAddLast };
  } finally { original?.click(); }
}
