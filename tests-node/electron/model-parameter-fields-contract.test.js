import { MODEL_PARAMETER_FIELDS } from '../../src/electron/model-parameter-definition.js';
import { createModelParameterTestGrid } from '../test-infrastructure/model-parameter-test-grid.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createModelParameterFields } from '../../src/electron/model-parameter-fields.js';
import { MODEL_REQUEST_PARAMETER_RULES } from '../../src/domain/model-request-parameters.js';

const root = new URL('../../', import.meta.url);
const read = (file) => readFile(new URL(file, root), 'utf8');

test('model settings expose accessible individual numeric fields and a separate stop list', async () => {
  const html = await read('src/electron/index.html');
  const moduleSource = await read('src/electron/react-model-parameter-inputs.js');
  assert.match(html, /id="model-parameter-grid"/u);
  assert.match(html, /id="model-parameter-stop"/u);
  assert.match(html, /id="settings-page-generation"[^>]*data-settings-content="generation"/u);
  assert.match(html, /id="model-parameter-stop"[^>]*form="model-settings-form"/u);
  assert.match(moduleSource, /form: 'model-settings-form'/u,
    '動的な数値入力も共有設定formへ所属させてください');
  assert.match(html, /id="model-request-parameters"[^>]*hidden[^>]*readonly/u);
  assert.doesNotMatch(html, /生成パラメータのJSONオブジェクト/u);
});

test('numeric field metadata covers supported bounds and the project UI reads the structured fields', async () => {
  const [moduleSource, ui, css] = await Promise.all([
    read('src/electron/react-model-parameter-inputs.js'), read('src/electron/project-ui.js'), read('src/electron/styles.css'),
  ]);
  for (const field of ['context_size', 'max_tokens', 'temperature', 'top_p', 'top_k',
    'presence_penalty', 'frequency_penalty', 'repetition_penalty', 'seed']) {
    assert.ok(MODEL_PARAMETER_FIELDS.some(([name]) => name === field), `missing field metadata: ${field}`);
  }
  assert.match(ui, /createModelParameterFields/u);
  assert.match(ui, /modelParameterFields\.read\(\)/u);
  assert.match(ui, /modelRequestParameters\.value = JSON\.stringify\(modelParameterFields\.read\(\), null, 2\)/u,
    '省略された項目を含め、表示した入力とミラーを同じ値から初期化する');
  assert.match(moduleSource, /model-parameter-seed-auto/u);
  assert.match(moduleSource, /gui_param_seed_auto/u);
  assert.match(moduleSource, /icon: 'dice'/u);
  assert.match(css, /model-parameter-grid/u);
  assert.match(css, /model-parameter-stop/u);
  const main = await read('src/electron/main.js');
  const englishSmoke = main.slice(main.indexOf('const localeSettingsToggle'));
  assert.match(englishSmoke, /localeParameterFields[\s\S]*model-parameter-' \+ name[\s\S]*model-parameter-mirror/u);
  assert.match(main, /model-parameter-seed-auto'\)\.click\(\)/u);
});

test('GUIの数値欄は不正入力を拒否し停止文字列を含めて往復する', () => {
  class Element {
    constructor(tagName) {
      this.tagName = tagName;
      this.classList = { add() {} };
      this.dataset = {};
      this.attributes = new Map();
      this.listeners = new Map();
      this.children = [];
      this.value = '';
    }
    setAttribute(name, value) { this.attributes.set(name, value); }
    addEventListener(name, handler) { this.listeners.set(name, handler); }
    append(...items) { this.children.push(...items); }
    before() {}
    dispatchEvent(event) { this.listeners.get(event.type)?.(event); return true; }
  }
  const stopInput = new Element('textarea');
  stopInput.id = 'model-parameter-stop';
  const messages = Object.fromEntries(
      Object.keys(MODEL_REQUEST_PARAMETER_RULES).flatMap((name) => [
        [`gui_param_${name}`, name], [`gui_param_help_${name}`, `${name} help`],
      ]).concat([['gui_param_stop', 'stop'], ['gui_param_seed_auto', 'automatic']]),
    );
  const grid = createModelParameterTestGrid(Element, String, messages);
  const fields = createModelParameterFields({ grid, stopInput, stopLabel: new Element('label'), translate: String, messages });
  const values = {
    context_size: 12288, max_tokens: 2048, temperature: 0.73, top_p: 0.85, top_k: 40,
    presence_penalty: -0.25, frequency_penalty: 0.35, repetition_penalty: 1.15,
    seed: 12345, stop: ['END', 'HALT'], custom_vendor_flag: true,
  };
  fields.render(values);
  assert.deepEqual(fields.read(), values);
  for (const invalid of ['', ' ', 'NaN', '-0.01', '2.01', '0.001']) {
    fields.controls.get('temperature').input.value = invalid;
    assert.throws(() => fields.read(), undefined, `不正な数値 ${JSON.stringify(invalid)} を保存しない`);
  }
  fields.render(values);
  assert.deepEqual(fields.read(), values, '再入力後は元の値を保持する');
});
