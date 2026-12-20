import { equalRowHoverRectangles } from './gui-smoke-row-hover.js';

const requiredViews = ['projects', 'conversation', 'settings', 'dialogs', 'menus'];

export function assessSharedHoverLayouts(views) {
  return requiredViews.every((view) => Number.isSafeInteger(views?.[view]?.measured)
    && views[view].measured > 0 && Array.isArray(views[view].changed)
    && views[view].changed.length === 0 && views[view].restored === true);
}

// 合成画面の共有コントロールに Chromium の疑似状態を適用し、周囲の矩形を比較する。
async function inspectView(webContents, selector) {
  const debuggerPort = webContents.debugger;
  if (debuggerPort.isAttached()) throw new Error('Hover audit requires an unattached debugger.');
  const evaluate = (source) => webContents.executeJavaScript(source, true);
  debuggerPort.attach('1.3');
  try {
    await evaluate('new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))');
    await debuggerPort.sendCommand('DOM.enable');
    await debuggerPort.sendCommand('CSS.enable');
    const targets = await evaluate(`(() => {
      const scope = document.querySelector(${JSON.stringify(selector)});
      if (!scope) throw new Error('Hover audit scope missing.');
      const controls = [...scope.querySelectorAll('button, input, select, textarea, summary, [role="tab"], [role="menuitem"]')]
        .filter((element) => {
          const rect = element.getBoundingClientRect(), style = getComputedStyle(element);
          return rect.width > 0 && rect.height > 0 && style.visibility !== 'hidden'
            && !element.closest('[hidden]') && element.type !== 'hidden';
        });
      const nodes = [...new Set([scope, ...controls.flatMap((control) => {
        const chain = [];
        for (let node = control; node && node !== document.documentElement; node = node.parentElement) chain.push(node);
        return chain;
      })])];
      nodes.forEach((node, index) => node.setAttribute('data-ataraxia-hover-audit', String(index)));
      const rect = (node) => {
        const { x, y, width, height } = node.getBoundingClientRect();
        return { x, y, width, height };
      };
      const chains = controls.map((control) => {
        const chain = [];
        for (let node = control; node && node !== document.documentElement; node = node.parentElement) chain.push(nodes.indexOf(node));
        return chain;
      });
      window.__ataraxiaSharedHoverAudit = { nodes, rect, baseline: nodes.map(rect), focus: document.activeElement };
      return chains;
    })()`);
    const { root } = await debuggerPort.sendCommand('DOM.getDocument', { depth: -1 });
    const byIndex = new Map();
    const visit = (node) => {
      const attributes = node.attributes ?? [];
      const index = attributes.indexOf('data-ataraxia-hover-audit');
      if (index >= 0) byIndex.set(Number(attributes[index + 1]), node.nodeId);
      for (const child of node.children ?? []) visit(child);
    };
    visit(root);
    const baseline = await evaluate('window.__ataraxiaSharedHoverAudit.baseline');
    const changed = [];
    for (const chain of targets) {
      const applied = [];
      try {
        for (const index of chain) {
          const nodeId = byIndex.get(index);
          if (!nodeId) throw new Error('Hover audit node missing.');
          await debuggerPort.sendCommand('CSS.forcePseudoState', { nodeId, forcedPseudoClasses: ['hover'] });
          applied.push(nodeId);
        }
        const observation = await evaluate(`(async () => {
          await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
          const audit = window.__ataraxiaSharedHoverAudit;
          const initial = audit.nodes.map(audit.rect);
          const layoutTransitions = audit.nodes.flatMap((node) => node.getAnimations())
            .filter((animation) => animation.playState === 'running' && typeof animation.transitionProperty === 'string'
              && /^(?:width|height|min-|max-|margin|padding|border.*width|top|right|bottom|left|inset|gap|row-gap|column-gap|grid-|flex|transform)/u.test(animation.transitionProperty));
          let timeout;
          try {
            await Promise.race([
              Promise.all(layoutTransitions.map((animation) => animation.finished.catch(() => {}))),
              new Promise((_, reject) => { timeout = setTimeout(() => reject(new Error('Hover layout transition did not settle.')), 3000); }),
            ]);
          } finally { clearTimeout(timeout); }
          return { initial, settled: audit.nodes.map(audit.rect) };
        })()`);
        if (!equalRowHoverRectangles(baseline, observation.initial) || !equalRowHoverRectangles(baseline, observation.settled)) {
          changed.push({ controlIndex: chain[0] });
        }
      } finally {
        for (const nodeId of applied.reverse()) {
          await debuggerPort.sendCommand('CSS.forcePseudoState', { nodeId, forcedPseudoClasses: [] });
        }
      }
    }
    const restored = await evaluate(`(async () => {
      const audit = window.__ataraxiaSharedHoverAudit;
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      const transitions = audit.nodes.flatMap((node) => node.getAnimations())
        .filter((animation) => animation.playState === 'running' && typeof animation.transitionProperty === 'string'
          && /^(?:width|height|min-|max-|margin|padding|border.*width|top|right|bottom|left|inset|gap|row-gap|column-gap|grid-|flex|transform)/u.test(animation.transitionProperty));
      let timeout;
      try {
        await Promise.race([
          Promise.all(transitions.map((animation) => animation.finished.catch(() => {}))),
          new Promise((_, reject) => { timeout = setTimeout(() => reject(new Error('Hover restoration did not settle.')), 3000); }),
        ]);
      } finally { clearTimeout(timeout); }
      return { rectangles: audit.nodes.map(audit.rect), baseline: audit.baseline, focusUnchanged: document.activeElement === audit.focus };
    })()`);
    const rectanglesRestored = equalRowHoverRectangles(restored.baseline, restored.rectangles);
    return { measured: targets.length, changed, focusUnchanged: restored.focusUnchanged, rectanglesRestored,
      restored: restored.focusUnchanged && rectanglesRestored };
  } finally {
    await evaluate(`(() => {
      for (const node of window.__ataraxiaSharedHoverAudit?.nodes ?? []) node.removeAttribute('data-ataraxia-hover-audit');
      delete window.__ataraxiaSharedHoverAudit;
    })()`).catch(() => {});
    debuggerPort.detach();
  }
}

export async function inspectSharedHoverLayouts(webContents) {
  const click = (selector) => webContents.executeJavaScript(`document.querySelector(${JSON.stringify(selector)})?.click()`, true);
  const waitFor = async (expression) => {
    const deadline = Date.now() + 5000;
    while (Date.now() < deadline) {
      if (await webContents.executeJavaScript(expression, true)) return;
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
    throw new Error('Hover audit view did not open: ' + expression);
  };
  const views = {};
  views.projects = await inspectView(webContents, '#project-sidebar');
  views.conversation = await inspectView(webContents, '#conversation-panel');
  try {
    await click('#settings-view-toggle');
    await waitFor("!document.querySelector('#settings-panel').hidden");
    const tabs = await webContents.executeJavaScript(`[...document.querySelectorAll('#settings-tab-list [role="tab"]')]
      .map((tab) => ({ id: tab.id, selected: tab.getAttribute('aria-selected') === 'true' }))`, true);
    const measurements = [];
    try {
      for (const tab of tabs) {
        await click('#' + tab.id);
        await waitFor(`document.getElementById(${JSON.stringify(tab.id)})?.getAttribute('aria-selected') === 'true'`);
        measurements.push(await inspectView(webContents, '#settings-panel'));
      }
    } finally {
      const original = tabs.find((tab) => tab.selected);
      if (original) await click('#' + original.id);
    }
    views.settings = { measured: measurements.reduce((sum, item) => sum + item.measured, 0),
      changed: measurements.flatMap((item) => item.changed), restored: measurements.every((item) => item.restored) };
  } finally { await click('#settings-close'); }
  const dialogs = await webContents.executeJavaScript("[...document.querySelectorAll('dialog')].map((dialog) => dialog.id)", true);
  const dialogMeasurements = [];
  for (const id of dialogs) {
    if (!id) throw new Error('Hover audit requires identified dialogs.');
    const selector = '[id=' + JSON.stringify(id) + ']';
    await webContents.executeJavaScript(`(() => {
      const dialog = document.querySelector(${JSON.stringify(selector)});
      if (!dialog || dialog.open) throw new Error('Hover audit requires a closed dialog.');
      dialog.__hoverAuditHidden = dialog.hidden;
      dialog.hidden = false;
      dialog.showModal();
    })()`, true);
    try {
      dialogMeasurements.push(await inspectView(webContents, selector));
    } finally {
      await webContents.executeJavaScript(`(() => {
        const dialog = document.querySelector(${JSON.stringify(selector)});
        dialog.close();
        dialog.hidden = dialog.__hoverAuditHidden;
        delete dialog.__hoverAuditHidden;
      })()`, true);
    }
  }
  views.dialogs = { measured: dialogMeasurements.reduce((sum, item) => sum + item.measured, 0),
    changed: dialogMeasurements.flatMap((item) => item.changed), restored: dialogMeasurements.every((item) => item.restored),
    visited: dialogs.length };
  const popovers = await webContents.executeJavaScript(`(() => {
    const elements = [...document.querySelectorAll('[popover]')];
    if (elements.some((element) => element.matches(':popover-open'))) throw new Error('Hover audit requires closed popovers.');
    elements.forEach((element, index) => element.setAttribute('data-ataraxia-popover-audit', String(index)));
    return elements.length;
  })()`, true);
  const menuMeasurements = [];
  try {
    for (let index = 0; index < popovers; index++) {
      const selector = '[data-ataraxia-popover-audit="' + index + '"]';
      await webContents.executeJavaScript(`document.querySelector(${JSON.stringify(selector)}).showPopover()`, true);
      try { menuMeasurements.push(await inspectView(webContents, selector)); }
      finally { await webContents.executeJavaScript(`document.querySelector(${JSON.stringify(selector)})?.hidePopover()`, true); }
    }
  } finally {
    await webContents.executeJavaScript("[...document.querySelectorAll('[data-ataraxia-popover-audit]')].forEach((element) => element.removeAttribute('data-ataraxia-popover-audit'))", true);
  }
  views.menus = { measured: menuMeasurements.reduce((sum, item) => sum + item.measured, 0),
    changed: menuMeasurements.flatMap((item) => item.changed), restored: menuMeasurements.every((item) => item.restored),
    restorationFailures: menuMeasurements.flatMap((item, index) => item.restored ? []
      : [{ index, focusUnchanged: item.focusUnchanged, rectanglesRestored: item.rectanglesRestored }]),
    visited: popovers };
  return views;
}
