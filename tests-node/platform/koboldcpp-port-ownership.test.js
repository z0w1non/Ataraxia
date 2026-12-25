import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyKoboldCppPortOwnership, createKoboldCppPortOwnershipInspector } from '../../src/platform/koboldcpp-port-ownership.js';
import { createKoboldCppProcessPort } from '../../src/platform/koboldcpp-process-port.js';

const row = (address, state, pid) => `  TCP    ${address}    0.0.0.0:0    ${state}    ${pid}`;
const unrelated = row('127.0.0.1:1234', 'LISTENING', 1);

test('起動 Job の所有照合に成功した単一の待受だけを許可する', async () => {
  let listing = row('127.0.0.1:5001', 'LISTENING', 12);
  const inspect = createKoboldCppPortOwnershipInspector({ platform: 'win32', systemRoot: 'C:\\Windows',
    run: (_exe, _args, _options, done) => done(null, listing) });
  const checked = [];
  const ownsPid = async pid => { checked.push(pid); return pid === 12; };
  assert.equal(await inspect({ port: 5001, pid: 10, ownsPid }), 'owned');
  assert.deepEqual(checked, [12]);
  assert.equal(await inspect({ port: 5001, ownsPid }), 'foreign');
  listing += '\n' + row('[::]:5001', 'LISTENING', 13);
  assert.equal(await inspect({ port: 5001, pid: 10, ownsPid }), 'foreign');
  assert.deepEqual(checked, [12]);
  listing = row('127.0.0.1:5001', 'LISTENING', 14);
  assert.equal(await inspect({ port: 5001, pid: 10, ownsPid }), 'foreign');
});

test('空の Windows 接続一覧は既知の英語・日本語ヘッダーだけで判定する', () => {
  const english = 'Active Connections\n\n Proto Local Address Foreign Address State PID\n';
  const japanese = 'アクティブな接続\n\n プロトコル ローカル アドレス 外部アドレス 状態 PID\n';
  for (const output of [english, japanese, english + ' UDP 0.0.0.0:1234 *:* 10\n']) {
    assert.equal(classifyKoboldCppPortOwnership(output, 5001), 'unbound');
  }
  for (const output of ['', 'unexpected PID', english + 'unrecognized row']) {
    assert.equal(classifyKoboldCppPortOwnership(output, 5001), 'unknown');
  }
  assert.equal(classifyKoboldCppPortOwnership(Buffer.from(english), 5001), 'unknown');
});

test('待受 PID が起動ハンドルと一致する場合だけ所有を認める', () => {
  const classify = (output, pid = 10) => classifyKoboldCppPortOwnership(output, 5001, pid);
  assert.equal(classify(unrelated), 'unbound');
  assert.equal(classify(row('127.0.0.1:5001', 'LISTENING', 10)), 'owned');
  assert.equal(classify(row('0.0.0.0:5001', 'LISTENING', 11)), 'foreign');
  assert.equal(classify(row('[::]:5001', 'LISTENING', 11)), 'foreign');
  assert.equal(classify([row('127.0.0.1:5001', 'LISTENING', 10), row('[::]:5001', 'LISTENING', 11)].join('\n')), 'foreign');
  assert.equal(classify(row('127.0.0.1:5001', 'ESTABLISHED', 10)), 'unbound');
  assert.equal(classify(row('127.0.0.1:5001', 'UNKNOWN', 10)), 'unknown');
  assert.equal(classify('unexpected output'), 'unknown');
  assert.equal(classifyKoboldCppPortOwnership(row('127.0.0.1:5001', 'LISTENING', 10), 5001), 'foreign');
});

test('OS 検査は固定の netstat 引数を使用し、失敗・非対応環境では不明を返す', async () => {
  const calls = [];
  const inspect = createKoboldCppPortOwnershipInspector({ platform: 'win32', systemRoot: 'C:\\Windows',
    run: (exe, args, options, done) => { calls.push({ exe, args, options }); done(null, row('127.0.0.1:5001', 'LISTENING', 10)); } });
  assert.equal(await inspect({ port: 5001, pid: 10 }), 'owned');
  assert.equal(calls[0].exe, 'C:\\Windows\\System32\\netstat.exe');
  assert.deepEqual(calls[0].args, ['-ano']);
  assert.equal(calls[0].options.windowsHide, true);
  await assert.rejects(inspect({ port: '5001; anything', pid: 10 }), TypeError);
  assert.equal(calls.length, 1);
  assert.equal(await createKoboldCppPortOwnershipInspector({ platform: 'linux' })({ port: 5001 }), 'unknown');
  assert.equal(await createKoboldCppPortOwnershipInspector({ platform: 'win32', systemRoot: 'C:\\Windows',
    run: (_exe, _args, _options, done) => done(new Error('denied')) })({ port: 5001 }), 'unknown');
});

test('競合と所有不明では起動前または応答照会前に拒否する', async () => {
  for (const [owner, code] of [['foreign', 'EADDRINUSE'], ['unknown', 'KOBOLDCPP_PORT_OWNERSHIP_UNKNOWN']]) {
    let requests = 0;
    const port = createKoboldCppProcessPort({ inspectPortOwnership: async () => owner, fetchImpl: async () => { requests++; } });
    await assert.rejects(port.ensurePortAvailable({ host: '127.0.0.1', port: 5001 }), { code });
    await assert.rejects(port.waitUntilReady({ host: '127.0.0.1', port: 5001, child: { pid: 10, raw: { exitCode: null, signalCode: null } }, timeoutMs: 100 }), { code });
    assert.equal(requests, 0);
  }
});

test('応答後に所有者が変わった場合は準備完了にしない', async () => {
  let checks = 0;
  const port = createKoboldCppProcessPort({ inspectPortOwnership: async () => ++checks === 1 ? 'owned' : 'foreign',
    fetchImpl: async (url) => ({ ok: true, json: async () => url.endsWith('/version') ? { version: '1' } : { result: 'model' } }) });
  await assert.rejects(port.waitUntilReady({ host: '127.0.0.1', port: 5001,
    child: { pid: 10, raw: { exitCode: null, signalCode: null } }, timeoutMs: 100 }), { code: 'EADDRINUSE' });
});

test('バージョン応答後に待受所有者が変わった場合はモデル照会を送らない', async () => {
  for (const [owner, code] of [['foreign', 'EADDRINUSE'], ['unknown', 'KOBOLDCPP_PORT_OWNERSHIP_UNKNOWN']]) {
    let checks = 0;
    const requests = [];
    const port = createKoboldCppProcessPort({
      inspectPortOwnership: async ({ port: number, pid }) => {
        assert.equal(number, 5001);
        assert.equal(pid, 10);
        return ++checks === 1 ? 'owned' : owner;
      },
      fetchImpl: async (url) => {
        requests.push(url);
        return { ok: true, json: async () => ({ version: '1' }) };
      },
    });
    await assert.rejects(port.waitUntilReady({ host: '127.0.0.1', port: 5001,
      child: { pid: 10, raw: { exitCode: null, signalCode: null } }, timeoutMs: 100 }), { code });
    assert.deepEqual(requests, ['http://127.0.0.1:5001/api/extra/version']);
    assert.equal(checks, 2);
  }
});
