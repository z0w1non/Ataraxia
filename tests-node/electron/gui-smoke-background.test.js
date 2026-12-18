import test from 'node:test';
import assert from 'node:assert/strict';
import { inspectGuiBackground } from '../../src/electron/gui-smoke-background.js';

test('背景操作の初期化が終わるまでインポートを実行しない', async (t) => {
  const panel = { hidden: false };
  const details = { open: true };
  const image = { value: '', options: [] };
  let clicked = false;
  const importer = { disabled: true, click() {
    assert.equal(this.disabled, false);
    clicked = true;
    image.options.push({ textContent: 'synthetic-import.png' });
  } };
  const elements = { 'settings-panel': panel, 'settings-tab-display': { click() {} }, 'display-settings-details': details,
    'gui-background-image': image, 'gui-background-import': importer,
    'gui-background-add-folder': { click() { throw new Error('stop after import'); } },
    'gui-background-folder': {}, 'gui-background-remove-folder': {} };
  const previous = { document: globalThis.document, window: globalThis.window };
  Object.assign(globalThis, { document: { getElementById: (id) => elements[id] },
    window: { ataraxia: { guiBackground: { get: async () => ({}) } } } });
  t.after(() => Object.assign(globalThis, previous));
  setTimeout(() => { importer.disabled = false; }, 10);
  await assert.rejects(inspectGuiBackground(true), /stop after import/u);
  assert.equal(clicked, true);
});

test('背景の共有スモークは選択と復元を行い、設定画面を元の状態へ戻す', async (t) => {
  let selected = '';
  const panel = { hidden: true };
  const details = { open: false, querySelector: () => ({ click: () => { details.open = !details.open; } }) };
  const image = { value: '', options: [{ value: 'sample', textContent: 'synthetic.png' }],
    dispatchEvent() { selected = this.value; document.documentElement.dataset.guiBackground = String(Boolean(selected)); } };
  const elements = { 'settings-panel': panel, 'display-settings-details': details, 'gui-background-image': image,
    'settings-view-toggle': { click: () => { panel.hidden = false; } },
    'settings-tab-display': { click() {} }, 'settings-close': { click: () => { panel.hidden = true; } } };
  const document = { getElementById: (id) => elements[id], documentElement: { dataset: {} } };
  t.mock.method(globalThis, 'setTimeout', (callback) => { callback(); });
  const previous = { document: globalThis.document, window: globalThis.window, getComputedStyle: globalThis.getComputedStyle };
  Object.assign(globalThis, { document, window: { ataraxia: { guiBackground: { get: async () => ({ selected }) } } },
    getComputedStyle: () => ({ backgroundImage: 'url(data:image/png;base64,YQ==)' }) });
  t.after(() => Object.assign(globalThis, previous));
  assert.deepEqual(await inspectGuiBackground(), { passed: true });
  assert.equal(selected, '');
  assert.equal(panel.hidden, true);
  assert.equal(details.open, false);
});
