import test from 'node:test';
import assert from 'node:assert/strict';
import { createMediaResourceCoordinator } from '../../src/application/media-resource-coordinator.js';

function fixture(policy) {
  let state = 'waiting', generations = 0, settings = 'initial', starts = 0, stops = 0, approved = false, failures = 0;
  const raw = {
    getLifecycleStatus: () => ({ state, owned: state !== 'stopped', activeGenerations: generations }),
    beginGeneration: () => { if (state !== 'waiting') throw Error('not ready'); generations++; return () => { generations--; }; },
    start: async () => { starts++; state = 'waiting'; },
    stop: async () => { stops++; state = 'stopped'; },
    restart: async () => {}, recover: async () => {}
  };
  const coordinator = createMediaResourceCoordinator({ getPolicy: () => policy, getIntent: () => settings,
    confirm: async () => approved, onRestoreFailure: () => { failures++; } });
  const backend = coordinator.wrapBackend(raw);
  return { coordinator, backend, raw, setSettings: value => { settings = value; }, approve: () => { approved = true; },
    counts: () => ({ starts, stops, failures }) };
}

test('生成優先は所有する待機モデルを退避し、会話を遮断して復帰する', async () => {
  const f = fixture('generation_first');
  const lease = await f.coordinator.acquireMedia({ capacity: 'insufficient' });
  assert.equal(lease.offloaded, true);
  assert.throws(() => f.coordinator.assertConversationAvailable(), { code: 'MEDIA_RESOURCE_BUSY' });
  assert.throws(() => f.backend.beginGeneration(), { code: 'MEDIA_RESOURCE_BUSY' });
  await lease.release(); await lease.release();
  assert.deepEqual(f.counts(), { starts: 1, stops: 1, failures: 0 });
  f.coordinator.assertConversationAvailable();
});

test('利用者の停止や設定変更後は会話モデルを自動復帰しない', async () => {
  for (const change of ['stop', 'settings']) {
    const f = fixture('low_memory');
    const lease = await f.coordinator.acquireMedia({ capacity: 'available' });
    if (change === 'stop') await f.backend.stop();
    else f.setSettings('changed');
    await lease.release();
    assert.equal(f.counts().starts, 0);
  }
});

test('退避開始と同時に要求された停止を優先する', async () => {
  const f = fixture('generation_first');
  const acquisition = f.coordinator.acquireMedia({ capacity: 'insufficient' });
  const stopping = f.backend.stop();
  await assert.rejects(acquisition, { code: 'MEDIA_RESOURCE_BUSY' });
  await stopping;
  assert.deepEqual(f.counts(), { starts: 0, stops: 1, failures: 0 });
});

test('起動待機中の停止は起動完了を待たずにサービスへ伝える', async () => {
  let cancel;
  const raw = { getLifecycleStatus: () => ({ state: 'starting', owned: true }), beginGeneration() {},
    start: () => new Promise((_resolve, reject) => { cancel = () => reject(Error('cancelled')); }),
    stop: async () => cancel(), restart: async () => {}, recover: async () => {} };
  const coordinator = createMediaResourceCoordinator({ getPolicy: () => 'automatic', getIntent: () => '', confirm: async () => true });
  const backend = coordinator.wrapBackend(raw);
  const starting = backend.start();
  const rejected = assert.rejects(starting, /cancelled/u);
  await backend.stop();
  await rejected;
});

test('実行中の会話と手動確認を尊重し、退避を拒否する', async () => {
  const busy = fixture('generation_first');
  const finish = busy.backend.beginGeneration();
  await assert.rejects(busy.coordinator.acquireMedia({ capacity: 'insufficient' }), { code: 'MEDIA_RESOURCE_BUSY' });
  assert.equal(busy.counts().stops, 0); finish();
  const manual = fixture('manual');
  await assert.rejects(manual.coordinator.acquireMedia({ capacity: 'available' }));
  manual.approve();
  const lease = await manual.coordinator.acquireMedia({ capacity: 'available' });
  assert.equal(lease.offloaded, false); await lease.release();
});
