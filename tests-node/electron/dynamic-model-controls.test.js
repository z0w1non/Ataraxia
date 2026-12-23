import { createModelParameterTestGrid } from '../test-infrastructure/model-parameter-test-grid.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createModelParameterFields } from '../../src/electron/model-parameter-fields.js';
import { MODEL_REQUEST_PARAMETER_RULES } from '../../src/domain/model-request-parameters.js';

class Element {
  constructor(tagName) {
    this.tagName = tagName;
    this.classes = new Set();
    this.classList = { add: (name) => this.classes.add(name) };
    this.dataset = {};
    this.attributes = new Map();
    this.listeners = new Map();
    this.children = [];
  }
  setAttribute(name, value) { this.attributes.set(name, value); }
  addEventListener(name, handler) { this.listeners.set(name, handler); }
  append(...items) { this.children.push(...items); }
  before(item) { this.previous = item; }
  dispatchEvent(event) { this.listeners.get(event.type)?.(event); return true; }
}

test('動的な数値・スライダー・シード操作は共有クラスと入力状態を維持する', () => {
  const stopInput = new Element('textarea');
  stopInput.id = 'stop';
  const messages = Object.fromEntries(Object.keys(MODEL_REQUEST_PARAMETER_RULES).flatMap((name) => [
    ['gui_param_' + name, name], ['gui_param_help_' + name, name + ' help'],
  ]).concat([['gui_param_stop', 'Stop'], ['gui_param_seed_auto', 'Automatic']]));
  const grid = createModelParameterTestGrid(Element, String, messages);
  const stopLabel = new Element('label');
  const fields = createModelParameterFields({ grid, stopInput, stopLabel, messages, translate: String });
  fields.render({ temperature: 0.5, seed: 42, stop: ['END'], vendor_flag: true });
  for (const [name, { input, slider }] of fields.controls) {
    assert.ok(input.classes.has('ui-input'), name);
    assert.equal(input.attributes.get('aria-label'), name);
    assert.equal(input.attributes.get('data-tooltip'), name + ' help');
    if (slider) assert.ok(slider.classes.has('ui-input'), name);
  }
  const { input, slider } = fields.controls.get('temperature');
  slider.value = '0.8';
  slider.dispatchEvent({ type: 'input' });
  assert.equal(input.value, '0.8');
  input.value = '0.6';
  input.dispatchEvent({ type: 'input' });
  assert.equal(slider.value, '0.6');
  const seedButton = grid.children.flatMap((field) => field.children).find((child) => child.id === 'model-parameter-seed-auto');
  assert.ok(seedButton.classes.has('ui-button'));
  seedButton.dispatchEvent({ type: 'click' });
  assert.equal(fields.controls.get('seed').input.value, '-1');
  assert.equal(fields.read().temperature, 0.6);
  assert.equal(fields.read().seed, -1);
  assert.equal(fields.read().vendor_flag, true);
  assert.equal(stopLabel.htmlFor, 'stop');
  assert.equal(stopLabel.textContent, 'Stop');
});
