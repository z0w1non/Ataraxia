import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { inspectDisplaySettings } from '../../src/electron/gui-smoke-display-settings.js';

test('表示設定の変更と復元は実コントロールのイベントを経由し保存値と描画値を照合する', async () => {
  const originalDocument = globalThis.document;
  const originalWindow = globalThis.window;
  const originalComputedStyle = globalThis.getComputedStyle;
  const state = { density: 'standard', fontFamily: 'accessible', fontScalePercent: 100, conversationWidthPercent: 100, roleplayIconSize: 32, reduceMotion: false, autoScroll: true };
  const properties = new Map();
  const list = { style: { fontSize: '14px', getPropertyValue: (key) => properties.get(key) } };
  const controls = new Map();
  const events = [];
  for (const [id, key, checkbox] of [
    ['gui-font-scale', 'fontScalePercent', false], ['gui-conversation-width', 'conversationWidthPercent', false],
    ['gui-roleplay-icon-size', 'roleplayIconSize', false],
    ['gui-reduce-motion', 'reduceMotion', true], ['gui-auto-scroll', 'autoScroll', true],
  ]) {
    const control = { value: String(state[key]), checked: state[key], dispatchEvent(event) {
      events.push([id, event.type]);
      if (event.type === 'input' && id === 'gui-font-scale') {
        previewProperties.set('--font-size-body', Math.round(Number(control.value) * 0.14 * 10) / 10 + 'px');
      }
      if (event.type !== 'change') return;
      state[key] = checkbox ? control.checked : Number(control.value);
      list.style.fontSize = `${Math.round(state.fontScalePercent * 0.14 * 10) / 10}px`;
      properties.set('--conversation-panel-width', `${state.conversationWidthPercent}%`);
      properties.set('--conversation-panel-max-width', `${72 * state.conversationWidthPercent / 100}ch`);
      properties.set('--roleplay-icon-size', `${state.roleplayIconSize}px`);
      controls.get('#gui-roleplay-icon-size-value').value = `${state.roleplayIconSize} px`;
      globalThis.document.documentElement.dataset.reduceMotion = String(state.reduceMotion);
    } };
    controls.set(`#${id}`, control);
  }
  controls.set('#conversation-entries', list);
  const previewProperties = new Map();
  const project = {}, answer = { querySelector: () => null };
  controls.set('#project-panel', project);
  controls.set('#core-workflow-enabled', { checked: false });
  controls.set('#gui-show-workflow-details', { checked: false });
  controls.set('#display-settings-preview', {});
  controls.set('#display-preview-host', { style: { getPropertyValue: key => previewProperties.get(key) },
    shadowRoot: { querySelector: selector => selector === 'link' ? { sheet: {} }
      : selector === '#project-panel' ? project : selector.includes('assistant_report') ? answer : {} } });
  controls.set('#gui-density', { value: 'standard', dispatchEvent(event) {
    if (event.type === 'change') { state.density = this.value; globalThis.document.documentElement.dataset.density = this.value; }
  } });
  controls.set('#gui-font-family', { value: 'accessible', dispatchEvent(event) {
    if (event.type === 'change') { state.fontFamily = this.value; globalThis.document.documentElement.dataset.fontFamily = this.value; }
  } });
  controls.set('#gui-roleplay-icon-size-value', { value: '32 px' });
  controls.set('#settings-panel', { hidden: false });
  controls.set('#settings-tab-display', { click() {} });
  try {
    globalThis.document = { querySelector: (selector) => controls.get(selector), documentElement: { dataset: {} } };
    globalThis.getComputedStyle = () => ({ backgroundColor: 'rgba(0, 0, 0, 0)' });
    globalThis.window = { ataraxia: { guiTheme: { getDisplaySettings: async () => ({ ...state }) } } };
    const result = await inspectDisplaySettings();
    assert.equal(result.changedAndRendered, true);
    assert.equal(result.restoredAndRendered, true);
    assert.deepEqual(state, { density: 'standard', fontFamily: 'accessible', fontScalePercent: 100, conversationWidthPercent: 100, roleplayIconSize: 32, reduceMotion: false, autoScroll: true });
    assert.ok(events.some(([id, type]) => id === 'gui-roleplay-icon-size' && type === 'change'));
    assert.ok(events.some(([id, type]) => id === 'gui-conversation-width' && type === 'change'));
  } finally {
    globalThis.document = originalDocument;
    globalThis.window = originalWindow;
    globalThis.getComputedStyle = originalComputedStyle;
  }
});

test('表示・非表示スモークは同じ表示設定検査を呼び出し非表示側も失敗を拒否する', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  const hidden = await readFile(new URL('../run-electron-hidden-ui-smoke.js', import.meta.url), 'utf8');
  assert.match(main, /inspectDisplaySettings\.toString\(\)/gu);
  assert.ok([...main.matchAll(/inspectDisplaySettings\.toString\(\)/gu)].length >= 2);
  assert.match(main, /!result\.displaySettings\.restoredAndRendered/u);
  assert.match(hidden, /!result\.displaySettings\?\.changedAndRendered/u);
});
