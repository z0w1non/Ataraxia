import test from 'node:test';
import assert from 'node:assert/strict';
import { inspectPromptInspectionToggle } from '../../src/electron/gui-smoke-supplemental-operations.js';

test('プロンプト確認設定は保存完了を待って元の値に戻す', async () => {
  const previousWindow = globalThis.window;
  try {
    for (const initial of [false, true]) {
      let persisted = initial;
      const control = { checked: initial, disabled: false };
      globalThis.window = {
        ataraxia: { configuration: { get: async () => ({ gui: { prompt_inspection: persisted } }) } },
        __ataraxiaGuiSmokeSetChecked: (_selector, value) => {
          assert.equal(control.disabled, false);
          control.checked = value;
          control.disabled = true;
          setTimeout(() => { persisted = value; control.disabled = false; }, 1);
        },
      };
      assert.equal(await inspectPromptInspectionToggle(control), true);
      assert.equal(control.checked, initial);
      assert.equal(persisted, initial);
    }
  } finally { globalThis.window = previousWindow; }
});
