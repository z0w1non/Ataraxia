import test from 'node:test';
import assert from 'node:assert/strict';
import { connectAgentMedia } from '../../src/electron/agent-media-ui.js';
import { connectAdditionalLoras } from '../../src/electron/additional-loras-ui.js';

const image = { type: 'image', settings: { modelId: 'sdxl-base-1', prompt: 'Landscape', negative: '',
  width: 512, height: 512, steps: 20, cfg: 7, seed: 12, count: 2, seriesDenoise: 0.4,
  lora: { id: 'pixel-art-xl', strength: 0.8 }, detailer: { id: 'anime-face-detector', confidence: 0.5, denoise: 0.3 } } };

test('追加 LoRA 行は任意の順序と強度を復元し削除できる', () => {
  class Element {
    children = []; events = new Map(); value = ''; attributes = {};
    classList = { add() {}, remove() {} };
    get options() { return this.children; }
    append(...items) { for (const item of items) { item.remove(); item.parent = this; this.children.push(item); } }
    replaceChildren() { for (const item of [...this.children]) item.remove(); }
    before() {} after() {} focus() {}
    setAttribute(key, value) { this.attributes[key] = value; }
    addEventListener(name, fn) { this.events.set(name, fn); }
    removeEventListener(name) { this.events.delete(name); }
    remove() { if (this.parent) { this.parent.children.splice(this.parent.children.indexOf(this), 1); this.parent = null; } }
  }
  const document = { createElement: () => new Element() };
  const primary = new Element(), strength = new Element(), add = new Element(), container = new Element();
  const list = connectAdditionalLoras({ document, primary, strength, add, container, format: key => key });
  const models = Array.from({ length: 20 }, (_, index) => ({ id: 'lora-' + index, label: 'LoRA ' + index, version: '1' }));
  list.setModels(models);
  const values = models.map((model, index) => ({ id: model.id, strength: (index % 5 - 2) / 2 }));
  list.set(values);
  assert.deepEqual(list.read(), values);
  container.children[0].children[3].events.get('click')();
  assert.deepEqual(list.read(), values.slice(1));
  container.children[0].children[0].events.get('keydown')({ key: 'ArrowDown', preventDefault() {} });
  assert.deepEqual(list.read(), [values[2], values[1], ...values.slice(3)]);
  add.events.get('click')();
  assert.equal(container.children.length, 20);
  list.setBusy(true); assert.equal(add.disabled, true);
  list.dispose(); assert.equal(container.children.length, 0);
});

test('生成画面は提案を編集可能にし確認した条件を送る', async () => {
  const controls = new Map(['instruction', 'proposal', 'propose', 'run', 'cancel', 'status'].map(id => [id, {
    value: '', listeners: new Map(), addEventListener(event, fn) { this.listeners.set(event, fn); },
    removeEventListener(event) { this.listeners.delete(event); }
  }]));
  let received;
  const dispose = connectAgentMedia({ document: { querySelector: key => controls.get(key.replace('#agent-media-', '')) },
    format: key => key, api: { propose: async () => image, run: async value => { received = value; return { id: 'saved' }; }, cancel() {} } });
  await controls.get('propose').listeners.get('click')();
  assert.deepEqual(JSON.parse(controls.get('proposal').value), image);
  const edited = { ...image, settings: { ...image.settings, seed: 42 } };
  controls.get('proposal').value = JSON.stringify(edited);
  await controls.get('run').listeners.get('click')();
  assert.equal(received.settings.seed, 42);
  dispose();
});

test('管理 LoRA の選択と強度を画像の提案と生成に反映し解除できる', async () => {
  const controls = new Map(['instruction', 'proposal', 'propose', 'run', 'cancel', 'status', 'lora', 'lora-strength']
    .map(id => [id, { value: '', options: [], listeners: new Map(),
      append(option) { this.options.push(option); },
      addEventListener(event, fn) { this.listeners.set(event, fn); },
      removeEventListener(event) { this.listeners.delete(event); } }]));
  controls.get('lora-strength').value = '1';
  let received;
  const document = { querySelector: key => controls.get(key.replace('#agent-media-', '')), createElement: () => ({}) };
  const dispose = connectAgentMedia({ document, format: key => key,
    listModels: async () => [{ id: 'ink', label: 'Ink', version: '1', capabilities: ['image-lora'] },
      { id: 'base', capabilities: ['image'] }],
    api: { propose: async () => image, run: async value => { received = value; return { id: 'saved' }; }, cancel() {} } });
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(controls.get('lora').options.map(option => option.value), ['ink']);
  assert.equal(controls.get('lora-strength').disabled, true);
  await controls.get('propose').listeners.get('click')();
  controls.get('lora').value = 'ink'; controls.get('lora').listeners.get('change')();
  assert.equal(controls.get('lora-strength').disabled, false);
  controls.get('lora-strength').value = '0.6'; controls.get('lora-strength').listeners.get('input')();
  assert.deepEqual(JSON.parse(controls.get('proposal').value).settings.loras, [{ id: 'ink', strength: 0.6 }]);
  controls.get('lora').value = ''; controls.get('lora').listeners.get('change')();
  assert.deepEqual(JSON.parse(controls.get('proposal').value).settings.loras, image.settings.loras);
  controls.get('lora').value = 'ink'; controls.get('lora').listeners.get('change')();
  await controls.get('run').listeners.get('click')();
  assert.deepEqual(received.settings.loras, [{ id: 'ink', strength: 0.6 }]);
  dispose();
});
