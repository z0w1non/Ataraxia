import test from 'node:test';
import assert from 'node:assert/strict';
import { createAcquisitionRecovery } from '../../src/application/acquisition-recovery.js';

const spec = { key: 'media:sample', kind: 'media', identity: 'pinned', origin: 'https://example.test', payload: { id: 'sample' } };
function journal(initial = null) {
  let value = structuredClone(initial);
  return { read: async () => structuredClone(value), write: async next => { value = structuredClone(next); },
    snapshot: () => structuredClone(value) };
}
function untilAbort(signal) {
  return new Promise((_, reject) => {
    if (signal.aborted) reject(signal.reason);
    else signal.addEventListener('abort', () => reject(signal.reason), { once: true });
  });
}
async function waitFor(predicate) {
  for (let i = 0; i < 100; i++) { if (predicate()) return; await new Promise(resolve => setImmediate(resolve)); }
  assert.fail('Timed out waiting for operation.');
}

test('shutdown preserves authorized work and a new coordinator resumes it once', async () => {
  const store = journal(), first = createAcquisitionRecovery(store);
  let started = false;
  const operation = first.run(spec, signal => { started = true; return untilAbort(signal); }).catch(() => {});
  await waitFor(() => started);
  await first.shutdown(); await operation;
  assert.equal(store.snapshot().records[0].state, 'queued');
  const events = [], second = createAcquisitionRecovery({ ...store, notify: event => events.push(event.state) });
  let count = 0;
  second.register('media', record => {
    assert.equal(record.identity, spec.identity);
    return second.run(spec, async () => { count++; });
  });
  await Promise.all([second.resume(), second.resume()]);
  assert.equal(count, 1);
  assert.deepEqual(store.snapshot().records, []);
  assert.ok(events.includes('resumed'));
});

test('explicit cancellation never resumes and changed identities remain blocked', async () => {
  const store = journal(), first = createAcquisitionRecovery(store);
  let started = false;
  const operation = first.run(spec, signal => { started = true; return untilAbort(signal); }).catch(() => {});
  await waitFor(() => started);
  await first.cancel(spec.key); await operation; await first.shutdown();
  assert.deepEqual(store.snapshot().records, []);
  const changedStore = journal({ version: 1, records: [{ ...spec, state: 'running', attempts: 1, nextAttempt: 0 }] });
  const second = createAcquisitionRecovery(changedStore);
  second.register('media', () => second.run({ ...spec, identity: 'changed' }, () => assert.fail('must not run')));
  await second.resume();
  assert.equal(changedStore.snapshot().records[0].state, 'blocked');
});

test('transient failures are retried with backoff and permanent failures are blocked', async () => {
  const store = journal(); let time = 1000, scheduled;
  const service = createAcquisitionRecovery({ ...store, now: () => time,
    schedule: (_fn, delay) => { scheduled = delay; return 1; }, cancelTimer: () => {} });
  service.register('media', () => service.run(spec, async () => { throw new Error('invalid checksum'); }));
  await assert.rejects(service.run(spec, async () => { throw Object.assign(new Error('offline'), { code: 'ECONNRESET' }); }));
  assert.equal(scheduled, 5000);
  assert.equal(store.snapshot().records[0].state, 'waiting');
  time += 5000; await service.resume();
  assert.equal(store.snapshot().records[0].state, 'blocked');
});

test('downloads share a limit of three origins and serialize each origin', async () => {
  const service = createAcquisitionRecovery(journal());
  const releases = [], running = new Set(); let peak = 0;
  const tasks = ['a', 'a', 'b', 'c', 'd'].map((origin, index) => service.run({
    ...spec, key: String(index), origin,
  }, async () => {
    assert.ok(!running.has(origin)); running.add(origin); peak = Math.max(peak, running.size);
    await new Promise(resolve => releases.push(resolve)); running.delete(origin);
  }));
  await waitFor(() => releases.length === 3);
  releases.splice(0).forEach(release => release());
  await waitFor(() => releases.length === 2);
  releases.splice(0).forEach(release => release());
  await Promise.all(tasks); assert.equal(peak, 3);
});

test('unstarted setup jobs survive shutdown, while explicit cancellation removes them', async () => {
  const store = journal(), first = createAcquisitionRecovery(store);
  const staged = { key: 'setup:asset:sample', kind: 'setup-asset', identity: 'pinned',
    origin: 'https://example.test', payload: { value: 'sample', dependsOn: spec.key } };
  await first.stage([staged]); await first.shutdown();
  const second = createAcquisitionRecovery(store); let count = 0;
  second.register('setup-asset', async record => { assert.equal(record.payload.value, 'sample'); count++; });
  await second.resume(); assert.equal(count, 1); assert.deepEqual(store.snapshot().records, []);
  await second.stage([staged]); await second.releaseStages([staged.key], true);
  await second.resume(); assert.equal(count, 1);
});

test('a blocked download prevents its setup job from being restarted', async () => {
  const store = journal({ version: 1, records: [
    { ...spec, state: 'blocked', attempts: 1, nextAttempt: 0 },
    { key: 'setup:asset:sample', kind: 'setup-asset', identity: 'pinned', origin: spec.origin,
      state: 'queued', attempts: 0, nextAttempt: 0, payload: { dependsOn: spec.key } },
  ] });
  const service = createAcquisitionRecovery(store);
  service.register('setup-asset', () => assert.fail('blocked dependency must not run'));
  await service.resume();
  assert.equal(store.snapshot().records[1].state, 'blocked');
});
