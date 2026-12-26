import test from 'node:test';
import assert from 'node:assert/strict';
import { connectMediaModelCatalog } from '../../src/electron/media-model-catalog-ui.js';

test('モデル台帳画面は登録と解除を明示操作に限定する', async () => {
  const elements = new Map();
  for (const id of ['register-form', 'list', 'refresh', 'remove', 'status', 'register', 'label', 'version', 'license',
    'ram', 'vram', 'quality', 'speed']) {
    elements.set('#media-model-' + id, { value: '', listeners: new Map(),
      addEventListener(name, fn) { this.listeners.set(name, fn); },
      removeEventListener(name) { this.listeners.delete(name); },
      replaceChildren(...items) { this.value = items[0]?.value ?? ''; } });
  }
  const item = id => elements.get('#media-model-' + id);
  for (const [id, value] of Object.entries({ label: 'sample', version: '1', license: 'test',
    ram: '2', vram: '1', quality: '70', speed: '60' })) item(id).value = value;
  let registered, removed = false;
  const api = { list: async () => [{ id: 'model-1', label: 'sample', version: '1' }],
    register: async input => { registered = input; return { id: 'model-1' }; },
    unregister: async () => { removed = true; return { cancelled: false }; } };
  const ui = connectMediaModelCatalog({ document: { querySelector: key => elements.get(key), createElement: () => ({}) },
    api, format: key => key });
  assert.equal(registered, undefined);
  await item('register-form').listeners.get('submit')({ preventDefault() {} });
  assert.equal(registered.ram_bytes, 2 * 1024 ** 3);
  assert.equal(item('list').value, 'model-1');
  await item('remove').listeners.get('click')();
  assert.equal(removed, true);
  ui.dispose();
  assert.equal(item('register-form').listeners.size, 0);
});
