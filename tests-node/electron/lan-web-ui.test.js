import test from 'node:test';
import assert from 'node:assert/strict';
import { initializeLanWebUi } from '../../src/electron/lan-web-ui.js';
import { classifyLanWebStartFailure } from '../../src/domain/lan-web-start-conditions.js';

test('HTTPS開始条件と待受失敗の理由を画面に表示する', async () => {
  class Element {
    children = []; listeners = new Map(); value = ''; textContent = '';
    replaceChildren(...nodes) { this.children = nodes; }
    setAttribute() {}
    addEventListener(type, action) { this.listeners.set(type, action); }
    click() { this.listeners.get('click')?.(); }
  }
  const elements = new Map();
  const document = {
    querySelector(selector) {
      if (!elements.has(selector)) elements.set(selector, new Element());
      return elements.get(selector);
    },
    createElement: () => new Element(),
  };
  const state = { address: '192.0.2.1', interfaces: [{ address: '192.0.2.1', name: 'Synthetic' }],
    addresses: [], devices: [], port: 8443, running: false, certificateSelected: false, keySelected: false };
  const calls = [];
  const notifications = [];
  let failingOperation;
  initializeLanWebUi(document, async operation => {
    calls.push(operation);
    if (operation === failingOperation) throw new Error('Synthetic failure');
    if (operation === 'create-certificate') {
      state.certificateSelected = state.keySelected = true;
      state.generatedCertificate = { fingerprint: 'AA:BB', expiresAt: 2000000000000, address: state.address };
    }
    return operation === 'start' ? { failure: 'LAN_PORT_IN_USE' } : state;
  }, String, message => notifications.push(message));
  const get = id => document.querySelector('#lan-web-' + id);
  document.querySelector('#settings-tab-lan-web').click();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(get('start').disabled, true);
  assert.match(notifications.at(-1), /証明書.*秘密鍵.*端末のIP/u);
  assert.equal(get('readiness').textContent, '');
  get('create-cert').click();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(calls.at(-1), 'create-certificate');
  assert.match(get('fingerprint').textContent, /AA:BB/u);
  get('export-cert').click();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(calls.at(-1), 'export-certificate');
  Object.assign(state, { addresses: [{ address: '192.0.2.2', enabled: true }] });
  document.querySelector('#settings-tab-lan-web').click();
  // 設定を再読込した結果で開始可能になる。
  get('cert').click();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(get('start').disabled, false);
  get('start').click();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(calls.at(-1), 'start');
  assert.match(notifications.at(-1), /ポートが使用中/u);
  failingOperation = 'create-certificate';
  get('create-cert').click();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(notifications.at(-1), 'gui_lan_create_failed');
  failingOperation = 'export-certificate';
  get('export-cert').click();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(notifications.at(-1), 'gui_lan_export_failed');
  assert.equal(classifyLanWebStartFailure({ code: 'EADDRINUSE' }), 'LAN_PORT_IN_USE');
  assert.equal(classifyLanWebStartFailure({ code: 'EACCES' }), 'LAN_BIND_FAILED');
  assert.equal(classifyLanWebStartFailure(new Error('private detail')), 'LAN_START_FAILED');
});

test('LAN端末一覧は権限を表示し変更を承認経路へ送る', async () => {
  class Element {
    children = [];
    listeners = new Map();
    value = '';
    append(...nodes) { this.children.push(...nodes); }
    replaceChildren(...nodes) { this.children = nodes; }
    setAttribute() {}
    addEventListener(type, action) { this.listeners.set(type, action); }
    click() { this.listeners.get('click')?.(); }
  }
  const elements = new Map();
  const document = {
    querySelector(selector) {
      if (!elements.has(selector)) elements.set(selector, new Element());
      return elements.get(selector);
    },
    createElement: () => new Element(),
    createTextNode: text => ({ textContent: text }),
  };
  let device = { id: 'device', name: 'Synthetic', address: '192.0.2.2', expiresAt: 2000000000000, requests: false };
  const calls = [];
  initializeLanWebUi(document, async (operation, input) => {
    calls.push([operation, input]);
    if (operation === 'set-requests') device = { ...device, requests: input.requests };
    return { interfaces: [], addresses: [], devices: [device], port: 8443, running: true };
  });
  document.querySelector('#settings-tab-lan-web').click();
  await new Promise(resolve => setImmediate(resolve));
  const rows = () => document.querySelector('#lan-web-devices').children;
  assert.match(rows()[0].children[0].textContent, /閲覧専用/u);
  rows()[0].children[1].click();
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(calls.at(-1), ['set-requests', { id: 'device', requests: true }]);
  assert.match(rows()[0].children[0].textContent, /依頼実行を許可/u);
  rows()[0].children[1].click();
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(calls.at(-1), ['set-requests', { id: 'device', requests: false }]);
});
