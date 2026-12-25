import test from 'node:test';
import assert from 'node:assert/strict';
import { verifyKoboldCppReadonlyAcceptance } from '../koboldcpp-readonly-acceptance.js';
import { classifyKoboldCppPortOwnership } from '../../src/platform/koboldcpp-port-ownership.js';
import { createKoboldCppExternalBackendRuntime } from '../../src/composition/koboldcpp-external-backend-runtime.js';

const target = { port: 5001, pid: 123 };
const listing = pid => '  TCP  127.0.0.1:5001  0.0.0.0:0  LISTENING  ' + pid;
const response = value => new Response(JSON.stringify(value));

test('実測には指定 PID の一致と既存 lifecycle の応答確認が前後で必要', async () => {
  const events = [];
  const inspect = async ({ port, pid }) => {
    events.push('inspect');
    assert.deepEqual({ port, pid }, target);
    return classifyKoboldCppPortOwnership(listing(123), port, pid);
  };
  const probe = async ({ port, signal }) => {
    events.push('probe');
    const backend = createKoboldCppExternalBackendRuntime({ id: 'readonly-acceptance', mode: 'external',
      endpoint: 'http://127.0.0.1:' + port, authorize: () => true,
      fetchImpl: async url => {
        events.push(url.endsWith('/version') ? 'version' : 'model');
        return response(url.endsWith('/version') ? { version: '1' } : { result: 'model' });
      } });
    try { return (await backend.connect({ signal })).state === 'connected'; }
    finally { await backend.disconnect(); }
  };
  assert.deepEqual(await verifyKoboldCppReadonlyAcceptance({ ...target, inspect, probe }),
    { pidMatchedBefore: true, pidMatchedAfter: true, responseVerified: true });
  assert.deepEqual(events, ['inspect', 'probe', 'version', 'model', 'inspect']);
});

test('不一致・不明・待受なしでは接続せず、応答後の PID 変更も拒否する', async () => {
  for (const owner of ['foreign', 'unknown', 'unbound']) {
    let probes = 0;
    await assert.rejects(verifyKoboldCppReadonlyAcceptance({ ...target, inspect: async () => owner,
      probe: async () => { probes++; return true; } }),
    { code: owner === 'unknown' ? 'BACKEND_LISTENER_UNKNOWN' : 'BACKEND_LISTENER_MISMATCH' });
    assert.equal(probes, 0);
  }
  let inspections = 0, probes = 0;
  await assert.rejects(verifyKoboldCppReadonlyAcceptance({ ...target,
    inspect: async () => ++inspections === 1 ? 'owned' : 'foreign',
    probe: async () => { probes++; return true; } }), { code: 'BACKEND_LISTENER_MISMATCH' });
  assert.equal(inspections, 2);
  assert.equal(probes, 1);
});

test('照会失敗や中断を再試行せず、PID 照合だけでは応答成功を報告しない', async () => {
  assert.deepEqual(await verifyKoboldCppReadonlyAcceptance({ ...target, inspect: async () => 'owned' }),
    { pidMatchedBefore: true, pidMatchedAfter: null, responseVerified: null });
  let inspections = 0, probes = 0;
  const denied = new Error('denied');
  await assert.rejects(verifyKoboldCppReadonlyAcceptance({ ...target,
    inspect: async () => { inspections++; return 'owned'; },
    probe: async () => { probes++; throw denied; } }), error => error === denied);
  assert.equal(inspections, 1);
  assert.equal(probes, 1);
  await assert.rejects(verifyKoboldCppReadonlyAcceptance({ ...target, inspect: async () => 'owned',
    probe: async () => false }), { code: 'BACKEND_NOT_READY' });
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(verifyKoboldCppReadonlyAcceptance({ ...target, signal: controller.signal,
    inspect: async () => { throw new Error('must not inspect'); } }), { name: 'AbortError' });
  for (const invalid of [{ port: 0 }, { port: 65536 }, { pid: 0 }, { pid: '123' }]) {
    await assert.rejects(verifyKoboldCppReadonlyAcceptance({ ...target, ...invalid, inspect: async () => 'owned' }), TypeError);
  }
});
