import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { createLanAccessPolicy, normalizeLanAddress } from '../../src/platform/lan-web-access-policy.js';
import { createLanWebRequestHandler } from '../../src/platform/lan-web-server.js';
import { createLanWebAccessApplication } from '../../src/application/lan-web-access-application.js';

test('許可IPと端末認証、期限、失効を独立に確認する', () => {
  let time = 1000;
  const policy = createLanAccessPolicy({ now: () => time, initial: { addresses: [
    { address: '192.0.2.1', enabled: true }, { address: '2001:db8::1', enabled: false },
  ] } });
  assert.equal(normalizeLanAddress('::ffff:192.0.2.1'), '192.0.2.1');
  assert.throws(() => policy.setAddresses([{ address: '192.0.2.1', enabled: true },
    { address: '::ffff:192.0.2.1', enabled: true }]));
  const token = policy.issue({ id: 'device', name: 'Synthetic', address: '192.0.2.1', expiresAt: 2000 });
  assert.equal(policy.authenticate('192.0.2.2', token), null);
  assert.deepEqual(policy.authenticate('::ffff:192.0.2.1', token), { id: 'device', requests: false });
  assert.equal(JSON.stringify(policy.snapshot()).includes(token), false);
  time = 2000;
  assert.equal(policy.authenticate('192.0.2.1', token), null);
  policy.revoke('device');
  assert.equal(policy.authenticate('192.0.2.1', token), null);
});

test('実行中の権限再確認は接続元の認証失敗回数を変更しない', () => {
  let time = 1000;
  const policy = createLanAccessPolicy({ now: () => time, initial: { addresses: [{ address: '192.0.2.1', enabled: true }] } });
  const expired = policy.issue({ id: 'old', name: 'Old', address: '192.0.2.1', expiresAt: 1100 });
  const valid = policy.issue({ id: 'new', name: 'New', address: '192.0.2.1', expiresAt: 5000 });
  time = 1200;
  for (let i = 0; i < 20; i++) assert.equal(policy.authenticate('192.0.2.1', expired, { recordFailure: false }), null);
  assert.equal(policy.authenticate('192.0.2.1', valid)?.id, 'new');
  for (let i = 0; i < 10; i++) assert.equal(policy.authenticate('192.0.2.1', 'bad'), null);
  assert.equal(policy.authenticate('192.0.2.1', valid), null);
  assert.equal(policy.authenticate('192.0.2.1', valid, { recordFailure: false })?.id, 'new');
  assert.equal(policy.authenticate('192.0.2.1', valid), null);
});

test('公開は既定で停止し、許可変更で既存接続を閉じる', async () => {
  let closed = 0, saved;
  const app = createLanWebAccessApplication({ createPolicy: createLanAccessPolicy, createId: () => 'device',
    listInterfaces: () => [{ address: '192.0.2.1' }], save: async value => { saved = value; },
    readTls: async () => ({ key: 'synthetic', cert: 'synthetic' }),
    startServer: async () => ({ origin: 'https://192.0.2.1:8443', close: async () => { closed++; }, disconnect: async () => {} }) });
  assert.equal((await app.status()).running, false);
  await assert.rejects(app.start());
  await app.configure({ address: '192.0.2.1', port: 8443, autoStart: false,
    addresses: [{ address: '192.0.2.2', enabled: true }] });
  await app.selectTls('certificate', 'cert'); await app.selectTls('key', 'key');
  await app.start();
  const { token } = await app.issue({ name: 'Synthetic', address: '192.0.2.2', expiresAt: Date.now() + 60000 });
  assert.ok(token); assert.equal(JSON.stringify(saved).includes(token), false);
  await app.configure({ address: '192.0.2.1', port: 8443, autoStart: false, addresses: [] });
  assert.equal(closed, 1); assert.equal((await app.status()).running, false);
});
test('LAN HTTPS待受は不正設定を起動前に拒否する', async () => {
  const { startLanWebServer } = await import('../../src/platform/lan-web-server.js');
  await assert.rejects(startLanWebServer({ address: '127.0.0.1', port: 0, key: '', cert: '', assets: new Map() }), TypeError);
});

test('LAN要求処理は接続元・ホスト・認証・失効を読み取りと更新の両方に適用する', async () => {
  let time = 1000, reads = 0, submissions = 0, disposed = 0;
  const policy = createLanAccessPolicy({ now: () => time, initial: {
    addresses: [{ address: '192.0.2.1', enabled: true }],
  } });
  const token = policy.issue({ id: 'device', name: 'Synthetic', address: '192.0.2.1', requests: true, expiresAt: 2000 });
  const origin = 'https://192.0.2.2:8443';
  const handler = createLanWebRequestHandler({ origin, policy,
    assets: new Map([['/', { type: 'text/plain', body: Buffer.from('synthetic') }]]),
    ports: { listProjects: async () => { reads++; return ['synthetic']; }, listSessions: async () => [],
      getConversation: async () => null, getLocale: async () => 'ja' },
    createRequests: () => ({ submit: async () => { submissions++; return {}; }, get: async () => ({}),
      cancel: async () => ({}), dispose: async () => { disposed++; } }) });
  const send = async ({ peer = '192.0.2.1', url = '/api/projects', method = 'GET', headers = {} } = {}) => {
    const req = Object.assign(new EventEmitter(), { socket: { remoteAddress: peer }, url, method,
      headers: { host: '192.0.2.2:8443', authorization: 'Bearer ' + token, ...headers }, resume() {} });
    let status;
    const pending = handler.handle(req, { writeHead(code) { status = code; }, end() {} });
    queueMicrotask(() => { req.emit('data', Buffer.from('{}')); req.emit('end'); });
    await pending;
    return status;
  };
  assert.equal(await send({ peer: '192.0.2.9', url: '/' }), 403);
  assert.equal(await send({ url: '/', headers: { host: 'attacker.example' } }), 403);
  assert.equal(await send({ headers: { origin: 'https://attacker.example' } }), 403);
  assert.equal(await send({ headers: { authorization: '' } }), 401);
  assert.equal(await send(), 200); assert.equal(reads, 1);
  const update = { url: '/api/request/submit', method: 'POST', headers: { origin, 'content-type': 'application/json' } };
  assert.equal(await send({ ...update, headers: { 'content-type': 'application/json' } }), 403);
  assert.equal(await send(update), 200); assert.equal(submissions, 1);
  const viewer = policy.issue({ id: 'viewer', name: 'Viewer', address: '192.0.2.1', expiresAt: 2000 });
  assert.equal(await send({ headers: { authorization: 'Bearer ' + viewer } }), 200);
  assert.equal(await send({ ...update, headers: { ...update.headers, authorization: 'Bearer ' + viewer } }), 405);
  assert.equal(submissions, 1);
  policy.setDeviceRequests('viewer', true);
  assert.equal(await send({ ...update, headers: { ...update.headers, authorization: 'Bearer ' + viewer } }), 200);
  policy.setDeviceRequests('viewer', false);
  assert.equal(await send({ ...update, headers: { ...update.headers, authorization: 'Bearer ' + viewer } }), 405);
  assert.equal(submissions, 2);
  assert.equal(await send({ headers: { 'sec-fetch-site': 'cross-site' } }), 403);
  await handler.dispose(); assert.equal(disposed, 2);
  time = 2000; assert.equal(await send(), 401);
  policy.revoke('device'); assert.equal(await send(update), 401); assert.equal(submissions, 2);
});
