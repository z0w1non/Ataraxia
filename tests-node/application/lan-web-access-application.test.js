import test from 'node:test';
import assert from 'node:assert/strict';
import { createLanAccessPolicy } from '../../src/platform/lan-web-access-policy.js';
import { createLanWebAccessApplication } from '../../src/application/lan-web-access-application.js';

test('証明書の作成は停止中の保存済み待受IPに適用し、保存失敗時は新規資産を清掃する', async () => {
  let saved, fail = false, cleaned = 0, created = 0;
  const app = createLanWebAccessApplication({ initial: { address: '192.0.2.1' }, createPolicy: createLanAccessPolicy,
    listInterfaces: () => [{ address: '192.0.2.1' }], save: async value => {
      if (fail) throw new Error('save failed'); saved = structuredClone(value);
    }, createTls: async address => {
      assert.equal(address, '192.0.2.1'); created++;
      return { certificatePath: 'new-cert', keyPath: 'new-key', fingerprint: 'fingerprint', expiresAt: 12345,
        cleanup: async () => { cleaned++; } };
    } });
  fail = true;
  await assert.rejects(app.createTls(), /save failed/u);
  assert.equal(cleaned, 1); assert.equal((await app.status()).certificateSelected, false);
  fail = false;
  const state = await app.createTls();
  assert.equal(created, 2); assert.equal(state.running, false);
  assert.equal(saved.certificatePath, 'new-cert'); assert.equal(saved.keyPath, 'new-key');
  assert.deepEqual(state.generatedCertificate, { fingerprint: 'fingerprint', expiresAt: 12345, address: '192.0.2.1' });
});

test('HTTPS公開の不足条件を識別でき、設定不足時は待受を開始しない', async () => {
  const base = { address: '192.0.2.1', certificatePath: 'cert', keyPath: 'key',
    addresses: [{ address: '192.0.2.2', enabled: true }] };
  for (const [override, code] of [
    [{ address: '' }, 'LAN_ADDRESS_REQUIRED'],
    [{ certificatePath: '' }, 'LAN_CERTIFICATE_REQUIRED'],
    [{ keyPath: '' }, 'LAN_KEY_REQUIRED'],
    [{ addresses: [] }, 'LAN_ALLOWLIST_REQUIRED'],
  ]) {
    let started = false;
    const app = createLanWebAccessApplication({ initial: { ...base, ...override }, createPolicy: createLanAccessPolicy,
      listInterfaces: () => [{ address: '192.0.2.1' }], save: async () => {},
      readTls: async () => ({}), startServer: async () => { started = true; } });
    await assert.rejects(app.start(), { code });
    assert.equal(started, false);
  }
});

test('端末権限は保存後に昇格し、降格時は既存接続にも反映する', async () => {
  let policy, fail = false, disconnected = 0, closed = 0, saved;
  const app = createLanWebAccessApplication({ createPolicy: createLanAccessPolicy, createId: () => 'device',
    initial: { address: '192.0.2.1', certificatePath: 'cert', keyPath: 'key',
      addresses: [{ address: '192.0.2.2', enabled: true }] },
    listInterfaces: () => [{ address: '192.0.2.1' }], readTls: async () => ({}),
    save: async value => { if (fail) throw new Error('save failed'); saved = structuredClone(value); },
    startServer: async options => { policy = options.policy; return {
      disconnect: async () => { disconnected++; }, close: async () => { closed++; },
    }; } });
  await app.start();
  const { token } = await app.issue({ name: 'Synthetic', address: '192.0.2.2', expiresAt: Date.now() + 60000 });
  fail = true;
  await assert.rejects(app.setDeviceRequests('device', true), /save failed/u);
  assert.equal(policy.authenticate('192.0.2.2', token).requests, false);
  fail = false;
  await app.setDeviceRequests('device', true);
  assert.equal(saved.devices[0].requests, true);
  assert.equal(policy.authenticate('192.0.2.2', token).requests, true);
  fail = true;
  await assert.rejects(app.setDeviceRequests('device', false), /save failed/u);
  assert.equal(policy.authenticate('192.0.2.2', token).requests, false);
  assert.equal((await app.status()).running, false);
  assert.equal(disconnected, 2); assert.equal(closed, 1);
});

test('端末認証の保存に失敗したら公開を停止する', async () => {
  let closed = 0, failSave = false;
  const app = createLanWebAccessApplication({
    createPolicy: createLanAccessPolicy, createId: () => 'device',
    initial: { address: '192.0.2.1', certificatePath: 'cert', keyPath: 'key',
      addresses: [{ address: '192.0.2.2', enabled: true }] },
    listInterfaces: () => [{ address: '192.0.2.1' }], readTls: async () => ({}),
    save: async () => { if (failSave) throw new Error('synthetic failure'); },
    startServer: async () => ({ close: async () => { closed++; } }),
  });
  await app.start();
  failSave = true;
  await assert.rejects(app.issue({ name: 'Synthetic', address: '192.0.2.2', expiresAt: Date.now() + 60000 }));
  assert.equal(closed, 1);
  assert.equal((await app.status()).running, false);
  assert.deepEqual((await app.status()).devices, []);
});

test('端末失効の保存に失敗したら公開を停止して失敗を通知する', async () => {
  let failSave = false, closed = 0, disconnected = 0;
  const app = createLanWebAccessApplication({
    createPolicy: createLanAccessPolicy, createId: () => 'device',
    initial: { address: '192.0.2.1', certificatePath: 'cert', keyPath: 'key',
      addresses: [{ address: '192.0.2.2', enabled: true }] },
    listInterfaces: () => [{ address: '192.0.2.1' }], readTls: async () => ({}),
    save: async () => { if (failSave) throw new Error('synthetic failure'); },
    startServer: async () => ({ close: async () => { closed++; }, disconnect: async () => { disconnected++; } }),
  });
  await app.start();
  await app.issue({ name: 'Synthetic', address: '192.0.2.2', expiresAt: Date.now() + 60000 });
  failSave = true;
  await assert.rejects(app.revoke('device'), /synthetic failure/);
  assert.equal(disconnected, 1);
  assert.equal(closed, 1);
  assert.equal((await app.status()).running, false);
  assert.deepEqual((await app.status()).devices, []);
});

test('待受ポート競合後は停止状態を保ち再起動できる', async () => {
  let attempts = 0;
  const app = createLanWebAccessApplication({
    createPolicy: createLanAccessPolicy, createId: () => 'device',
    initial: { address: '192.0.2.1', certificatePath: 'cert', keyPath: 'key',
      addresses: [{ address: '192.0.2.2', enabled: true }] },
    listInterfaces: () => [{ address: '192.0.2.1' }], readTls: async () => ({}), save: async () => {},
    startServer: async () => {
      if (++attempts === 1) throw Object.assign(new Error('synthetic conflict'), { code: 'EADDRINUSE' });
      return { close: async () => {} };
    },
  });
  await assert.rejects(app.start(), { code: 'EADDRINUSE' });
  assert.equal((await app.status()).running, false);
  assert.equal((await app.start()).running, true);
  assert.equal((await app.stop()).running, false);
});

test('設定保存の失敗後は未保存の公開先と証明書を起動に使わない', async () => {
  let fail = true, starts = 0;
  const initial = { address: '192.0.2.1', port: 8443, autoStart: false, certificatePath: 'old-cert', keyPath: 'old-key',
    addresses: [{ address: '192.0.2.2', enabled: true }] };
  const app = createLanWebAccessApplication({ initial, createPolicy: createLanAccessPolicy, createId: () => 'device',
    listInterfaces: () => [{ address: '192.0.2.1' }, { address: '192.0.2.3' }],
    save: async () => { if (fail) throw new Error('save failed'); },
    readTls: async (cert, key) => { assert.equal(cert, 'old-cert'); assert.equal(key, 'old-key'); return {}; },
    startServer: async () => { starts++; return { close: async () => {} }; } });
  await assert.rejects(app.configure({ address: '192.0.2.3', port: 9443, autoStart: true,
    addresses: [{ address: '192.0.2.4', enabled: true }] }), /save failed/u);
  await assert.rejects(app.selectTls('certificate', 'new-cert'), /save failed/u);
  const state = await app.status();
  assert.equal(state.address, initial.address); assert.equal(state.port, initial.port);
  assert.equal(state.autoStart, false); assert.deepEqual(state.addresses, initial.addresses);
  fail = false; await app.start(); assert.equal(starts, 1); await app.stop();
});

test('公開停止を確認できない間は待受ハンドルを保持し設定を保存しない', async () => {
  let fail = true, saves = 0;
  const app = createLanWebAccessApplication({ createPolicy: createLanAccessPolicy, createId: () => 'device',
    initial: { address: '192.0.2.1', certificatePath: 'cert', keyPath: 'key',
      addresses: [{ address: '192.0.2.2', enabled: true }] },
    listInterfaces: () => [{ address: '192.0.2.1' }], readTls: async () => ({}), save: async () => { saves++; },
    startServer: async () => ({ close: async () => { if (fail) throw new Error('close failed'); } }) });
  await app.start();
  await assert.rejects(app.configure({ address: '192.0.2.1', port: 9443, autoStart: false, addresses: [] }), /close failed/u);
  assert.equal((await app.status()).running, true); assert.equal(saves, 1);
  fail = false; assert.equal((await app.stop()).running, false);
});

test('異常終了した公開の端末認証は再起動時に失効し、復旧保存失敗時は公開しない', async () => {
  let saved, policy, fail = false, starts = 0;
  const ports = { createPolicy: createLanAccessPolicy, createId: () => 'device',
    listInterfaces: () => [{ address: '192.0.2.1' }], readTls: async () => ({}),
    save: async value => { if (fail) throw new Error('storage unavailable'); saved = structuredClone(value); },
    startServer: async options => { starts++; policy = options.policy; return { close: async () => {} }; } };
  const app = createLanWebAccessApplication({ ...ports, initial: { address: '192.0.2.1', certificatePath: 'cert', keyPath: 'key',
    autoStart: true, addresses: [{ address: '192.0.2.2', enabled: true }] } });
  await app.start();
  const { token } = await app.issue({ name: 'Synthetic', address: '192.0.2.2', expiresAt: Date.now() + 60000 });
  assert.equal(saved.listenerActive, true);
  const crashed = structuredClone(saved);
  await app.stop(); assert.equal(saved.listenerActive, false);
  const recovered = createLanWebAccessApplication({ ...ports, initial: crashed });
  assert.equal((await recovered.status()).credentialsReset, true);
  fail = true; await assert.rejects(recovered.autoStart(), { code: 'LAN_STORAGE_FAILED' }); assert.equal(starts, 1);
  fail = false; await recovered.autoStart();
  assert.equal(policy.authenticate('192.0.2.2', token), null);
  assert.deepEqual(saved.devices, []); assert.equal(saved.listenerActive, true);
  await recovered.stop(); assert.equal(saved.listenerActive, false);
});
