import test from 'node:test';
import assert from 'node:assert/strict';
import { connectTextModelAcquisition } from '../../src/electron/text-model-acquisition-ui.js';
import { connectMediaModelAcquisition } from '../../src/electron/media-model-acquisition-ui.js';
import { createSetupInspectionCache } from '../../src/electron/setup-inspection-cache.js';
import { managedMediaAssetIds } from '../../src/domain/media-backend-assets.js';
import { withSetupInspectionTimeout } from '../../src/electron/initial-setup-ui.js';

test('応答しない導入確認は期限で失敗し、他の確認結果を待たせない', async () => {
  const pending = withSetupInspectionTimeout(() => new Promise(() => {}), 10);
  assert.equal(await withSetupInspectionTimeout(() => 'installed', 100), 'installed');
  await assert.rejects(pending, /timed out/u);
});

test('表示監視が通知しなくても機能追加タブを開くと導入確認を開始する', async () => {
  const original = globalThis.IntersectionObserver;
  globalThis.IntersectionObserver = class { observe() {} disconnect() {} };
  const make = () => ({ children: [], dataset: {}, parentElement: {}, listeners: new Map(),
    append(...nodes) { this.children.push(...nodes); }, replaceChildren(...nodes) { this.children = nodes; },
    setAttribute() {}, removeAttribute() {}, addEventListener(k, f) { this.listeners.set(k, f); },
    removeEventListener(k) { this.listeners.delete(k); } });
  const controls = new Map(['features','preview','start','cancel','details','progress','progress-label','progress-list','launch','refresh'].map(k => [k, make()]));
  const tab = make(); let inspected = 0, ui;
  try {
    ui = connectInitialSetup({ document: { querySelector: k => k === '#settings-tab-features' ? tab
      : k === '#initial-setup' ? {} : controls.get(k.replace('#initial-setup-', '')), createElement: make },
    translate: k => k, notify() {}, onConfigured: async () => {}, api: {
      models: { getSettings: async () => ({}), listKoboldCppModelFiles: async () => [] },
      textModels: { list: async () => curatedTextModels },
      initialSetup: { listStoredModels: async () => [], inspect: async () => { inspected++; return { installed: false }; }, quote: async () => ({}) },
      managedMediaAssets: { status: async () => ({ installed: false }) }
    } });
    tab.listeners.get('click')();
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(inspected, 2);
    const rows = controls.get('features').children[0].children[2].children;
    assert.equal(rows[0].children[4].children.find(node => node.className === 'setup-feature-state').dataset.state, 'missing');
  } finally { ui?.dispose(); globalThis.IntersectionObserver = original; }
});

test('機能追加は保存済み結果を表示し変更した資産だけ再検証する', async () => {
  const backing = new Map();
  const storage = { getItem: key => backing.get(key), setItem: (key, value) => backing.set(key, value) };
  let time = 1000, revision = 'a', failInventory = false;
  const calls = [], quotes = [], notices = [];
  const element = () => ({ children: [], dataset: {}, listeners: new Map(), parentElement: {},
    setAttribute(k, v) { this[k] = v; }, removeAttribute(k) { delete this[k]; },
    append(...children) { this.children.push(...children); }, replaceChildren(...children) { this.children = children; },
    addEventListener(k, f) { this.listeners.set(k, f); }, removeEventListener(k) { this.listeners.delete(k); } });
  const open = () => {
    const controls = new Map(['features','preview','start','cancel','details','progress','progress-label','progress-bar','progress-list','launch','refresh'].map(k => [k, element()]));
    const ui = connectInitialSetup({ document: { querySelector: key => controls.get(key.replace('#initial-setup-', '')), createElement: element },
      inspectionCache: createSetupInspectionCache(storage, () => time), translate: key => key, notify: key => notices.push(key), onConfigured: async () => {}, api: {
        models: { getSettings: async () => { if (failInventory) throw new Error('offline'); return { connection_profiles: [] }; }, listKoboldCppModelFiles: async () => [] },
        textModels: { list: async () => curatedTextModels },
        initialSetup: { listStoredModels: async () => [], inspect: async id => { calls.push(id); return { installed: true }; },
          quote: async id => { quotes.push(id); return { bytes: 1000000 }; },
          revisions: async () => Object.fromEntries(['inventory','backend:llama-cpp','backend:koboldcpp',
            ...managedMediaAssetIds.map(id => 'asset:' + id)].map(key => [key, key === 'asset:sdxl-base-1' ? revision : 'fixed'])) },
        managedMediaAssets: { status: async id => { calls.push(id); return { installed: true }; } }
      } });
    return { ui, controls };
  };
  const settle = () => new Promise(resolve => setImmediate(resolve));
  const first = open(); await settle(); first.ui.dispose();
  assert.ok(calls.length > 2); assert.equal(quotes.length, 2);
  calls.length = 0; quotes.length = 0;
  revision = 'b'; time += 10 * 60_000;
  const second = open();
  const rows = second.controls.get('features').children[0].children[2].children;
  assert.equal(rows[0].children[4].children.find(c => c.className === 'setup-feature-state').dataset.state, 'installed');
  await settle();
  assert.deepEqual(calls, ['sdxl-base-1']);
  assert.deepEqual(quotes, []);
  second.controls.get('refresh').listeners.get('click')(); await settle();
  assert.ok(calls.length > 2); assert.equal(quotes.length, 2);
  second.ui.dispose();
  failInventory = true;
  const third = open(); await settle();
  assert.ok(notices.includes('setup_recheck_failed'));
  const retained = third.controls.get('features').children[0].children[2].children[0];
  assert.equal(retained.children[4].children.find(c => c.className === 'setup-feature-state').dataset.state, 'installed');
  third.ui.dispose();
});

test('機能追加は判定中の行を表示し、個別の結果で選択状態を更新する', async () => {
  function element(tag = '') {
    return { tag, value: '', children: [], dataset: {}, listeners: new Map(), parentElement: {},
      setAttribute(k, v) { this[k] = v; }, append(...children) { this.children.push(...children); },
      replaceChildren(...children) { this.children = children; }, addEventListener(k, f) { this.listeners.set(k, f); },
      removeEventListener(k) { this.listeners.delete(k); }, removeAttribute(k) { delete this[k]; } };
  }
  const controls = new Map(['features','preview','start','cancel','details','progress','progress-label','progress-bar','progress-list','launch','refresh'].map(k => [k, element()]));
  let finishKobold;
  const kobold = new Promise(resolve => { finishKobold = resolve; });
  const quotes = new Map();
  const ui = connectInitialSetup({ document: { querySelector: key => controls.get(key.replace('#initial-setup-', '')), createElement: element },
    translate: key => key, notify() {}, onConfigured: async () => {}, api: {
      models: { getSettings: async () => ({ connection_profiles: [] }), listKoboldCppModelFiles: async () => [] },
      textModels: { list: async () => curatedTextModels },
      initialSetup: { listStoredModels: async () => [], inspect: async id => id === 'koboldcpp' ? kobold : { installed: true },
        quote: id => new Promise(resolve => quotes.set(id, resolve)) },
      managedMediaAssets: { status: async () => ({ installed: true }) }
    } });
  const rows = () => controls.get('features').children[0].children[2].children;
  const state = row => row.children[4].children.find(child => child.className === 'setup-feature-state');
  try {
    assert.equal(state(rows()[0]).dataset.state, 'checking');
    await new Promise(resolve => setImmediate(resolve));
    const llama = rows().find(row => row.dataset.id === 'llama-default');
    const pending = rows().find(row => row.dataset.id === 'local-default');
    assert.equal(state(llama).dataset.state, 'installed');
    assert.equal(state(pending).dataset.state, 'checking');
    assert.equal(pending.children[0].children[0].disabled, true);
    quotes.get('llama-cpp')({ bytes: 32000000 });
    quotes.get('koboldcpp')({ bytes: 700000000 });
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(pending.children[3].textContent, '700 MB');
    finishKobold({ installed: false });
    await new Promise(resolve => setImmediate(resolve));
    const resolved = rows().find(row => row.dataset.id === 'local-default');
    assert.equal(state(resolved).dataset.state, 'missing');
    assert.equal(resolved.children[0].children[0].disabled, false);
    assert.equal(rows().find(row => row.dataset.id === 'llama-default').children[3].textContent, '32 MB');
    assert.equal(rows().find(row => row.dataset.id === 'local-default').children[3].textContent, '700 MB');
  } finally { finishKobold({ installed: false }); ui.dispose(); }
});

test('メディアモデルは確認後に取得し音声認識と埋め込みだけを明示登録する', async () => {
  const controls = new Map(['select', 'preview', 'details', 'install', 'cancel', 'status', 'register'].map(id => [id, {
    value: '', listeners: new Map(), addEventListener(event, fn) { this.listeners.set(event, fn); },
    removeEventListener(event) { this.listeners.delete(event); },
    replaceChildren(...items) { this.items = items; this.value = items[0]?.value ?? ''; }
  }]));
  const element = id => controls.get(id), click = id => element(id).listeners.get('click')();
  let installs = 0, registrations = 0, refreshed = 0, unsubscribed = false;
  const ui = connectMediaModelAcquisition({ document: { addEventListener() {}, removeEventListener() {}, querySelector: key => element(key.replace('#media-model-acquisition-', '')),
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

import { curatedTextModels } from '../../src/domain/curated-text-models.js';
import { connectInitialSetup } from '../../src/electron/initial-setup-ui.js';

test('導入状態の検査が応答しなくても初期セットアップの一覧を表示する', async () => {
  function element(tag = '') {
    return { tag, children: [], dataset: {}, listeners: new Map(), parentElement: {},
      setAttribute(k, v) { this[k] = v; }, append(...c) { this.children.push(...c); },
      replaceChildren(...c) { this.children = c; }, addEventListener(k, f) { this.listeners.set(k, f); },
      removeEventListener(k) { this.listeners.delete(k); }, removeAttribute(k) { delete this[k]; } };
  }
  const controls = new Map(['features','preview','start','cancel','details','progress','progress-label','progress-bar','progress-list','launch','refresh'].map(k => [k, element()]));
  const ui = connectInitialSetup({ document: { querySelector: k => controls.get(k.replace('#initial-setup-', '')), createElement: element },
    translate: k => k, notify() {}, onConfigured: async () => {}, api: {
      textModels: { list: async () => curatedTextModels },
      models: { getSettings: async () => ({}), listKoboldCppModelFiles: async () => [] },
      initialSetup: { inspect: async () => ({ installed: true }), quote: async () => ({}), listStoredModels: async () => [] },
      managedMediaAssets: { status: () => new Promise(() => {}) }
    } });
  try {
    const table = controls.get('features').children[0];
    assert.ok(table.children[2].children.length > 3);
    await new Promise(r => setImmediate(r));
    assert.ok(table.children[2].children.some(row => row.dataset.kind === 'feature'));
    assert.equal(controls.get('start').disabled, true);
  } finally { ui.dispose(); }
});

test('初期セットアップの表は独立した5列を表示する', async () => {
  function element(tag = '') {
    return { tag, value: '', checked: false, children: [], dataset: {}, listeners: new Map(), parentElement: {},
      setAttribute(k,v) { this[k] = v; }, append(...c) { this.children.push(...c); },
      replaceChildren(...c) { this.children = c; }, addEventListener(k,f) { this.listeners.set(k,f); },
      removeEventListener(k) { this.listeners.delete(k); }, removeAttribute(k) { delete this[k]; } };
  }
  const controls = new Map(['features','preview','start','cancel','details','progress','progress-label','progress-bar','progress-list','launch','refresh'].map(k => [k, element()]));
  const calls = [];
  let reportProgress;
  const ui = connectInitialSetup({ document: { querySelector: k => controls.get(k.replace('#initial-setup-', '')), createElement: element },
    translate: k => k, notify() {}, onConfigured: async () => {}, api: {
    textModels: { list: async () => curatedTextModels,
      catalogPreview: async () => ({ id: 'preview', sha256: 'hash' }), install: async () => assert.fail('取得済みモデルを再取得しない') },
    initialSetup: { inspect: async () => ({ installed: true }), select: async id => calls.push(id),
      listStoredModels: async () => [{ name: 'nested/gemma-4-12b-it-Q4_K_M.gguf', path: '/models/nested/gemma-4-12b-it-Q4_K_M.gguf' }],
      selectTextModel: async file => { assert.equal(file, '/models/nested/gemma-4-12b-it-Q4_K_M.gguf'); calls.push('model'); } },
    models: { getSettings: async () => ({ connection_profiles: [] }), listKoboldCppModelFiles: async () => [] },
      managedMediaAssets: { status: async () => ({ installed: true }),
        onProgress: listener => { reportProgress = listener; return () => {}; } }
  } });
  await new Promise(r => setImmediate(r));
  const table = controls.get('features').children[0], headings = table.children[1].children[0].children;
  assert.deepEqual(headings.slice(1).map(c => c.textContent), ['setup_column_name','setup_column_feature','setup_column_size','setup_column_status']);
  const rows = table.children[2].children;
  assert.ok(rows.every(r => r.children.length === 5 && !r.children.some(c => c.rowSpan)));
  const input = r => r.children[0].children[0];
  const initial = rows.slice(0, 3);
  assert.ok([initial[0], initial[2]].every(r => input(r).checked && input(r).disabled));
  assert.equal(input(initial[1]).checked, false);
  assert.equal(input(initial[1]).disabled, false);
  assert.deepEqual(initial.map(r => r.children[1].textContent), ['llama.cpp', 'KoboldCpp', 'gemma-4-12b-it-Q4_K_M.gguf']);
  assert.equal(controls.get('start').disabled, false);
  assert.equal(initial[2].children[4].children.find(c => c.className === 'setup-feature-state').textContent, 'setup_state_installed');
  await controls.get('preview').listeners.get('click')();
  const previewNodes = controls.get('details').children;
  assert.ok(previewNodes.some(node => node.tag === 'p' && node.textContent === 'setup_already_installed'));
  assert.ok(!previewNodes.some(node => node.tag === 'table'));
  await controls.get('start').listeners.get('click')();
  assert.deepEqual(calls, ['model', 'llama-cpp']);
  const all = headings[0].children[0]; all.checked = true; all.listeners.get('change')();
  assert.ok(table.children[2].children.filter(r => r.dataset.kind === 'asset').every(r => input(r).checked));
  const asset = table.children[2].children.find(r => r.dataset.kind === 'asset');
  const unrelated = table.children[2].children[0].children[4].children.find(c => c.className === 'setup-feature-state');
  unrelated.textContent = 'unchanged';
  const amount = asset.children[4].children.find(c => c.className === 'setup-feature-amount');
  for (const bytes of [9e6, 10e6, 99e6, 100e6, 700e6]) {
    reportProgress({ assetId: asset.dataset.id, phase: 'acquisition', bytes, total: 700e6 });
    assert.equal(amount.hidden, false);
    assert.match(amount.textContent, /700\.00 MB$/u);
    assert.equal(unrelated.textContent, 'unchanged');
  }
  reportProgress({ assetId: asset.dataset.id, phase: 'acquisition', bytes: 999e6, total: 2e9 });
  assert.match(amount.textContent, /2\.00 GB$/u);
  reportProgress({ assetId: 'comfyui-nvidia', phase: 'acquisition', bytes: 350e6, total: 1970315900 });
  const featureAmount = id => table.children[2].children.find(r => r.dataset.kind === 'feature' && r.dataset.id === id)
    .children[4].children.find(c => c.className === 'setup-feature-amount').textContent;
  assert.match(featureAmount('image-edit'), /^setup_progress_total /u);
  assert.notEqual(featureAmount('image-edit'), featureAmount('video-ltx'));
  reportProgress({ assetId: 'comfyui-nvidia', phase: 'complete' });
  assert.equal(featureAmount('image-edit'), '');
  ui.dispose();
});
