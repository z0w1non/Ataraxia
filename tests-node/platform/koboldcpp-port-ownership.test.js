import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyKoboldCppPortOwnership, createKoboldCppPortOwnershipInspector } from '../../src/platform/koboldcpp-port-ownership.js';
import { createKoboldCppProcessPort } from '../../src/platform/koboldcpp-process-port.js';

const created = (second) => `2026-12-25T00:00:${String(second).padStart(2, '0')}.000Z`;
const processes = [{ pid: 10, parentPid: 1, created: created(1) }, { pid: 11, parentPid: 10, created: created(2) },
  { pid: 12, parentPid: 11, created: created(3) }, { pid: 20, parentPid: 1, created: created(2) }];

test('待受 PID は起動したプロセスと生成時刻の整合する子孫だけを所有とする', () => {
  const classify = (listeners, rows = processes, pid = 10) => classifyKoboldCppPortOwnership({ listeners, processes: rows }, pid);
  assert.equal(classify([]), 'unbound');
  assert.equal(classify([10, 12]), 'owned');
  assert.equal(classify([12, 20]), 'foreign');
  assert.equal(classify([12], processes.map((row) => row.pid === 11 ? { ...row, created: created(4) } : row)), 'foreign');
  assert.equal(classify([12], processes.filter((row) => row.pid !== 10)), 'unknown');
  assert.equal(classify([0]), 'unknown');
});

test('OS 検査は検証済み整数だけを使用し、失敗・非対応環境では不明を返す', async () => {
  const calls = [];
  const inspect = createKoboldCppPortOwnershipInspector({ platform: 'win32', systemRoot: 'C:\\Windows',
    run: (exe, args, options, done) => { calls.push({ exe, args, options }); done(null, JSON.stringify({ listeners: [12], processes })); } });
  assert.equal(await inspect({ port: 5001, pid: 10 }), 'owned');
  assert.equal(calls[0].exe, 'C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe');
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
