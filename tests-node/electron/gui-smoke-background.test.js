import test from 'node:test';
import assert from 'node:assert/strict';
import { inspectGuiBackground } from '../../src/electron/gui-smoke-background.js';
import { createGuiObservedWait, waitForGuiSmokeState } from '../../src/electron/gui-smoke-state-wait.js';

test('背景の共有スモークは選択と復元を行い、設定画面を元の状態へ戻す', async (t) => {
  let selected = '';
  const panel = { hidden: true };
  const details = { open: false, querySelector: () => ({ click: () => { details.open = !details.open; } }) };
  const image = { textContent: "synthetic.png", getAttribute: () => String(selected === "sample"),
    click() { selected = selected ? "" : "sample"; document.documentElement.dataset.guiBackground = String(Boolean(selected));
      opacity.disabled = blur.disabled = disabled.disabled = reset.disabled = !selected; } };
  const gallery = { querySelectorAll: () => [image] };
  let surface = { opacityPercent: 80, blurPixels: 0, blurDisabled: false };
  const opacity = { value: '80', disabled: true, dispatchEvent() {
    surface = { opacityPercent: Number(opacity.value), blurPixels: Number(blur.value), blurDisabled: disabled.checked };
    blur.disabled = disabled.checked;
  } };
  const blur = { value: '0', disabled: true }, disabled = { checked: false, disabled: true };
  const reset = { disabled: true, click() { opacity.value = '80'; blur.value = '0'; disabled.checked = false;
    opacity.dispatchEvent(); } };
  let selection = 'system';
  const theme = { value: selection, disabled: false, dispatchEvent() {
    selection = this.value; document.documentElement.dataset.theme = selection;
  } };
  const elements = { 'settings-panel': panel, 'display-settings-details': details, 'background-settings-details': { open: true },
    'gui-background-images': gallery, 'settings-tab-background': { click() {} },
    'gui-theme-select': theme,
    'gui-panel-opacity': opacity, 'gui-panel-blur': blur, 'gui-panel-blur-disabled': disabled, 'gui-panel-surface-reset': reset,
    'conversation-panel': {}, 'project-sidebar': {},
    'settings-view-toggle': { click: () => { panel.hidden = false; } },
    'settings-tab-display': { click() {} }, 'settings-close': { click: () => { panel.hidden = true; } } };
  const document = { getElementById: (id) => elements[id], documentElement: { dataset: {} }, body: { append() {} },
    createElement: () => ({ setAttribute() {}, showPopover() {}, matches: () => true,
      getBoundingClientRect: () => ({ width: 10, height: 10 }), remove() {} }) };
  const previous = { document: globalThis.document, window: globalThis.window, getComputedStyle: globalThis.getComputedStyle };
  Object.assign(globalThis, { document, window: { ataraxia: { guiBackground: { get: async () => ({ selected, images: [{ id: 'sample', name: 'synthetic.png' }], folders: [] }) },
    guiTheme: { get: async () => ({ selection }), getDisplaySettings: async () => ({ panelSurface: surface }) } } },
    getComputedStyle: () => ({ backgroundImage: 'url(data:image/png;base64,YQ==)', opacity: '1',
      backgroundColor: `color(srgb 0 0 0 / ${surface.opacityPercent / 100})`,
      backdropFilter: !surface.blurDisabled && surface.blurPixels ? `blur(${surface.blurPixels}px)` : 'none' }) });
  t.after(() => Object.assign(globalThis, previous));
  assert.deepEqual(await inspectGuiBackground(false, createGuiObservedWait(waitForGuiSmokeState,
    { root: null, Observer: null })), { passed: true });
  assert.equal(selected, '');
  assert.equal(panel.hidden, true);
  assert.equal(details.open, false);
});
