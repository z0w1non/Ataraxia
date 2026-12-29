import test from 'node:test';
import assert from 'node:assert/strict';
import { getLanWebStartConditions, classifyLanWebStartFailure } from '../../src/domain/lan-web-start-conditions.js';

test('HTTPS公開条件は保存済みのアダプターと証明書、鍵、許可IPを確認する', () => {
  const state = { address: '192.0.2.1', interfaces: [{ address: '192.0.2.1' }],
    certificateSelected: false, keySelected: false, addresses: [{ address: '192.0.2.2', enabled: false }] };
  assert.deepEqual(getLanWebStartConditions(state), ['LAN_CERTIFICATE_REQUIRED', 'LAN_KEY_REQUIRED', 'LAN_ALLOWLIST_REQUIRED']);
  assert.deepEqual(getLanWebStartConditions({ ...state, certificateSelected: true, keySelected: true,
    addresses: [{ address: '192.0.2.2', enabled: true }] }), []);
  assert.equal(getLanWebStartConditions({ ...state, interfaces: [] })[0], 'LAN_ADDRESS_REQUIRED');
});

test('TLSと待受の失敗を機微情報を含まない理由へ分類する', () => {
  assert.equal(classifyLanWebStartFailure({ code: 'ERR_OSSL_X509_KEY_VALUES_MISMATCH' }), 'LAN_TLS_INVALID');
  assert.equal(classifyLanWebStartFailure({ code: 'EADDRINUSE' }), 'LAN_PORT_IN_USE');
  assert.equal(classifyLanWebStartFailure({ code: 'EADDRNOTAVAIL' }), 'LAN_BIND_FAILED');
  assert.equal(classifyLanWebStartFailure(new Error('private detail')), 'LAN_START_FAILED');
});
