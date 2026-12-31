import test from 'node:test';
import assert from 'node:assert/strict';
import { createCpuMediaModelExecution, createMediaResourceCoordinator } from '../../src/application/media-resource-coordinator.js';
import { assessMediaCapacity } from '../../src/domain/media-capacity.js';

const computeShortage = { status: 'insufficient', gpu_state: 'contended', checks: [
  { kind: 'ram', status: 'available' }, { kind: 'vram', status: 'insufficient' },
  { kind: 'shared_storage', status: 'available' }
] };

test('空き不足を実測した GPU と未計測 GPU が混在しても所有会話を退避して再確認できる', async () => {
  const assessment = assessMediaCapacity({ gpu_inventory: 'complete', ram: { free_bytes: 100 },
    gpus: [{ id: 'GPU-test', name: 'NVIDIA', total_bytes: 100, free_bytes: 10 },
      { id: 'electron-0', name: 'Other', total_bytes: null, free_bytes: null }],
    storage: [{ kind: 'destination', volume_id: 'v', free_bytes: 100 }, { kind: 'temporary', volume_id: 'v', free_bytes: 100 }] },
  { ram_bytes: 20, vram_bytes: 60, storage_bytes: 10, temporary_bytes: 0 });
  assert.equal(assessment.status, 'unknown');
  assert.equal(assessment.gpu_state, 'contended');
  const f = fixture('automatic');
  const lease = await f.coordinator.acquireMedia({ capacity: assessment.status, assessment });
  assert.equal(lease.offloaded, true);
  await lease.release();
  assert.deepEqual(f.counts(), { starts: 1, stops: 1, failures: 0 });
});

test('自動方針は退避で改善できない容量不足と実行中の会話を拒否する', async () => {
  const f = fixture('automatic'), stages = [];
  for (const assessment of [
    { ...computeShortage, gpu_state: 'insufficient' },
    { ...computeShortage, checks: [...computeShortage.checks, { kind: 'destination', status: 'insufficient' }] },
    { ...computeShortage, checks: [{ kind: 'vram', status: 'insufficient' }] }
  ]) {
    await assert.rejects(f.coordinator.acquireMedia({ capacity: 'insufficient', assessment }));
  }
  const finish = f.backend.beginGeneration();
  await assert.rejects(f.coordinator.acquireMedia({ capacity: 'insufficient', assessment: computeShortage }));
  finish();
  assert.equal(f.counts().stops, 0);
  const lease = await f.coordinator.acquireMedia({ capacity: 'insufficient', assessment: computeShortage,
    onStage: async stage => stages.push(stage) });
  assert.equal(lease.offloaded, true);
  await lease.release();
  assert.deepEqual(stages, ['offloading']);
  assert.deepEqual(f.counts(), { starts: 1, stops: 1, failures: 0 });
});

test('メディアの解放を確認できない場合は会話モデルを再起動しない', async () => {
  const f = fixture('automatic');
  const lease = await f.coordinator.acquireMedia({ capacity: 'insufficient', assessment: computeShortage });
  await lease.release({ restoreAllowed: false });
  assert.deepEqual(f.counts(), { starts: 0, stops: 1, failures: 1 });
  f.coordinator.assertConversationAvailable();
});

test('自動方針は容量に余裕があっても生成前に待機モデルを解放し、最後に復帰する', async () => {
  const f = fixture('automatic');
  const stages = [];
  const first = await f.coordinator.acquireMedia({ capacity: 'available', onStage: async stage => stages.push(stage) });
  assert.equal(first.offloaded, true);
  const second = await f.coordinator.acquireMedia({ capacity: 'available' });
  await first.release();
  assert.deepEqual(f.counts(), { starts: 0, stops: 1, failures: 0 });
  await second.release();
  assert.deepEqual(stages, ['offloading']);
  assert.deepEqual(f.counts(), { starts: 1, stops: 1, failures: 0 });
});

test('自動方針は容量に余裕があっても実行中の所有会話を停止しない', async () => {
  const f = fixture('automatic');
  const finish = f.backend.beginGeneration();
  await assert.rejects(f.coordinator.acquireMedia({ capacity: 'available' }),
    error => error.code === 'MEDIA_RESOURCE_BUSY' && error.reason === 'conversation_priority');
  assert.equal(f.counts().stops, 0);
  finish();
});

test('音声モデルの実行は退避後に開始し、失敗時も復帰する', async () => {
  const f = fixture('automatic'), stages = [];
  const execute = createCpuMediaModelExecution(f.coordinator);
  await assert.rejects(execute(async () => {
    assert.deepEqual(f.counts(), { starts: 0, stops: 1, failures: 0 });
    throw Error('synthetic audio failure');
  }, { onStage: async stage => stages.push(stage) }), /synthetic audio failure/u);
  assert.deepEqual(stages, ['offloading', 'generating', 'restoring']);
  assert.deepEqual(f.counts(), { starts: 1, stops: 1, failures: 0 });
});

test('音声モデルの取消時も退避枠を解放する', async () => {
  const f = fixture('automatic'), controller = new AbortController();
  const execute = createCpuMediaModelExecution(f.coordinator);
  await assert.rejects(execute(async () => { controller.abort(); controller.signal.throwIfAborted(); },
    { signal: controller.signal }), { name: 'AbortError' });
  assert.deepEqual(f.counts(), { starts: 1, stops: 1, failures: 0 });
});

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
  const lease = await f.coordinator.acquireMedia({ capacity: 'insufficient', assessment: computeShortage });
  assert.equal(lease.offloaded, true);
  assert.throws(() => f.coordinator.assertConversationAvailable(), { code: 'MEDIA_RESOURCE_BUSY' });
  assert.throws(() => f.backend.beginGeneration(), { code: 'MEDIA_RESOURCE_BUSY' });
  await lease.release(); await lease.release();
  assert.deepEqual(f.counts(), { starts: 1, stops: 1, failures: 0 });
  f.coordinator.assertConversationAvailable();
});

test('並行メディアが残る間は退避した会話を復帰しない', async () => {
  const f = fixture('generation_first');
  const first = await f.coordinator.acquireMedia({ capacity: 'insufficient', assessment: computeShortage });
  const second = await f.coordinator.acquireMedia({ capacity: 'available' });
  await first.release();
  assert.deepEqual(f.counts(), { starts: 0, stops: 1, failures: 0 });
  assert.throws(() => f.backend.beginGeneration(), { code: 'MEDIA_RESOURCE_BUSY' });
  await second.release();
  assert.deepEqual(f.counts(), { starts: 1, stops: 1, failures: 0 });
  const finish = f.backend.beginGeneration(); finish();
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
  const acquisition = f.coordinator.acquireMedia({ capacity: 'insufficient', assessment: computeShortage });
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

test('容量待ちと会話優先の待機を区別し、観測結果を保持する', async () => {
  const assessment = { status: 'insufficient', checks: [{ kind: 'vram', status: 'insufficient' }] };
  const automatic = createMediaResourceCoordinator({ getPolicy: () => 'automatic', getIntent: () => '', confirm: async () => false });
  await assert.rejects(automatic.acquireMedia({ capacity: assessment.status, assessment }),
    error => error.code === 'MEDIA_CAPACITY_UNAVAILABLE' && error.assessment === assessment);
  const conversation = fixture('conversation_first');
  const finish = conversation.backend.beginGeneration();
  await assert.rejects(conversation.coordinator.acquireMedia({ capacity: assessment.status, assessment }),
    { code: 'MEDIA_RESOURCE_BUSY' });
  finish();
});

test('会話優先で待機した理由と容量観測を保持する', async () => {
  const f = fixture('conversation_first');
  const finish = f.backend.beginGeneration();
  const assessment = { status: 'insufficient', gpu_state: 'contended',
    checks: [{ kind: 'vram', status: 'insufficient', required_bytes: 8, free_bytes: null }] };
  await assert.rejects(f.coordinator.acquireMedia({ capacity: assessment.status, assessment }), error =>
    error.code === 'MEDIA_RESOURCE_BUSY' && error.reason === 'conversation_priority' && error.assessment === assessment);
  assert.equal(f.counts().stops, 0);
  finish();
});

test('手動確認の待機中に取り消された要求は承認後もメディア枠を取得しない', async () => {
  const controller = new AbortController();
  let approve, entered;
  const confirming = new Promise(resolve => { entered = resolve; });
  const coordinator = createMediaResourceCoordinator({ getPolicy: () => 'manual', getIntent: () => '',
    confirm: () => new Promise(resolve => { approve = resolve; entered(); }) });
  const acquisition = coordinator.acquireMedia({ capacity: 'available', signal: controller.signal });
  await confirming;
  controller.abort();
  approve(true);
  await assert.rejects(acquisition, { name: 'AbortError' });
  coordinator.assertConversationAvailable();
});

test('退避停止が停止後に失敗しても所有会話を復帰し排他を解除する', async () => {
  const f = fixture('generation_first');
  const stop = f.raw.stop;
  f.raw.stop = async () => { await stop(); throw Error('stop cleanup failed'); };
  await assert.rejects(f.coordinator.acquireMedia({ capacity: 'insufficient', assessment: computeShortage }), /stop cleanup failed/u);
  assert.deepEqual(f.counts(), { starts: 1, stops: 1, failures: 0 });
  f.coordinator.assertConversationAvailable();
  const finish = f.backend.beginGeneration(); finish();
});
