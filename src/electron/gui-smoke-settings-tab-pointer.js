import { waitForGuiSmokeState } from './gui-smoke-state-wait.js';

export function assessSettingsTabPointerSamples(samples) {
  return Boolean(samples?.restored === true && samples.normal?.appearance && samples.hover?.hovered === true
    && samples.pressed?.active === true && samples.normal.background === samples.hover.background
    && samples.hover.background === samples.pressed.background
    && samples.normal.appearance !== samples.hover.appearance
    && samples.hover.appearance !== samples.pressed.appearance);
}
export async function waitForSettingsTabPointerState(read, predicate, { timeoutMs = 3000, intervalMs = 25 } = {}) {
  const result = await waitForGuiSmokeState(read, predicate, { timeoutMs, intervalMs: Math.max(1, intervalMs) });
  return result.state;
}

async function readTabPointerState({ prepare, originalPage }) {
  const tabs = [...document.querySelectorAll('#settings-navigation [role="tab"]')];
  const original = tabs.find((tab) => tab.dataset.settingsPage === originalPage)
    ?? tabs.find((tab) => tab.getAttribute('aria-selected') === 'true');
  const target = tabs.find((tab) => tab !== original && !tab.disabled);
  if (!original || !target) throw new Error('Settings pointer controls missing.');
  if (prepare) {
    target.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  }
  const rect = target.getBoundingClientRect();
  const x = Math.round(rect.left + rect.width / 2);
  const y = Math.round(rect.top + rect.height / 2);
  const hit = document.elementFromPoint(x, y);
  const style = getComputedStyle(target);
  return { x, y, awayX: Math.max(1, innerWidth - 3), awayY: Math.max(1, innerHeight - 3),
    hit: hit === target || target.contains(hit), hovered: target.matches(':hover'), active: target.matches(':active'),
    background: style.backgroundColor, foreground: style.color,
    appearance: [style.color, style.textDecorationLine, style.textDecorationStyle, style.fontWeight].join('|'), originalPage: original.dataset.settingsPage,
    selected: original.getAttribute('aria-selected') === 'true', theme: document.documentElement.dataset.theme };
}

// 入力解放のクリック処理が終わってから元のタブを復元する。
export async function restoreSettingsTabPointer({ release, settle, restore }) {
  await release();
  await settle();
  await restore();
  await settle();
}

// OS のフォーカスに依存せず Chromium に入力を配送する。
export function createSettingsPointerInput(debuggerPort) {
  if (typeof debuggerPort?.sendCommand !== 'function') throw new TypeError('Chromium 入力ポートが必要です。');
  return (action, x, y) => {
    const type = { move: 'mouseMoved', down: 'mousePressed', up: 'mouseReleased' }[action];
    if (!type || !Number.isFinite(x) || !Number.isFinite(y)) throw new TypeError('ポインター入力が不正です。');
    return debuggerPort.sendCommand('Input.dispatchMouseEvent', { type, x, y, buttons: action === 'down' ? 1 : 0,
      ...(action === 'move' ? {} : { button: 'left', clickCount: 1 }) });
  };
}

// Chromium入力で測る。OSの物理ポインター操作の証拠には使わない。
export async function inspectSettingsTabPointer(webContents) {
  const read = (args) => webContents.executeJavaScript(`(${readTabPointerState.toString()})(${JSON.stringify(args)})`, true);
  const debuggerPort = webContents.debugger;
  if (debuggerPort.isAttached()) throw new Error('Settings pointer requires an unattached debugger.');
  const send = createSettingsPointerInput(debuggerPort);
  const waitFor = (predicate) => waitForSettingsTabPointerState(() => read({ originalPage }), predicate);
  const target = await read({ prepare: true });
  const originalPage = target.originalPage;
  let down = false;
  let normal, hover, pressed;
  debuggerPort.attach('1.3');
  try {
    await send('move', target.awayX, target.awayY);
    normal = await waitFor((state) => state.hit && !state.hovered && !state.active);
    await send('move', target.x, target.y);
    hover = await waitFor((state) => state.hit && state.hovered && state.appearance !== normal.appearance);
    down = true;
    await send('down', target.x, target.y);
    pressed = await waitFor((state) => state.hit && state.active && state.appearance !== hover.appearance);
  } finally {
    try { await restoreSettingsTabPointer({
      release: async () => {
        if (down) await send('up', target.x, target.y);
        await send('move', target.awayX, target.awayY);
      },
      settle: () => webContents.executeJavaScript(`new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))`, true),
      restore: () => webContents.executeJavaScript(`(() => {
        const tab = [...document.querySelectorAll('#settings-navigation [role="tab"]')]
          .find((item) => item.dataset.settingsPage === ${JSON.stringify(originalPage)});
        tab?.click();
      })()`, true),
    }); } finally { debuggerPort.detach(); }
  }
  const restored = await read({ originalPage });
  return { normal, hover: { ...hover, hovered: hover.hovered && hover.hit },
    pressed: { ...pressed, active: pressed.active && pressed.hit }, restored: restored.selected };
}
// テーマの切替と復元を分離し、検査失敗時も復元を実行する。
export async function runSettingsTabPointerThemes({ capture, activate, selectTheme, inspect, restore }) {
  const original = await capture();
  try {
    await activate();
    await selectTheme('light');
    const light = await inspect();
    await selectTheme('dark');
    const dark = await inspect();
    return { light, dark };
  } finally {
    await restore(original);
  }
}

async function manageSettingsPointerEnvironment(action, original, theme) {
  const get = (selector) => {
    const element = document.querySelector(selector);
    if (!element) throw new Error('Settings pointer control missing: ' + selector);
    return element;
  };
  const panel = get('#settings-panel');
  const toggle = get('#settings-view-toggle');
  const close = get('#settings-close');
  const select = get('#gui-theme-select');
  const currentTab = () => get('#settings-navigation [role="tab"][aria-selected="true"]');
  const tabFor = (page) => [...document.querySelectorAll('#settings-navigation [role="tab"]')]
    .find((tab) => tab.dataset.settingsPage === page);
  const selectTheme = async (value) => {
    if (select.value !== value) {
      select.value = value;
      select.dispatchEvent(new Event('change', { bubbles: true }));
    }
    const deadline = Date.now() + 8000;
    while (Date.now() < deadline) {
      const saved = await window.ataraxia.guiTheme.get();
      if (!select.disabled && select.value === value && saved.selection === value
          && (value === 'system' || document.documentElement.dataset.theme === value)) return;
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
    throw new Error('Settings pointer theme was not saved: ' + value);
  };
  if (action === 'capture') return { theme: select.value, page: currentTab().dataset.settingsPage, hidden: panel.hidden };
  if (action === 'activate') {
    if (panel.hidden) toggle.click();
    tabFor('display')?.click();
    if (panel.hidden) throw new Error('Settings pointer panel did not open.');
    return true;
  }
  if (action === 'theme') { await selectTheme(theme); return true; }
  if (action === 'restore') {
    try {
      if (panel.hidden) toggle.click();
      await selectTheme(original.theme);
    } finally {
      tabFor(original.page)?.click();
      if (original.hidden && !panel.hidden) close.click();
      else if (!original.hidden && panel.hidden) toggle.click();
    }
    if (select.value !== original.theme || currentTab().dataset.settingsPage !== original.page || panel.hidden !== original.hidden) {
      throw new Error('Settings pointer environment did not restore.');
    }
    return true;
  }
  throw new Error('Unknown settings pointer action.');
}

export async function inspectSettingsTabPointerThemes(webContents) {
  const manage = (action, original = null, theme = null) => webContents.executeJavaScript(
    `(${manageSettingsPointerEnvironment.toString()})(${JSON.stringify(action)}, ${JSON.stringify(original)}, ${JSON.stringify(theme)})`, true);
  return runSettingsTabPointerThemes({ capture: () => manage('capture'), activate: () => manage('activate'),
    selectTheme: (theme) => manage('theme', null, theme), inspect: () => inspectSettingsTabPointer(webContents),
    restore: (original) => manage('restore', original) });
}
