import test from 'node:test';
import assert from 'node:assert/strict';
import { registerRemoteMediaIpc } from '../../src/electron/remote-media-ipc.js';
import { connectRemoteMedia } from '../../src/electron/remote-media-ui.js';

test('外部メディア IPC は送信元と内容の上限を検査する', async () => {
  const handlers = new Map(), window = { webContents: { id: 1, getURL: () => 'app://local' } };
  const event = { sender: { id: 1 }, senderFrame: { parent: null, url: 'app://local' } };
  let calls = 0;
  const dispose = registerRemoteMediaIpc({ ipcMain: { handle: (name, fn) => handlers.set(name, fn),
    removeHandler: name => handlers.delete(name) }, getMainWindow: () => window,
    createRuntime: authorize => ({ async start(input) { calls++; return authorize(input); }, async inspect() {} }),
    confirm: async (_window, details) => details.operation === 'submit' });
  const submit = handlers.get('ataraxia:remote-media:submit');
  await assert.rejects(submit({ ...event, sender: { id: 2 } }, { payload: {} }));
  await assert.rejects(submit(event, { payload: { text: 'x'.repeat(16001) } }));
  assert.equal(calls, 0);
  assert.equal(await submit(event, { payload: {} }), true);
  dispose(); assert.equal(handlers.size, 0);
});

test('保存済み依頼の選択は接続先と ID を復元するだけで通信しない', async () => {
  const names = ['origin', 'payload', 'cost', 'currency', 'id', 'record', 'list', 'next', 'submit', 'lookup', 'cancel', 'receive', 'abort', 'status'];
  const elements = new Map(names.map(name => [name, { value: '', listeners: new Map(),
    addEventListener(event, fn) { this.listeners.set(event, fn); },
    removeEventListener(event) { this.listeners.delete(event); },
    replaceChildren(...children) { this.children = children; } }]));
  let lists = 0, lookups = 0;
  const api = { list: async after => { lists++; return after ? { records: [], next: null }
    : { records: [{ id: 'saved-id', origin: 'https://example.com' }], next: 'cursor' }; },
    submit: async () => {}, lookup: async () => { lookups++; }, cancel: async () => {}, receive: async () => {}, abort: async () => {} };
  const dispose = connectRemoteMedia({ document: {
    querySelector: key => elements.get(key.replace('#remote-media-', '')), createElement: () => ({})
  }, api, format: key => key });
  await elements.get('list').listeners.get('click')();
  assert.equal(lists, 1);
  const record = elements.get('record');
  assert.equal(record.children[1].textContent, 'https://example.com / saved-id');
  record.value = 'saved-id'; record.listeners.get('change')();
  assert.equal(elements.get('origin').value, 'https://example.com');
  assert.equal(elements.get('id').value, 'saved-id');
  assert.equal(lookups, 0);
  await elements.get('lookup').listeners.get('click')();
  assert.equal(lookups, 1);
  assert.equal(elements.get('next').disabled, false);
  await elements.get('next').listeners.get('click')();
  assert.equal(lists, 2); assert.equal(elements.get('next').disabled, true);
  dispose();
});
