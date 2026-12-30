import test from 'node:test';
import assert from 'node:assert/strict';
import { connectTextModelAcquisition } from '../../src/electron/text-model-acquisition-ui.js';
import { connectMediaModelAcquisition } from '../../src/electron/media-model-acquisition-ui.js';

test('メディアモデルは確認後に取得し音声認識と埋め込みだけを明示登録する', async () => {
  const controls = new Map(['select', 'preview', 'details', 'install', 'cancel', 'status', 'register'].map(id => [id, {
    value: '', listeners: new Map(), addEventListener(event, fn) { this.listeners.set(event, fn); },
    removeEventListener(event) { this.listeners.delete(event); },
    replaceChildren(...items) { this.items = items; this.value = items[0]?.value ?? ''; }
  }]));
  const element = id => controls.get(id), click = id => element(id).listeners.get('click')();
  let installs = 0, registrations = 0, refreshed = 0, unsubscribed = false;
  const ui = connectMediaModelAcquisition({ document: { querySelector: key => element(key.replace('#media-model-acquisition-', '')),
    createElement: () => ({}) }, format: key => key, createToken: () => 'token', onInstalled: () => { refreshed++; }, api: {
    status: async () => ({ installed: false }), cancel: async () => {}, onProgress: () => () => { unsubscribed = true; },
    install: async (_resume, id, token) => { assert.equal(id, 'kobold-whisper-small-q5'); assert.equal(token, 'token'); installs++; return { ok: true, version: 'fixed' }; },
    registerModel: async id => { assert.equal(id, 'kobold-whisper-small-q5'); registrations++; }
  } });
  assert.equal(element('install').disabled, true);
  element('select').value = 'birefnet'; await click('preview');
  assert.match(element('details').textContent, /SHA-256/u); assert.equal(element('register').disabled, true);
  element('select').value = 'kobold-whisper-small-q5'; element('select').listeners.get('change')();
  assert.equal(element('install').disabled, true); await click('preview'); await click('install');
  assert.equal(installs, 1); assert.equal(element('register').disabled, false);
  await click('register'); assert.equal(registrations, 1); assert.equal(refreshed, 1);
  ui.dispose(); assert.ok(unsubscribed && [...controls.values()].every(item => !item.listeners.size));
});

test('取得画面は確認と未検証の明示許可を要し完了後に一覧を更新する', async () => {
  const ids = ['purpose', 'context', 'recommend', 'gpu', 'gpu-fit', 'distribution', 'family', 'capacity', 'catalog', 'catalog-preview', 'repository', 'file', 'preview',
    'details', 'resources', 'estimate', 'page', 'license', 'base', 'unverified', 'install', 'cancel'];
  const elements = new Map(ids.map(id => [id, { value: '', checked: false, listeners: new Map(),
    addEventListener(event, fn) { this.listeners.set(event, fn); },
    removeEventListener(event) { this.listeners.delete(event); },
    replaceChildren(...items) { this.value = items[0]?.value ?? ''; } }]));
  const element = id => elements.get(id), click = id => element(id).listeners.get('click')();
  let installs = 0, refreshed = 0;
  const ui = connectTextModelAcquisition({ document: { querySelector: key => element(key.replace('#text-model-', '')),
    createElement: () => ({}) }, format: key => key, onInstalled: async () => { refreshed++; }, api: {
    list: async () => [], preview: async () => ({ id: 'review', file: 'x.gguf', bytes: 10, sha256: null,
      revision: 'revision', directory: 'directory' }),
    install: async input => { assert.equal(input.id, 'review'); assert.equal(input.allowUnverified, true); installs++; },
    onProgress: () => () => {},
  } });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(element('install').disabled, true);
  click('preview'); await new Promise(resolve => setImmediate(resolve));
  assert.match(element('details').textContent, /unverified_hash/u);
  assert.equal(element('install').disabled, true);
  element('unverified').checked = true; element('unverified').listeners.get('change')();
  assert.equal(element('install').disabled, false);
  await click('install');
  assert.equal(installs, 1); assert.equal(refreshed, 1); assert.equal(element('install').disabled, true);
  ui.dispose(); assert.ok([...elements.values()].every(item => item.listeners.size === 0));
});

test('GPU 系列と容量見込みの絞り込みは取得候補の元の番号を保持する', async () => {
  const ids = ['purpose', 'context', 'recommend', 'gpu', 'gpu-fit', 'distribution', 'family', 'capacity', 'catalog',
    'catalog-preview', 'repository', 'file', 'preview', 'details', 'resources', 'estimate', 'page', 'license', 'base', 'unverified', 'install', 'cancel'];
  const controls = new Map(ids.map(id => [id, { value: '', checked: false, listeners: new Map(),
    addEventListener(event, fn) { this.listeners.set(event, fn); }, removeEventListener(event) { this.listeners.delete(event); },
    replaceChildren(...items) { this.items = items; this.value = items[0]?.value ?? ''; } }]));
  const first = { repository: 'a/a', file: 'a.gguf', family: 'Qwen', familyRoot: 'Qwen', purposes: ['work'], bytes: 10 };
  const second = { ...first, repository: 'b/b', file: 'b.gguf' };
  const element = id => controls.get(id);
  element('purpose').value = 'work'; element('context').value = '4096';
  const ui = connectTextModelAcquisition({ document: { querySelector: key => element(key.replace('#text-model-', '')),
    createElement: () => ({}) }, format: key => key, onInstalled() {}, api: {
    list: async () => [first, second], onProgress: () => () => {},
    recommend: async () => ({ resources: { gpuFamily: 'RTX 40', freeRam: 10, freeVram: 20 },
      results: Array.from({ length: 200 }, (_, index) => ({ model: index % 2 ? second : first, status: 'gpu', required: 2 * 1024 ** 3 })),
      byGpuFamily: { 'RTX 30': [{ model: second, status: 'gpu', required: 1024 ** 3 }, { model: first, status: 'insufficient', required: 9 * 1024 ** 3 }] } }),
  } });
  await new Promise(resolve => setImmediate(resolve));
  await element('recommend').listeners.get('click')();
  assert.equal(element('details').textContent, '');
  assert.ok(element('resources').textContent.length < 150);
  assert.match(element('estimate').textContent, /2\.00 GiB/u);
  element('gpu').value = 'RTX 30'; element('gpu').listeners.get('change')();
  element('gpu-fit').checked = true; element('gpu-fit').listeners.get('change')();
  assert.equal(element('catalog').items.length, 1);
  assert.equal(element('catalog').value, '1');
  assert.match(element('estimate').textContent, /1\.00 GiB/u);
  element('purpose').listeners.get('change')();
  assert.equal(element('gpu-fit').checked, false); assert.equal(element('gpu').disabled, true);
  ui.dispose();
});

import { connectInitialSetup } from '../../src/electron/initial-setup-ui.js';
test('初期セットアップは取得確認と互換性検査の後だけ設定を変更する', async () => {
  function element() {
    return { value: '', checked: false, children: [], listeners: new Map(),
      append(...children) { this.children.push(...children); },
      replaceChildren(...children) { this.children = children; this.value = children[0]?.value ?? ''; },
      querySelectorAll(selector) {
        const inputs = this.children.map(child => child.children?.[0]).filter(Boolean);
        return selector === 'input:checked' ? inputs.filter(input => input.checked) : inputs;
      },
      addEventListener(key, fn) { this.listeners.set(key, fn); },
      removeEventListener(key) { this.listeners.delete(key); } };
  }
  const controls = new Map(['backend', 'model', 'features', 'preview', 'start', 'cancel', 'details', 'status', 'launch']
    .map(key => [key, element()]));
  const get = key => controls.get(key), click = key => get(key).listeners.get('click')();
  const calls = [];
  get('backend').value = 'llama-cpp'; get('launch').checked = true;
  const ui = connectInitialSetup({ document: {
    querySelector: key => get(key.replace('#initial-setup-', '')),
    createElement: () => element(), createTextNode: text => ({ text })
  }, translate: key => key, onConfigured: async () => calls.push('refresh'), api: {
    textModels: { list: async () => [{ file: 'Qwen3-4B-Q4_K_M.gguf', label: 'Qwen', bytes: 100, license: 'Apache-2.0' }],
      catalogPreview: async () => ({ id: 'preview', sha256: 'hash', directory: '/models' }),
      install: async input => { assert.deepEqual(input, { id: 'preview', select: true }); calls.push('model'); } },
    initialSetup: { inspect: async () => ({ installed: true }), select: async id => calls.push(id) },
    models: { startKoboldCpp: async () => { calls.push('start'); return { state: 'running' }; } },
    managedMediaAssets: { status: async () => ({ installed: true }), registerModel: async () => calls.push('register') }
  } });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(get('start').disabled, true);
  const feature = get('features').children.map(label => label.children[0]).find(input => input.value === 'transcription');
  feature.checked = true;
  await click('preview'); assert.equal(get('status').textContent, 'setup_kobold_required');
  get('backend').value = 'koboldcpp';
  await click('preview'); assert.match(get('details').textContent, /\/models/u);
  assert.equal(get('start').disabled, false);
  await click('start');
  assert.deepEqual(calls, ['model', 'koboldcpp', 'register', 'start', 'refresh']);
  assert.equal(get('status').textContent, 'setup_complete');
  ui.dispose();
});
