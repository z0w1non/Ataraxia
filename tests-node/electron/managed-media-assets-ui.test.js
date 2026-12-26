import test from 'node:test';
import assert from 'node:assert/strict';
import { connectManagedMediaAssets } from '../../src/electron/managed-media-assets-ui.js';

test('媒体導入画面は進捗、停止、再開と破棄を反映する', async () => {
  const elements = new Map();
  for (const id of ['check', 'install', 'cancel', 'status']) {
    elements.set('#managed-media-' + id, { listeners: new Map(),
      addEventListener(name, fn) { this.listeners.set(name, fn); },
      removeEventListener(name) { this.listeners.delete(name); } });
  }
  let progress, resolve, cancelled = 0, unsubscribed = false, received;
  const api = {
    status: async () => ({ installed: false, availableVersion: '1' }),
    install: id => { received = id; return new Promise(done => { resolve = done; }); },
    cancel: async () => { cancelled++; },
    onProgress: fn => { progress = fn; return () => { unsubscribed = true; }; }
  };
  const ui = connectManagedMediaAssets({ document: { querySelector: id => elements.get(id) }, api,
    format: (key, ...args) => [key, ...args].join(':') });
  const item = id => elements.get('#managed-media-' + id);
  await item('check').listeners.get('click')();
  assert.match(item('status').textContent, /missing:1/u);
  const pending = item('install').listeners.get('click')();
  progress({ phase: 'acquisition', bytes: 1, total: 2 });
  assert.match(item('status').textContent, /progress:50/u);
  item('cancel').listeners.get('click')();
  resolve({ ok: false, code: 'CANCELLED', resumeId: 'id' });
  await pending;
  assert.equal(cancelled, 1);
  assert.match(item('install').textContent, /resume/u);
  const resumed = item('install').listeners.get('click')();
  assert.equal(received, 'id');
  resolve({ ok: true, version: '1' });
  await resumed;
  ui.dispose();
  assert.equal(unsubscribed, true);
  assert.equal(item('install').listeners.size, 0);
});
