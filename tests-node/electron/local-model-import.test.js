import test from 'node:test';
import assert from 'node:assert/strict';
import { registerLocalModelImportIpc } from '../../src/electron/local-model-import-ipc.js';
import { connectLocalModelImport } from '../../src/electron/local-model-import-ui.js';

test('配置IPCは信頼した画面と期限内の確認情報だけを受け付ける', async () => {
  const handlers = new Map(), sent = [];
  const ipcMain = { handle: (key, fn) => handlers.set(key, fn), removeHandler: key => handlers.delete(key) };
  const window = { webContents: { id: 1, getURL: () => 'file:///app', send: (...args) => sent.push(args) }, isDestroyed: () => false };
  const event = { sender: { id: 1 }, senderFrame: { parent: null, url: 'file:///app' } };
  let time = 1, executions = 0;
  const dispose = registerLocalModelImportIpc({ ipcMain, getWindow: () => window, chooseFile: async () => 'model.gguf',
    createId: () => 'synthetic-id', now: () => time,
    importer: { preview: async (_file, kind) => ({ kind, source: 'source', destination: 'destination', bytes: 4, sha256: 'a'.repeat(64) }),
      execute: async (_plan, options) => { executions++; options.onProgress(4); return { registration: 'registered' }; } } });
  const choose = handlers.get('ataraxia:local-model-import:choose');
  const execute = handlers.get('ataraxia:local-model-import:execute');
  await assert.rejects(choose({ ...event, sender: { id: 2 } }, 'main'));
  await assert.rejects(choose(event, '__proto__'));
  const preview = await choose(event, 'main');
  time = 600002;
  await assert.rejects(execute(event, { id: preview.id }));
  assert.equal(executions, 0);
  const renewed = await choose(event, 'main');
  assert.equal((await execute(event, { id: renewed.id })).registration, 'registered');
  assert.equal(sent.length, 1);
  await assert.rejects(execute(event, { id: renewed.id }));
  dispose();
  assert.equal(handlers.size, 0);
});

test('共通ファイル選択はメディア形式を表示し用途を選んで同じファイルを確認する', async () => {
  const handlers = new Map();
  const window = { webContents: { id: 1, getURL: () => 'file:///app' } };
  const event = { sender: { id: 1 }, senderFrame: { parent: null, url: 'file:///app' } };
  let picks = 0, time = 1, id = 0;
  const previews = [];
  const dispose = registerLocalModelImportIpc({
    ipcMain: { handle: (key, fn) => handlers.set(key, fn), removeHandler: key => handlers.delete(key) },
    getWindow: () => window, createId: () => String(++id), now: () => time,
    chooseFile: async (_window, extensions) => {
      picks++;
      assert.deepEqual(new Set(extensions), new Set(['.gguf', '.bin', '.safetensors']));
      return 'model.SAFETENSORS';
    },
    importer: { preview: async (source, kind) => {
      previews.push({ source, kind });
      return { source, kind, destination: 'destination', bytes: 8, sha256: 'a'.repeat(64) };
    } },
  });
  const choose = handlers.get('ataraxia:local-model-import:choose');
  const selection = await choose(event, 'main');
  assert.ok(selection.kinds.includes('checkpoint') && selection.kinds.includes('diffusion'));
  assert.ok(!selection.kinds.includes('main'));
  await assert.rejects(choose(event, 'main', selection.selectionId));
  const preview = await choose(event, 'diffusion', selection.selectionId);
  assert.equal(preview.source, 'model.SAFETENSORS');
  assert.equal(picks, 1);
  assert.deepEqual(previews, [{ source: 'model.SAFETENSORS', kind: 'diffusion' }]);
  await assert.rejects(choose(event, 'checkpoint', selection.selectionId));
  const expired = await choose(event, 'main');
  time = 600002;
  await assert.rejects(choose(event, 'checkpoint', expired.selectionId));
  dispose();
});

test('ローカルモデル配置画面は接続関数を公開する', () => { assert.equal(typeof connectLocalModelImport, 'function'); });

test('用途が異なるファイルを選ぶと再選択せず用途指定からプレビューへ進む', async () => {
  class Element {
    listeners = new Map(); value = ''; hidden = false;
    addEventListener(type, fn) { this.listeners.set(type, fn); }
    removeEventListener(type) { this.listeners.delete(type); }
    emit(type, event = {}) { this.listeners.get(type)?.(event); }
    removeAttribute() {}
    replaceChildren(...children) { this.children = children; }
    showModal() {}
  }
  const elements = new Map();
  const get = selector => {
    if (!elements.has(selector)) elements.set(selector, new Element());
    return elements.get(selector);
  };
  const document = { querySelector: get, createElement: () => new Element(), addEventListener() {}, removeEventListener() {} };
  const kind = get('#local-model-import-kind');
  kind.options = ['', 'main', 'checkpoint', 'diffusion'].map(value => ({ value, disabled: false }));
  kind.value = 'main';
  const calls = [];
  const dispose = connectLocalModelImport({ document, translate: text => text, onImported() {}, api: {
    onProgress: () => () => {}, cancel() {}, async choose(...args) {
      calls.push(args);
      return args[1] ? { source: 'model.safetensors', destination: 'destination', bytes: 8, sha256: 'abc' }
        : { selectionId: 'selection', kinds: ['checkpoint', 'diffusion'] };
    },
  } });
  get('#local-model-import-choose').emit('click');
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(kind.value, '');
  assert.equal(kind.options[1].disabled, true);
  kind.value = 'diffusion';
  kind.emit('change');
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(calls, [['main', undefined], ['diffusion', 'selection']]);
  assert.equal(get('#local-model-import-preview').hidden, false);
  assert.equal(get('#local-model-import-copy').disabled, false);
  dispose();
});
