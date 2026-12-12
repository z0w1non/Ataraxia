import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const root = new URL('../../', import.meta.url);
const read = (file) => readFile(new URL(file, root), 'utf8');

test('model settings expose accessible individual numeric fields and a separate stop list', async () => {
  const html = await read('src/electron/index.html');
  const moduleSource = await read('src/electron/model-parameter-fields.js');
  assert.match(html, /id="model-parameter-grid"/u);
  assert.match(html, /id="model-parameter-stop"/u);
  assert.match(html, /id="settings-page-generation"[^>]*data-settings-content="generation"/u);
  assert.match(html, /id="model-parameter-stop"[^>]*form="model-settings-form"/u);
  assert.match(moduleSource, /input\.setAttribute\('form', 'model-settings-form'\)/u,
    '動的な数値入力も共有設定formへ所属させてください');
  assert.match(html, /id="model-request-parameters"[^>]*hidden[^>]*readonly/u);
  assert.doesNotMatch(html, /生成パラメータのJSONオブジェクト/u);
});

test('numeric field metadata covers supported bounds and the project UI reads the structured fields', async () => {
  const [moduleSource, ui, css] = await Promise.all([
    read('src/electron/model-parameter-fields.js'), read('src/electron/project-ui.js'), read('src/electron/styles.css'),
  ]);
  for (const field of ['context_size', 'max_tokens', 'temperature', 'top_p', 'top_k',
    'presence_penalty', 'frequency_penalty', 'repetition_penalty', 'seed']) {
    assert.ok(moduleSource.includes(field), `missing field metadata: ${field}`);
  }
  assert.match(ui, /createModelParameterFields/u);
  assert.match(ui, /modelParameterFields\.read\(\)/u);
  assert.match(moduleSource, /model-parameter-seed-auto/u);
  assert.match(moduleSource, /gui_param_seed_auto/u);
  assert.match(moduleSource, /automaticButton\.dataset\.icon\s*=\s*'dice'/u);
  assert.match(css, /model-parameter-grid/u);
  assert.match(css, /model-parameter-stop/u);
  const main = await read('src/electron/main.js');
  const englishSmoke = main.slice(main.indexOf('const localeSettingsToggle'));
  assert.match(englishSmoke, /localeParameterFields[\s\S]*model-parameter-' \+ name[\s\S]*model-parameter-mirror/u);
  assert.match(main, /model-parameter-seed-auto'\)\.click\(\)/u);
});
