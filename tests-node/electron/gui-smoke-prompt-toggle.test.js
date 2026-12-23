import test from 'node:test';
import assert from 'node:assert/strict';
import { inspectPromptInspectionToggle } from '../../src/electron/gui-smoke-supplemental-operations.js';

test('プロンプト確認設定は保存完了を待って元の値に戻す', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1000 });
  const advance = async (ms) => {
    t.mock.timers.tick(ms);
    await new Promise((resolve) => setImmediate(resolve));
  };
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
      const operation = inspectPromptInspectionToggle(control);
      assert.equal(control.disabled, true);
      await advance(10);
      assert.equal(control.disabled, true, '復元の保存も完了まで待つ');
      await advance(10);
      assert.equal(await operation, true);
      assert.equal(control.checked, initial);
      assert.equal(persisted, initial);
    }
  } finally { globalThis.window = previousWindow; }
});

test('保存が停止した場合は期限で失敗し保存中の設定を再操作しない', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1000 });
  const previousWindow = globalThis.window;
  const control = { checked: false, disabled: false };
  let operations = 0;
  globalThis.window = {
    ataraxia: { configuration: { get: async () => ({ gui: { prompt_inspection: false } }) } },
    __ataraxiaGuiSmokeSetChecked: (_selector, value) => {
      operations++; control.checked = value; control.disabled = true;
    },
  };
  try {
    const rejected = assert.rejects(inspectPromptInspectionToggle(control), /still saving/u);
    t.mock.timers.tick(5000);
    await new Promise((resolve) => setImmediate(resolve));
    t.mock.timers.tick(5000);
    await rejected;
    assert.equal(operations, 1);
    assert.equal(control.disabled, true);
  } finally { globalThis.window = previousWindow; }
});
