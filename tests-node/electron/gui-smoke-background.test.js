import test from 'node:test';
import assert from 'node:assert/strict';
import { inspectGuiBackground } from '../../src/electron/gui-smoke-background.js';
import { createGuiObservedWait, waitForGuiSmokeState } from '../../src/electron/gui-smoke-state-wait.js';

test('背景の共有スモークは選択と復元を行い、設定画面を元の状態へ戻す', async (t) => {
  let selected = '';
  const panel = { id: 'settings-panel', hidden: true };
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
    'conversation-panel': { id: 'conversation-panel' }, 'project-panel': { id: 'project-panel' },
    'settings-view-toggle': { click: () => { panel.hidden = false; } },
    'settings-tab-display': { click() {} }, 'settings-close': { click: () => { panel.hidden = true; } } };
  let view = { image: 'sample', x: 0.5, y: 0.5, scale: 1, playing: true };
  const dialog = { open: false };
  const scale = { value: '1', dispatchEvent() {} };
  elements['gui-background-scope'] = { value: 'global', dispatchEvent() {} };
  elements['gui-background-position-dialog'] = dialog;
  elements['gui-background-position'] = { disabled: false, click() { dialog.open = true; } };
  elements['gui-background-preview'] = { dispatchEvent() {} };
  elements['gui-background-scale'] = scale;
  elements['gui-background-center'] = { click() {} };
  elements['gui-background-position-cancel'] = { click() { dialog.open = false; } };
  elements['gui-background-position-save'] = { click() { dialog.open = false; view = { ...view, scale: Number(scale.value) }; } };
  const document = { getElementById: (id) => elements[id], documentElement: { dataset: {}, style: { getPropertyValue: () => '10px' } }, body: { append() {} }, dispatchEvent() {},
    createElement: () => ({ setAttribute() {}, showPopover() {}, matches: () => true,
      getBoundingClientRect: () => ({ width: 10, height: 10 }), remove() {} }) };
  const previous = { document: globalThis.document, window: globalThis.window, getComputedStyle: globalThis.getComputedStyle, KeyboardEvent: globalThis.KeyboardEvent };
  Object.assign(globalThis, { document, KeyboardEvent: Event, window: { ataraxia: { guiBackground: { get: async () => ({ selected, images: [{ id: 'sample', name: 'synthetic.png' }], folders: [] }),
    getScoped: async () => ({ scopes: { global: view } }), setScoped: async ({ value }) => { view = value; } },
    guiTheme: { get: async () => ({ selection }), getDisplaySettings: async () => ({ panelSurface: surface }) } } },
    getComputedStyle: (element) => ({ backgroundImage: 'url(data:image/png;base64,YQ==)', opacity: '1',
      backgroundColor: 'rgba(0, 0, 0, 0)',
      backdropFilter: !surface.blurDisabled && surface.blurPixels ? `blur(${surface.blurPixels}px)` : 'none' }) });
  t.after(() => Object.assign(globalThis, previous));
  assert.deepEqual(await inspectGuiBackground(false, createGuiObservedWait(waitForGuiSmokeState,
    { root: null, Observer: null })), { passed: true });
  assert.equal(selected, '');
  assert.equal(panel.hidden, true);
  assert.equal(details.open, false);
});
