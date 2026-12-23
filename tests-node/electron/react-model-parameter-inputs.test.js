import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ModelParameterInputs } from '../../src/electron/react-model-parameter-inputs.js';
import { MODEL_REQUEST_PARAMETER_RULES } from '../../src/domain/model-request-parameters.js';

test('生成設定は数値欄とスライダーを同じ制約と名前で描画する', () => {
  const messages = Object.fromEntries(Object.keys(MODEL_REQUEST_PARAMETER_RULES).flatMap(name =>
    [[`gui_param_${name}`, name], [`gui_param_help_${name}`, name + ' help']]));
  messages.gui_param_seed_auto = '自動';
  const html = renderToStaticMarkup(createElement(ModelParameterInputs, { translate: String, messages }));
  for (const [name, rule] of Object.entries(MODEL_REQUEST_PARAMETER_RULES)) {
    const input = html.match(new RegExp('<input[^>]*id="model-parameter-' + name + '"[^>]*>', 'u'))?.[0] ?? '';
    assert.match(input, /type="number"/u);
    assert.ok(input.includes('min="' + rule.min + '"') && input.includes('max="' + rule.max + '"'));
    assert.ok(input.includes('step="' + rule.step + '"') && input.includes('form="model-settings-form"'));
    assert.ok(input.includes('aria-label="' + name + '"') && input.includes('data-tooltip="' + name + ' help"'));
    if (name !== 'seed') assert.ok(html.includes('id="model-parameter-' + name + '-range"'));
  }
  assert.match(html, /id="model-parameter-seed-auto"/u);
});
