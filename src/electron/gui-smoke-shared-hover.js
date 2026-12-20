import { equalRowHoverRectangles } from './gui-smoke-row-hover.js';

const requiredViews = ['projects', 'conversation', 'settings', 'dialogs', 'menus'];

// 対象からルートへの経路を比較し、共有祖先の疑似状態を維持する。
export function planHoverStateChange(previous, next) {
  const valid = (chain) => Array.isArray(chain) && chain.every((index) => Number.isSafeInteger(index) && index >= 0)
    && new Set(chain).size === chain.length;
  if (!valid(previous) || !valid(next)) throw new TypeError('ホバー経路が不正です。');
  let shared = 0;
  while (shared < previous.length && shared < next.length
      && previous[previous.length - 1 - shared] === next[next.length - 1 - shared]) shared++;
  return { release: previous.slice(0, previous.length - shared),
    apply: next.slice(0, next.length - shared).reverse() };
}

export function assessHoverObservationEquivalence(direct, framed, expectedChanges) {
  return Number.isSafeInteger(expectedChanges) && expectedChanges >= 0
    && Number.isSafeInteger(direct?.measured) && direct.measured > 0 && direct.measured === framed?.measured
    && direct.restored === true && framed.restored === true
    && Array.isArray(direct.changed) && Array.isArray(framed.changed)
    && direct.changed.length === expectedChanges && JSON.stringify(direct.changed) === JSON.stringify(framed.changed);
}

export function summarizeHoverAuditTiming(measurements) {
  const keys = ['total_ms', 'renderer_ms', 'debugger_ms', 'observation_ms'];
  const result = { samples: 0, missing: 0, ...Object.fromEntries(keys.map((key) => [key, 0])) };
  for (const measurement of measurements) {
    const timing = measurement?.timing;
    if (!timing || keys.some((key) => !Number.isSafeInteger(timing[key]) || timing[key] < 0)) {
      result.missing++;
      continue;
    }
    result.samples++;
    for (const key of keys) result[key] += timing[key];
  }
  return result;
}

export function assessSharedHoverLayouts(views) {
  return requiredViews.every((view) => Number.isSafeInteger(views?.[view]?.measured)
    && views[view].measured > 0 && Array.isArray(views[view].changed)
    && views[view].changed.length === 0 && views[view].restored === true);
}

// 合成画面の共有コントロールに Chromium の疑似状態を適用し、周囲の矩形を比較する。
async function inspectView(webContents, selector, { waitForFrames = false } = {}) {
  const debuggerPort = webContents.debugger;
  if (debuggerPort.isAttached()) throw new Error('Hover audit requires an unattached debugger.');
  const started = performance.now();
  let rendererMs = 0;
  let debuggerMs = 0;
  let observationMs = 0;
  const timed = async (operation, record) => {
    const begin = performance.now();
    try { return await operation(); } finally { record(performance.now() - begin); }
  };
  const evaluate = (source) => timed(() => webContents.executeJavaScript(source, true), (ms) => { rendererMs += ms; });
  const send = (method, params) => timed(() => debuggerPort.sendCommand(method, params), (ms) => { debuggerMs += ms; });
  debuggerPort.attach('1.3');
  try {
    await evaluate('new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))');
    await send('DOM.enable');
    await send('CSS.enable');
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
    const { root } = await send('DOM.getDocument', { depth: -1 });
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
    const active = new Map();
    let previous = [];
    try {
      for (const chain of targets) {
        const update = planHoverStateChange(previous, chain);
        for (const index of update.release) {
          const nodeId = active.get(index);
          if (!nodeId) throw new Error('Hover audit active node missing.');
          await send('CSS.forcePseudoState', { nodeId, forcedPseudoClasses: [] });
          active.delete(index);
        }
        for (const index of update.apply) {
          const nodeId = byIndex.get(index);
          if (!nodeId) throw new Error('Hover audit node missing.');
          // 呼び出し失敗時も解除を試みられるよう、送信前に記録する。
          active.set(index, nodeId);
          await send('CSS.forcePseudoState', { nodeId, forcedPseudoClasses: ['hover'] });
        }
        previous = chain;
        const observation = await timed(() => evaluate(`(async () => {
          ${waitForFrames ? 'await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));' : ''}
          const audit = window.__ataraxiaSharedHoverAudit;
          // 矩形の読み取りで疑似状態のスタイルと配置を同期的に確定する。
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
        })()`), (ms) => { observationMs += ms; });
        if (!equalRowHoverRectangles(baseline, observation.initial) || !equalRowHoverRectangles(baseline, observation.settled)) {
          changed.push({ controlIndex: chain[0] });
        }
      }
    } finally {
      const errors = [];
      for (const nodeId of [...active.values()].reverse()) {
        try { await send('CSS.forcePseudoState', { nodeId, forcedPseudoClasses: [] }); }
        catch (error) { errors.push(error); }
      }
      if (errors.length) throw new AggregateError(errors, 'Hover audit state could not be cleared.');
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
      timing: { total_ms: Math.round(performance.now() - started), renderer_ms: Math.round(rendererMs),
        debugger_ms: Math.round(debuggerMs), observation_ms: Math.round(observationMs) },
      restored: restored.focusUnchanged && rectanglesRestored };
  } finally {
    await evaluate(`(() => {
      for (const node of window.__ataraxiaSharedHoverAudit?.nodes ?? []) node.removeAttribute('data-ataraxia-hover-audit');
      delete window.__ataraxiaSharedHoverAudit;
    })()`).catch(() => {});
    debuggerPort.detach();
  }
}

async function verifyHoverObservationOnSyntheticControls(webContents) {
  const evaluate = (source) => webContents.executeJavaScript(source, true);
  // 合成要素だけに適用し、製品のCSPと共有スタイルは変更しない。
  const cssKey = await webContents.insertCSS(`
    #ataraxia-hover-probe{position:fixed!important;left:-10000px!important;top:0!important;width:200px!important;height:140px!important;}
    #ataraxia-hover-probe button{display:block!important;box-sizing:border-box!important;width:60px!important;height:20px!important;}
    #ataraxia-hover-probe .static button:hover,#ataraxia-hover-probe .animated button:hover{width:120px!important;}
    #ataraxia-hover-probe .animated button{transition:width 120ms linear!important;}`);
  let created = false;
  try {
    await evaluate(`(() => {
    if (document.getElementById('ataraxia-hover-probe')) throw new Error('Hover probe already exists.');
    const root = document.createElement('div');
    root.id = 'ataraxia-hover-probe';
    for (const kind of ['static', 'animated', 'unchanged']) {
      const scope = document.createElement('div');
      scope.className = kind;
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = kind;
      scope.append(button);
      root.append(scope);
    }
    document.body.append(root);
  })()`);
    created = true;
    for (const [kind, expected] of [['static', 1], ['animated', 1], ['unchanged', 0]]) {
      const selector = '#ataraxia-hover-probe .' + kind;
      const direct = await inspectView(webContents, selector);
      const framed = await inspectView(webContents, selector, { waitForFrames: true });
      if (!assessHoverObservationEquivalence(direct, framed, expected)) {
        throw new Error('Hover observation comparison failed: ' + JSON.stringify({ kind, direct, framed }));
      }
    }
  } finally {
    try { if (created) await evaluate("document.getElementById('ataraxia-hover-probe')?.remove()"); }
    finally { await webContents.removeInsertedCSS(cssKey); }
  }
}

export async function inspectSharedHoverLayouts(webContents) {
  await verifyHoverObservationOnSyntheticControls(webContents);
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
      changed: measurements.flatMap((item) => item.changed), restored: measurements.every((item) => item.restored),
      timing: summarizeHoverAuditTiming(measurements) };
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
    timing: summarizeHoverAuditTiming(dialogMeasurements), visited: dialogs.length };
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
    timing: summarizeHoverAuditTiming(menuMeasurements),
    restorationFailures: menuMeasurements.flatMap((item, index) => item.restored ? []
      : [{ index, focusUnchanged: item.focusUnchanged, rectanglesRestored: item.rectanglesRestored }]),
    visited: popovers };
  return views;
}
