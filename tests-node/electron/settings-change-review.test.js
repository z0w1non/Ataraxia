import test from 'node:test';
import assert from 'node:assert/strict';
import { connectSettingsChangeReview, createSettingsChangeReview, formatSettingsReviewValue } from '../../src/electron/settings-change-review.js';
import { isModelPresetReviewCurrent } from '../../src/electron/model-parameter-preset-review.js';
import { settingsDraftGroup } from '../../src/electron/settings-draft-groups.js';

test('独立した選択は即時保存し、関連項目と保存先は明示保存する', () => {
  assert.equal(settingsDraftGroup('gui.reduce_motion', 'checkbox'), null);
  assert.equal(settingsDraftGroup('gui.theme', 'select-one'), null);
  assert.equal(settingsDraftGroup('context_compression.enabled', 'checkbox'), 'context-compression');
  assert.equal(settingsDraftGroup('context_compression.target_tokens', 'number'), 'context-compression');
  assert.equal(settingsDraftGroup('workflow_budget.enabled', 'checkbox'), 'workflow-budget');
  assert.equal(settingsDraftGroup('model_storage_directory', 'text'), 'model_storage_directory');
  assert.equal(settingsDraftGroup('koboldcpp.startup_parameters', 'textarea'), 'kobold-runtime');
});

test('連続する設定確認は前のダイアログの終了イベントを待つ', async () => {
  class Control extends EventTarget { textContent = ''; disabled = false; }
  class Dialog extends EventTarget {
    controls = Object.fromEntries(['label', 'current', 'next', 'default', 'scope', 'reset', 'cancel', 'save']
      .map(key => [key, new Control()]));
    open = false;
    querySelector(selector) { return this.controls[selector.match(/"([^"]+)"/u)[1]] ?? null; }
    showModal() { this.open = true; }
    close() { this.open = false; }
    deliverClose() { this.dispatchEvent(new Event('close')); }
  }
  const dialog = new Dialog();
  const review = connectSettingsChangeReview({ dialog, getDefault: async () => false, translateKey: String });
  const flush = async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); };
  const first = review('gui.reduce_motion', false, true);
  const second = review('gui.reduce_motion', true, false);
  await flush();
  assert.equal(dialog.open, true);
  dialog.controls.save.dispatchEvent(new Event('click'));
  await flush();
  assert.equal(dialog.open, false, '次の確認は終了イベントまで開かない');
  dialog.deliverClose();
  assert.deepEqual(await first, { accepted: true, value: true });
  await flush();
  assert.equal(dialog.open, true);
  dialog.controls.save.dispatchEvent(new Event('click'));
  dialog.deliverClose();
  assert.deepEqual(await second, { accepted: true, value: false });
});

test('生成プリセットの確認後は共有値、選択、対象の変更と削除を拒否する', () => {
  const expected = { activePresetId: 'old', selectedId: 'new', requestParameters: { temperature: 0.5 },
    selectedParameters: { temperature: 0.8 } };
  const current = { selectedId: 'new', settings: { request_parameters: { temperature: 0.5 } },
    catalog: { active_preset_id: 'old', presets: [{ id: 'new', request_parameters: { temperature: 0.8 } }] } };
  assert.equal(isModelPresetReviewCurrent(expected, current), true);
  for (const change of [
    (value) => { value.selectedId = 'other'; },
    (value) => { value.settings.request_parameters.temperature = 0.6; },
    (value) => { value.catalog.active_preset_id = 'other'; },
    (value) => { value.catalog.presets[0].request_parameters.temperature = 0.9; },
    (value) => { value.catalog.presets = []; },
  ]) {
    const changed = structuredClone(current);
    change(changed);
    assert.equal(isModelPresetReviewCurrent(expected, changed), false);
  }
});

test('生成プリセットの確認は既定値照会を省き、取消では変更を承認しない', async () => {
  class Control extends EventTarget { textContent = ''; disabled = false; }
  class Dialog extends EventTarget {
    controls = Object.fromEntries(['label', 'current', 'next', 'default', 'scope', 'reset', 'cancel', 'save'].map((key) => [key, new Control()]));
    querySelector(selector) { return this.controls[selector.match(/"([^"]+)"/u)[1]] ?? null; }
    showModal() { this.open = true; }
    close() { this.open = false; this.dispatchEvent(new Event('close')); }
  }
  const dialog = new Dialog();
  let defaults = 0;
  const review = connectSettingsChangeReview({ dialog, getDefault: async () => { defaults++; }, translateKey: String });
  const current = { preset_id: 'old', request_parameters: { temperature: 0.5 } };
  const next = { preset_id: 'new', request_parameters: { temperature: 0.8 } };
  const pending = review('model.request_parameters', current, next, '生成設定',
    { allowReset: false, skipDefault: true, appliesAt: 'next_request' });
  for (let i = 0; i < 10 && !dialog.open; i++) await Promise.resolve();
  assert.equal(dialog.open, true);
  assert.equal(defaults, 0);
  assert.equal(dialog.controls.reset.disabled, true);
  assert.equal(dialog.controls.scope.textContent, 'gui_review_next_request');
  assert.deepEqual(JSON.parse(dialog.controls.current.textContent), current);
  assert.deepEqual(JSON.parse(dialog.controls.next.textContent), next);
  dialog.controls.cancel.dispatchEvent(new Event('click'));
  assert.deepEqual(await pending, { accepted: false });
});

test('設定の適用時点と初期値を変更単位で区別する', () => {
  const immediate = createSettingsChangeReview('gui.show_request_time', false, true, false);
  assert.equal(immediate.scope, 'immediate');
  assert.equal(immediate.current, false);
  assert.equal(immediate.next, true);
  assert.equal(immediate.defaultValue, false);
  for (const path of ['interface_language', 'koboldcpp.paths.executable']) {
    assert.equal(createSettingsChangeReview(path, 'a', 'b', 'c').scope, 'restart');
  }
  assert.equal(createSettingsChangeReview('json_indent', 2, 2, 0).changed, false);
  assert.equal(createSettingsChangeReview('json_indent', 2, 3, undefined).hasDefault, false);
});

test('起動引数の内容は確認表示に露出させない', () => {
  const review = createSettingsChangeReview('koboldcpp.startup_parameters', [], [{ name: 'token', value: 'secret' }], []);
  assert.equal(review.sensitive, true);
  assert.equal(formatSettingsReviewValue(review.next, { sensitive: true }), '•••');
});

test('複数の設定提案は適用時点と秘匿値をまとめて確認し、取消で破棄する', async () => {
  class Control extends EventTarget {
    textContent = ''; hidden = false; children = [];
    append(...children) { this.children.push(...children); }
    replaceChildren(...children) { this.children = children; }
  }
  class Dialog extends EventTarget {
    controls = Object.fromEntries(['label', 'current', 'next', 'default', 'scope', 'reset', 'cancel', 'save', 'edit-field', 'batch']
      .map(key => [key, new Control()]));
    values = new Control();
    ownerDocument = { createElement: () => new Control() };
    querySelector(selector) { return selector === '.settings-review-values' ? this.values : this.controls[selector.match(/"([^"]+)"/u)[1]]; }
    showModal() { this.open = true; }
    close() { this.open = false; this.dispatchEvent(new Event('close')); }
  }
  const dialog = new Dialog();
  const review = connectSettingsChangeReview({ dialog, getDefault: async () => undefined, translateKey: String });
  const changes = [{ path: 'koboldcpp.startup_parameters', current: [], value: [{ name: 'token', value: 'secret' }] },
    { path: 'json_indent', current: 2, value: 3, appliesAt: 'next_request' }];
  const pending = review.batch(changes);
  for (let i = 0; i < 10 && !dialog.open; i++) await Promise.resolve();
  assert.equal(dialog.controls.batch.children.length, 2);
  assert.match(dialog.controls.batch.children[0].children[1].textContent, /•••.*gui_review_restart/u);
  assert.doesNotMatch(dialog.controls.batch.children[0].children[1].textContent, /secret/u);
  assert.match(dialog.controls.batch.children[1].children[1].textContent, /gui_review_next_request/u);
  dialog.controls.cancel.dispatchEvent(new Event('click'));
  assert.deepEqual(await pending, { accepted: false, changes: [] });
});

test('確認の取消は保存せず、初期値選択は保存したときだけ返す', async () => {
  class Control extends EventTarget { textContent = ''; disabled = false; }
  class Dialog extends EventTarget {
    controls = Object.fromEntries(['label', 'current', 'next', 'default', 'scope', 'reset', 'cancel', 'save'].map((key) => [key, new Control()]));
    querySelector(selector) { return this.controls[selector.match(/"([^"]+)"/u)[1]]; }
    showModal() { this.open = true; }
    close() { this.open = false; this.dispatchEvent(new Event('close')); }
  }
  const dialog = new Dialog();
  const review = connectSettingsChangeReview({ dialog, getDefault: async () => 1, translateKey: (key) => key });
  const click = (key) => dialog.controls[key].dispatchEvent(new Event('click'));
  const waitOpen = async () => { for (let i = 0; i < 10 && !dialog.open; i++) await Promise.resolve(); assert.equal(dialog.open, true); };
  const cancelled = review('json_indent', 2, 3, '字下げ');
  await waitOpen();
  assert.equal(dialog.controls.current.textContent, '2');
  click('reset');
  assert.equal(dialog.controls.next.textContent, '1');
  click('cancel');
  assert.equal((await cancelled).accepted, false);
  const saved = review('json_indent', 2, 3);
  await waitOpen();
  click('reset');
  click('save');
  const result = await saved;
  assert.equal(result.accepted, true);
  assert.equal(result.value, 1);
});

test('会話提案の編集値は保存時だけ返し、不正な数値は確認を継続する', async () => {
  class Control extends EventTarget {
    textContent = ''; value = ''; disabled = false;
    setCustomValidity(value) { this.validationMessage = value; }
    reportValidity() { return !this.validationMessage; }
  }
  class Dialog extends EventTarget {
    controls = Object.fromEntries(['label', 'current', 'next', 'default', 'scope', 'reset', 'cancel', 'save', 'edit', 'edit-field']
      .map(key => [key, new Control()]));
    querySelector(selector) { return this.controls[selector.match(/"([^"]+)"/u)[1]]; }
    showModal() { this.open = true; }
    close() { this.open = false; this.dispatchEvent(new Event('close')); }
  }
  const dialog = new Dialog();
  const review = connectSettingsChangeReview({ dialog, getDefault: async () => 100, translateKey: String });
  const result = review('gui.font_scale', 100, 110, '文字', { editable: true, appliesAt: 'next_request' });
  for (let i = 0; i < 10 && !dialog.open; i++) await Promise.resolve();
  assert.equal(dialog.controls.scope.textContent, 'gui_review_next_request');
  dialog.controls.edit.value = 'invalid';
  dialog.controls.save.dispatchEvent(new Event('click'));
  assert.equal(dialog.open, true);
  assert.ok(dialog.controls.edit.validationMessage);
  dialog.controls.edit.value = '120';
  dialog.controls.edit.dispatchEvent(new Event('input'));
  dialog.controls.save.dispatchEvent(new Event('click'));
  assert.deepEqual(await result, { accepted: true, value: 120 });
});
