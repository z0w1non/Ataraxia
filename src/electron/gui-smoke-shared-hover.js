import { equalRowHoverRectangles } from './gui-smoke-row-hover.js';

const requiredViews = ['projects', 'conversation', 'settings', 'dialogs', 'menus'];

// 失敗時の幾何差分だけを記録し、表示文言や要素内容を収集しない。
export function summarizeHoverGeometryMismatch(before, after) {
  if (!Array.isArray(before) || !Array.isArray(after) || before.length !== after.length || !before.length) {
    return { reason: 'shape' };
  }
  for (let index = 0; index < before.length; index++) {
    for (const key of ['x', 'y', 'width', 'height']) {
      const a = before[index]?.[key], b = after[index]?.[key];
      if (!Number.isFinite(a) || !Number.isFinite(b)) return { reason: 'nonfinite', index, key };
      if (Math.abs(a - b) > 1) return { reason: 'geometry', index, key,
        before: Math.round(a * 100) / 100, after: Math.round(b * 100) / 100 };
    }
  }
  return null;
}

// 信頼された監査条件をレンダラー内で待ち、状態確認ごとのIPCを省く。
export function createHoverStateWaitSource(expression, timeoutMs = 5000) {
  if (typeof expression !== 'string' || !expression.trim() || expression.length > 4096
      || !Number.isSafeInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 60_000) {
    throw new TypeError('ホバー状態の待機条件または期限が不正です。');
  }
  return `new Promise((resolve, reject) => {
    const predicate = () => (${expression});
    let frame;
    const cleanup = () => { clearTimeout(timer); if (frame !== undefined) cancelAnimationFrame(frame); };
    const timer = setTimeout(() => { cleanup(); reject(new Error('Hover audit view did not open.')); }, ${timeoutMs});
    const check = () => {
      try {
        if (predicate()) { cleanup(); resolve(true); }
        else frame = requestAnimationFrame(check);
      } catch (error) { cleanup(); reject(error); }
    };
    check();
  })`;
}

// CDPの文書順とレンダラー側の対象順を照合してから識別子を使用する。
export function mapHoverDebuggerNodes(indices, nodeIds) {
  if (!Array.isArray(indices) || !Array.isArray(nodeIds) || indices.length !== nodeIds.length
      || indices.some((index) => !Number.isSafeInteger(index) || index < 0)
      || nodeIds.some((id) => !Number.isSafeInteger(id) || id < 1)
      || new Set(indices).size !== indices.length || new Set(nodeIds).size !== nodeIds.length) {
    throw new TypeError('ホバー監査の文書識別子が不正です。');
  }
  return new Map(indices.map((index, position) => [index, nodeIds[position]]));
}

// 全件観測から再利用候補の検出差を評価する。実際の監査は省略しない。
export function assessRepeatedHoverObservations(observations) {
  if (!Array.isArray(observations)) throw new TypeError('ホバー観測が不正です。');
  const seen = new Map();
  let selected = 0, repeated = 0, mismatched = 0;
  for (const observation of observations) {
    if (!Number.isSafeInteger(observation?.identity) || observation.identity < 0
        || typeof observation.signature !== 'string' || !observation.signature
        || typeof observation.changed !== 'boolean'
        || (observation.exception !== undefined && typeof observation.exception !== 'boolean')) {
      throw new TypeError('ホバー観測が不正です。');
    }
    const key = JSON.stringify([observation.identity, observation.signature]);
    if (!observation.exception && seen.has(key)) {
      repeated++;
      if (seen.get(key) !== observation.changed) mismatched++;
    } else {
      selected++;
      if (!observation.exception) seen.set(key, observation.changed);
    }
  }
  return { total: observations.length, selected, repeated, mismatched };
}

// 同じ構造の先頭を代表とし、明示された例外は必ず個別に残す。
export function selectHoverRepresentatives(targets) {
  if (!Array.isArray(targets)) throw new TypeError('ホバー対象が不正です。');
  const seenNodes = new Set(), signatures = new Set(), selected = [];
  for (const target of targets) {
    if (!target || typeof target.signature !== 'string' || !target.signature
      || !Number.isSafeInteger(target.nodeIndex) || target.nodeIndex < 0 || seenNodes.has(target.nodeIndex)) {
      throw new TypeError('ホバー対象が不正です。');
    }
    seenNodes.add(target.nodeIndex);
    if (target.exception === true || !signatures.has(target.signature)) selected.push(target.nodeIndex);
    signatures.add(target.signature);
  }
  return selected;
}

export function compareHoverRepresentativeDetection(selected, changed) {
  if (!Array.isArray(selected) || !Array.isArray(changed)
    || selected.some((index) => !Number.isSafeInteger(index) || index < 0)
    || changed.some((entry) => !Number.isSafeInteger(entry?.controlIndex) || entry.controlIndex < 0)) {
    throw new TypeError('ホバー比較の証拠が不正です。');
  }
  const included = new Set(selected);
  const missed = changed.map(({ controlIndex }) => controlIndex).filter((index) => !included.has(index));
  return { matched: missed.length === 0, missed };
}

function summarizeHoverRepresentatives(measurements) {
  return measurements.reduce((sum, { representative }) => ({
    selected: sum.selected + representative.selected,
    missed: sum.missed + representative.missed,
    matched: sum.matched && representative.matched,
  }), { selected: 0, missed: 0, matched: true });
}

export function summarizeHoverIdentities(views) {
  const seen = new Set();
  const result = {};
  for (const [view, identities] of Object.entries(views)) {
    if (!Array.isArray(identities) || identities.some((id) => !Number.isSafeInteger(id) || id < 0)) {
      throw new TypeError('ホバー観測の識別子が不正です。');
    }
    const counts = { unique: 0, repeated: 0 };
    for (const id of identities) {
      if (seen.has(id)) counts.repeated++;
      else { seen.add(id); counts.unique++; }
    }
    result[view] = counts;
  }
  return result;
}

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

export function planHoverPopoverVisit({ kind, parentIndex, triggerKind }) {
  const triggers = { 'session-export': 'export', 'session-profile': 'agent-profile',
    'session-preset': 'model-parameter-preset' };
  if (!Object.hasOwn(triggers, kind)) return { parentIndex: null, triggerKind: null };
  if (!Number.isSafeInteger(parentIndex) || parentIndex < 0 || triggerKind !== triggers[kind]) {
    throw new TypeError('サブメニューの親または操作が不正です。');
  }
  return { parentIndex, triggerKind };
}

// 個別の名前や表示文言を含めず、操作種別ごとの監査量を記録する。
export function summarizeHoverPopoverMeasurements(measurements) {
  const kinds = ['session-menu', 'session-export', 'session-profile', 'session-preset', 'project-menu', 'other'];
  const groups = new Map();
  for (const measurement of measurements) {
    const kind = kinds.includes(measurement?.kind) ? measurement.kind : 'other';
    if (!groups.has(kind)) groups.set(kind, []);
    groups.get(kind).push(measurement);
  }
  return Object.fromEntries([...groups].map(([kind, items]) => [kind, {
    menus: items.length,
    controls: items.reduce((sum, item) => sum + (Number.isSafeInteger(item?.measured) && item.measured >= 0 ? item.measured : 0), 0),
    missing_controls: items.filter((item) => !Number.isSafeInteger(item?.measured) || item.measured < 0).length,
    timing: summarizeHoverAuditTiming(items),
  }]));
}

export function assessSharedHoverLayouts(views) {
  return requiredViews.every((view) => Number.isSafeInteger(views?.[view]?.measured)
    && views[view].measured > 0 && Array.isArray(views[view].changed)
    && views[view].changed.length === 0 && views[view].restored === true);
}

// 合成画面の共有コントロールに Chromium の疑似状態を適用し、周囲の矩形を比較する。
async function inspectView(webContents, selector, { waitForFrames = false, representativeOnly = false, scopeToAncestors = false } = {}) {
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
      const descriptors = controls.map((control, index) => {
        const path = [];
        for (let node = control; node && node !== document.documentElement; node = node.parentElement) {
          const attributes = [...node.attributes].filter(({ name }) =>
            !['data-ataraxia-hover-audit', 'data-session-id', 'data-project-name'].includes(name))
            .map(({ name, value }) => [name, value]).sort(([a], [b]) => a.localeCompare(b));
          const { width, height } = node.getBoundingClientRect();
          path.push([node.tagName, attributes, width, height]);
        }
        return { signature: JSON.stringify(path), nodeIndex: chains[index][0],
          exception: control.hasAttribute('data-ataraxia-hover-audit-exception') };
      });
      window.__ataraxiaSharedHoverAudit = { nodes, rect, baseline: nodes.map(rect), focus: document.activeElement };
      const identity = window.__ataraxiaHoverIdentities;
      const identities = identity ? controls.map((control) => {
        if (!identity.ids.has(control)) identity.ids.set(control, identity.next++);
        return identity.ids.get(control);
      }) : [];
      const nodeOrder = [...nodes].sort((a, b) => a === b ? 0 :
        a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1).map((node) => nodes.indexOf(node));
      return { chains, identities, descriptors, nodeOrder };
    })()`);
    const { root } = await send('DOM.getDocument', { depth: 0 });
    const { nodeIds } = await send('DOM.querySelectorAll', { nodeId: root.nodeId, selector: '[data-ataraxia-hover-audit]' });
    const byIndex = mapHoverDebuggerNodes(targets.nodeOrder, nodeIds);
    const baseline = await evaluate('window.__ataraxiaSharedHoverAudit.baseline');
    const representatives = selectHoverRepresentatives(targets.descriptors);
    const selected = new Set(representatives);
    const changed = [];
    const geometryFailures = [];
    const active = new Map();
    let previous = [];
    try {
      for (const chain of targets.chains) {
        if (representativeOnly && !selected.has(chain[0])) continue;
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
        const indices = scopeToAncestors ? chain : null;
        const expected = indices ? indices.map((index) => baseline[index]) : baseline;
        const observation = await timed(() => evaluate(`(async () => {
          ${waitForFrames ? 'await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));' : ''}
          const audit = window.__ataraxiaSharedHoverAudit;
          const nodes = ${indices ? JSON.stringify(indices) + '.map((index) => audit.nodes[index])' : 'audit.nodes'};
          // 矩形の読み取りで疑似状態のスタイルと配置を同期的に確定する。
          const initial = nodes.map(audit.rect);
          const layoutTransitions = nodes.flatMap((node) => node.getAnimations())
            .filter((animation) => animation.playState === 'running' && typeof animation.transitionProperty === 'string'
              && /^(?:width|height|min-|max-|margin|padding|border.*width|top|right|bottom|left|inset|gap|row-gap|column-gap|grid-|flex|transform)/u.test(animation.transitionProperty));
          let timeout;
          try {
            await Promise.race([
              Promise.all(layoutTransitions.map((animation) => animation.finished.catch(() => {}))),
              new Promise((_, reject) => { timeout = setTimeout(() => reject(new Error('Hover layout transition did not settle.')), 3000); }),
            ]);
          } finally { clearTimeout(timeout); }
          return { initial, settled: nodes.map(audit.rect) };
        })()`), (ms) => { observationMs += ms; });
        if (!equalRowHoverRectangles(expected, observation.initial) || !equalRowHoverRectangles(expected, observation.settled)) {
          changed.push({ controlIndex: chain[0] });
          if (geometryFailures.length < 8) {
            const initial = summarizeHoverGeometryMismatch(expected, observation.initial);
            const settled = summarizeHoverGeometryMismatch(expected, observation.settled);
            geometryFailures.push({ controlIndex: chain[0], initial, settled });
          }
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
    const comparison = compareHoverRepresentativeDetection(representatives, changed);
    const changedIndices = new Set(changed.map(({ controlIndex }) => controlIndex));
    const observations = representativeOnly ? [] : targets.identities.map((identity, index) => ({ identity,
      signature: targets.descriptors[index].signature, exception: targets.descriptors[index].exception,
      changed: changedIndices.has(targets.descriptors[index].nodeIndex) }));
    return { measured: representativeOnly ? representatives.length : targets.chains.length, identities: targets.identities, observations, changed, geometryFailures, focusUnchanged: restored.focusUnchanged, rectanglesRestored,
      representative: { selected: representatives.length, matched: comparison.matched, missed: comparison.missed.length },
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
    #ataraxia-hover-probe .shared button:hover,#ataraxia-hover-probe .individual button:nth-child(2):hover{width:120px!important;}
    #ataraxia-hover-probe .wide:has(button:hover){width:150px!important;}
    #ataraxia-hover-probe .sibling button:first-child:hover + button{transform:translateX(20px)!important;}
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
    for (const kind of ['shared', 'individual', 'wide', 'sibling']) {
      const scope = document.createElement('div');
      scope.className = kind;
      for (let index = 0; index < 2; index++) {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = 'same';
        scope.append(button);
      }
      root.append(scope);
    }
    document.body.append(root);
  })()`);
    created = true;
    // 同一要素でも外部のCSS変更で検出結果が変わる場合を確認する。
    await evaluate(`(() => {
      if (window.__ataraxiaHoverIdentities) throw new Error('Hover identity audit already active.');
      window.__ataraxiaHoverIdentities = { ids: new WeakMap(), next: 0 };
    })()`);
    try {
      const selector = '#ataraxia-hover-probe .unchanged';
      const baseline = await inspectView(webContents, selector);
      const mutation = await webContents.insertCSS('#ataraxia-hover-probe .unchanged button:hover{width:120px!important;}');
      try {
        const changed = await inspectView(webContents, selector);
        const comparison = assessRepeatedHoverObservations([...baseline.observations, ...changed.observations]);
        if (!baseline.restored || !changed.restored || baseline.changed.length !== 0 || changed.changed.length !== 1
          || comparison.total !== 2 || comparison.repeated !== 1 || comparison.mismatched !== 1) {
          throw new Error('Hover reuse mutation comparison failed: ' + JSON.stringify(comparison));
        }
      } finally { await webContents.removeInsertedCSS(mutation); }
    } finally { await evaluate('delete window.__ataraxiaHoverIdentities'); }
    for (const [kind, expected] of [['static', 1], ['animated', 1], ['unchanged', 0]]) {
      const selector = '#ataraxia-hover-probe .' + kind;
      const direct = await inspectView(webContents, selector);
      const framed = await inspectView(webContents, selector, { waitForFrames: true });
      if (!assessHoverObservationEquivalence(direct, framed, expected)) {
        throw new Error('Hover observation comparison failed: ' + JSON.stringify({ kind, direct, framed }));
      }
    }
    for (const [kind, changed, missed] of [['shared', 2, 1], ['individual', 1, 1]]) {
      const selector = '#ataraxia-hover-probe .' + kind;
      const audit = await inspectView(webContents, selector);
      const representative = await inspectView(webContents, selector, { representativeOnly: true });
      if (audit.measured !== 2 || audit.changed.length !== changed || audit.representative.selected !== 1
        || audit.representative.missed !== missed || !audit.restored || !representative.restored
        || representative.measured !== 1 || representative.changed.length !== (kind === 'shared' ? 1 : 0)) {
        throw new Error('Hover representative comparison failed: ' + JSON.stringify({ kind, audit, representative }));
      }
    }
    await evaluate(`document.querySelector('#ataraxia-hover-probe .individual button:nth-child(2)')
      .setAttribute('data-ataraxia-hover-audit-exception', '')`);
    const exception = await inspectView(webContents, '#ataraxia-hover-probe .individual', { representativeOnly: true });
    if (exception.measured !== 2 || exception.changed.length !== 1 || !exception.restored) {
      throw new Error('Hover representative exception was missed: ' + JSON.stringify(exception));
    }
    for (const [kind, fullChanges, scopedChanges] of [['wide', 2, 2], ['sibling', 1, 0]]) {
      const selector = '#ataraxia-hover-probe .' + kind;
      const full = await inspectView(webContents, selector);
      const scoped = await inspectView(webContents, selector, { scopeToAncestors: true });
      if (!full.restored || !scoped.restored || full.changed.length !== fullChanges || scoped.changed.length !== scopedChanges) {
        throw new Error('Hover scope comparison failed: ' + JSON.stringify({ kind, full, scoped }));
      }
    }
  } finally {
    try { if (created) await evaluate("document.getElementById('ataraxia-hover-probe')?.remove()"); }
    finally { await webContents.removeInsertedCSS(cssKey); }
  }
}

export async function inspectSharedHoverLayouts(webContents) {
  await verifyHoverObservationOnSyntheticControls(webContents);
  await webContents.executeJavaScript(`(() => {
    if (window.__ataraxiaHoverIdentities) throw new Error('Hover identity audit already active.');
    window.__ataraxiaHoverIdentities = { ids: new WeakMap(), next: 0 };
  })()`, true);
  try {
  const click = (selector) => webContents.executeJavaScript(`document.querySelector(${JSON.stringify(selector)})?.click()`, true);
  const waitFor = (expression) => webContents.executeJavaScript(createHoverStateWaitSource(expression), true);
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
        measurements.push({ ...await inspectView(webContents, '#settings-panel'), tabId: tab.id });
      }
    } finally {
      const original = tabs.find((tab) => tab.selected);
      if (original) await click('#' + original.id);
    }
    views.settings = { measured: measurements.reduce((sum, item) => sum + item.measured, 0),
      observations: measurements.flatMap((item) => item.observations),
      identities: measurements.flatMap((item) => item.identities),
      changed: measurements.flatMap((item) => item.changed), restored: measurements.every((item) => item.restored),
      geometryFailures: measurements.flatMap((item) => item.geometryFailures.map((failure) => ({ tabId: item.tabId, ...failure }))).slice(0, 12),
    timing: summarizeHoverAuditTiming(measurements), representative: summarizeHoverRepresentatives(measurements) };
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
    observations: dialogMeasurements.flatMap((item) => item.observations),
    identities: dialogMeasurements.flatMap((item) => item.identities),
    changed: dialogMeasurements.flatMap((item) => item.changed), restored: dialogMeasurements.every((item) => item.restored),
    timing: summarizeHoverAuditTiming(dialogMeasurements), representative: summarizeHoverRepresentatives(dialogMeasurements), visited: dialogs.length };
  const popovers = await webContents.executeJavaScript(`(() => {
    // ツールチップは別の表示検証を持ち、操作メニューの監査対象には含めない。
    const elements = [...document.querySelectorAll('[popover]:not(#shared-tooltip)')];
    const open = elements.filter((element) => element.matches(':popover-open'));
    if (open.length) throw new Error('Hover audit requires closed popovers: ' + JSON.stringify(open.map((element) => element.id || element.className)));
    return elements.map((element, index) => {
      element.setAttribute('data-ataraxia-popover-audit', String(index));
      const submenu = element.dataset.sessionSubmenu;
      const kind = element.matches('.session-management-menu') ? 'session-menu'
        : submenu === 'export' ? 'session-export' : submenu === 'agent-profile' ? 'session-profile'
        : submenu === 'model-parameter-preset' ? 'session-preset'
        : element.matches('.project-context-menu:not(.context-submenu)') ? 'project-menu' : 'other';
      const parent = element.parentElement?.closest('.session-management-menu');
      const parentIndex = parent ? elements.indexOf(parent) : null;
      return { kind, parentIndex, triggerKind: submenu ?? null, dialogId: element.closest('dialog')?.id || null };
    });
  })()`, true);
  const menuMeasurements = [];
  try {
    for (let index = 0; index < popovers.length; index++) {
      const selector = '[data-ataraxia-popover-audit="' + index + '"]';
      const visit = planHoverPopoverVisit(popovers[index]);
      const parent = visit.parentIndex === null ? null : '[data-ataraxia-popover-audit="' + visit.parentIndex + '"]';
      const dialogId = popovers[index].dialogId;
      try {
        if (dialogId) {
          await webContents.executeJavaScript(`(() => {
            const dialog = document.getElementById(${JSON.stringify(dialogId)});
            if (!dialog || dialog.open) throw new Error('監査用ダイアログの状態が不正です。');
            dialog.showModal();
          })()`, true);
        }
        if (parent) {
          await webContents.executeJavaScript(`(() => {
            const parent = document.querySelector(${JSON.stringify(parent)});
            const trigger = parent?.querySelector('[data-session-submenu-trigger="${visit.triggerKind}"]');
            if (!parent || !trigger) throw new Error('サブメニューの親または操作が見つかりません。');
            parent.showPopover();
            trigger.dispatchEvent(new PointerEvent('pointerenter'));
          })()`, true);
        } else {
          await webContents.executeJavaScript(`document.querySelector(${JSON.stringify(selector)}).showPopover()`, true);
        }
        await waitFor(`document.querySelector(${JSON.stringify(selector)})?.matches(':popover-open')`);
        if (parent) {
          // 選択メニューの非同期読み込みが完了し、操作が表示されてから測定する。
          await waitFor(`(() => {
            const menu = document.querySelector(${JSON.stringify(selector)});
            return menu?.matches(':popover-open') && [...menu.querySelectorAll('button, input, select, textarea, summary, [role="tab"], [role="menuitem"]')]
              .some((element) => { const rect = element.getBoundingClientRect();
                return rect.width > 0 && rect.height > 0 && getComputedStyle(element).visibility !== 'hidden' && !element.closest('[hidden]'); });
          })()`);
        }
        const measurement = await inspectView(webContents, selector);
        if (parent && measurement.measured === 0) throw new Error('サブメニューの操作を検証できません。 ' + popovers[index].kind);
        menuMeasurements.push({ ...measurement, kind: popovers[index].kind });
      } finally {
        await webContents.executeJavaScript(`(() => {
          const menu = document.querySelector(${JSON.stringify(selector)});
          if (menu?.matches(':popover-open')) menu.hidePopover();
          ${parent ? `const parent = document.querySelector(${JSON.stringify(parent)}); if (parent?.matches(':popover-open')) parent.hidePopover();` : ''}
          ${dialogId ? `const dialog = document.getElementById(${JSON.stringify(dialogId)}); if (dialog?.open) dialog.close();` : ''}
        })()`, true);
      }
    }
  } finally {
    await webContents.executeJavaScript("[...document.querySelectorAll('[data-ataraxia-popover-audit]')].forEach((element) => element.removeAttribute('data-ataraxia-popover-audit'))", true);
  }
  views.menus = { measured: menuMeasurements.reduce((sum, item) => sum + item.measured, 0),
    observations: menuMeasurements.flatMap((item) => item.observations),
    identities: menuMeasurements.flatMap((item) => item.identities),
    changed: menuMeasurements.flatMap((item) => item.changed), restored: menuMeasurements.every((item) => item.restored),
    timing: summarizeHoverAuditTiming(menuMeasurements), representative: summarizeHoverRepresentatives(menuMeasurements),
    restorationFailures: menuMeasurements.flatMap((item, index) => item.restored ? []
      : [{ index, focusUnchanged: item.focusUnchanged, rectanglesRestored: item.rectanglesRestored }]),
    byKind: summarizeHoverPopoverMeasurements(menuMeasurements), visited: popovers.length };
  const identities = summarizeHoverIdentities(Object.fromEntries(requiredViews.map((view) => [view, views[view].identities])));
  for (const view of requiredViews) {
    views[view].reuseEvaluation = assessRepeatedHoverObservations(views[view].observations);
    delete views[view].observations;
    delete views[view].identities;
    views[view].identityCounts = identities[view];
  }
  return views;
  } finally {
    await webContents.executeJavaScript('delete window.__ataraxiaHoverIdentities', true);
  }
}
