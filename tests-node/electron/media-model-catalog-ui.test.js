import test from 'node:test';
import assert from 'node:assert/strict';
import { connectMediaModelCatalog } from '../../src/electron/media-model-catalog-ui.js';
import { inferMediaModelVersion, mediaModelDisplayName, readMediaModelMetadata } from '../../src/electron/media-model-metadata-fields.js';

test('未入力は未設定として渡し、明示された版だけを候補にする', () => {
  assert.deepEqual(readMediaModelMetadata(() => ''), { version: null, license: null, ram_bytes: null, vram_bytes: null });
  assert.equal(inferMediaModelVersion('C:\\Models\\sample_v1.2.safetensors'), 'v1.2');
  assert.equal(inferMediaModelVersion('sample_fp16.safetensors'), '');
  assert.equal(mediaModelDisplayName({ label: 'sample', version: null }), 'sample');
});

test('モデル台帳画面は登録と解除を明示操作に限定する', async () => {
  const elements = new Map();
  for (const id of ['register-form', 'list', 'refresh', 'remove', 'status', 'register', 'label', 'version', 'license',
    'ram', 'vram', 'quality', 'speed', 'select', 'details', 'mode', 'budget-ram', 'budget-vram',
    'location', 'copy', 'move', 'remove-location', 'acquire', 'cancel-acquire', 'file-list', 'file-refresh', 'kind']) {
    elements.set('#media-model-' + id, { value: '', listeners: new Map(),
      addEventListener(name, fn) { this.listeners.set(name, fn); },
      removeEventListener(name) { this.listeners.delete(name); },
      replaceChildren(...items) { this.value = items[0]?.value ?? ''; } });
  }
  const item = id => elements.get('#media-model-' + id);
  for (const [id, value] of Object.entries({ label: 'sample', version: '1', license: 'test',
    ram: '2', vram: '1', quality: '70', speed: '60' })) item(id).value = value;
  let registered, acquired, removed = false;
  const api = { files: async () => [{ id: 'file-1', name: 'sample.safetensors' }],
    list: async () => [{ id: 'model-1', label: 'sample', version: '1', sourceAssetId: 'sdxl-base-1' }],
    select: async () => ({ model: { id: 'model-1' } }), copy: async () => ({}), move: async () => ({}), removeLocation: async () => ({}),
    register: async input => { registered = input; return { id: 'model-1' }; },
    unregister: async () => { removed = true; return { cancelled: false }; } };
  const ui = connectMediaModelCatalog({ document: { querySelector: key => elements.get(key), createElement: () => ({}),
    addEventListener() {}, removeEventListener() {} },
    api, assets: { install: async (resume, id, token) => { acquired = [resume, id, token]; return { ok: true }; }, cancel: async () => {} }, format: key => key });
  assert.equal(registered, undefined);
  await Promise.resolve();
  item('file-list').value = 'file-1';
  item('file-list').selectedOptions = [{ modelAnalysis: { candidates: [{ kind: 'lora', confidence: 'high' }] } }];
  item('file-list').listeners.get('change')();
  assert.equal(item('kind').value, 'lora');
  item('file-list').selectedOptions = [{ modelAnalysis: { candidates: [{ kind: 'upscale', confidence: 'medium' }] } }];
  item('file-list').listeners.get('change')();
  assert.equal(item('kind').value, 'lora');
  await item('register-form').listeners.get('submit')({ preventDefault() {} });
  assert.equal(registered.fileId, 'file-1');
  assert.equal(registered.ram_bytes, 2 * 1024 ** 3);
  assert.equal(item('list').value, 'model-1');
  item('mode').value = 'balanced';
  await item('select').listeners.get('click')();
  assert.match(item('status').textContent, /selected/u);
  await item('acquire').listeners.get('click')();
  assert.deepEqual(acquired.slice(0, 2), [undefined, 'sdxl-base-1']);
  assert.match(acquired[2], /^[a-f0-9-]{36}$/u);
  await item('remove').listeners.get('click')();
  assert.equal(removed, true);
  ui.dispose();
  assert.equal(item('register-form').listeners.size, 0);
});
