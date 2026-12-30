import test from 'node:test';
import assert from 'node:assert/strict';
import { createTemporarySessionApplication } from '../../src/application/temporary-session-application.js';

test('一時セッションの再生成は固定シードだけを順に変更する', async () => {
  const seeds = [];
  const config = { override: { seed: 42 } };
  const app = createTemporarySessionApplication({ createId: () => 'seed-test', readSource: async () => null,
    createTask: async () => ({ workflow: { stages: [{ id: 'Core' }] } }), getConfig: async () => config,
    createRunner: () => async ({ config }) => { seeds.push(config.generation_seed_offset ?? 0); return { complete: true, response_text: 'ok' }; } });
  const session = await app.open();
  await app.turn(session.id, 'test');
  await app.turn(session.id, '', { regenerate: true });
  await app.turn(session.id, '', { regenerate: true });
  assert.deepEqual(seeds, [0, 1000003, 2000006]);
  assert.equal(config.override.seed, 42);
  await app.dispose();
});

test('一時セッションは実行前と直接回答時にワークフローの履歴を公開しない', async () => {
  let workflowEnabled = false;
  const app = createTemporarySessionApplication({ createId: () => 'details', readSource: async () => null,
    createTask: async () => ({ workflow: { stages: [{ id: 'Core' }] } }),
    getConfig: async () => ({ core_workflow_enabled: workflowEnabled }),
    createRunner: ({ store }) => async () => {
      const data = await store.getExecutionData();
      data.state.history.push({ role: 'reporter', status: 'complete' });
      await store.saveExecutionData('', '', data);
      return { complete: true, response_text: 'answer' };
    } });
  const session = await app.open();
  assert.deepEqual(app.details(session.id).stages, []);
  await app.turn(session.id, 'direct');
  assert.deepEqual(app.details(session.id).stages, []);
  workflowEnabled = true;
  await app.turn(session.id, 'workflow');
  assert.ok(app.details(session.id).stages.length > 0);
  await app.dispose();
});

test('一時セッションと分岐は終了後の新しい実行環境に復元されない', async () => {
  let sequence = 0;
  const source = { project: 'Sample', session: 'session-source' };
  const conversation = { schema_version: 1, artifact_type: 'conversation', entries: [
    { entry_id: 'e870ab30-dc3b-441f-894e-cad6d46fcbb9', kind: 'user_query', body: 'visible', turn_status: 'completed', active_candidate_id: 'a',
      response_candidates: [{ id: 'a', response_text: 'selected' }, { id: 'b', response_text: 'hidden' }] }
  ] };
  const original = structuredClone(conversation);
  const createApplication = () => createTemporarySessionApplication({
    createId: () => String(++sequence), readSource: async () => ({ conversation }),
    createTask: async () => ({ workflow: { stages: [{ id: 'Core' }] } }), getConfig: async () => ({}),
    createRunner: () => async ({ request, signal }) => {
      if (request === 'wait') await new Promise((resolve, reject) => signal.addEventListener('abort', () => reject(signal.reason), { once: true }));
      return { complete: true, response_text: 'answer' };
    }
  });
  const first = createApplication();
  const empty = await first.open(), branch = await first.open({ source, branch: true });
  for (const session of [empty, branch]) {
    assert.equal((await first.turn(session.id, 'one')).status, 'complete');
    assert.equal((await first.turn(session.id, 'two')).status, 'complete');
    const pending = first.turn(session.id, 'wait');
    await new Promise(resolve => setImmediate(resolve));
    await first.stop(session.id);
    assert.equal((await pending).status, 'cancelled');
  }
  await first.dispose();
  const restarted = createApplication();
  for (const session of [empty, branch]) {
    assert.throws(() => restarted.details(session.id), /unavailable/);
    await assert.rejects(restarted.turn(session.id, 'resume'), /unavailable/);
  }
  assert.deepEqual(conversation, original);
  await restarted.dispose();
});

test('一時セッションは選択済み文脈だけを引き継ぎ、失敗・再生成・破棄をメモリ内で扱う', async () => {
  const conversation = { schema_version: 1, artifact_type: 'conversation', entries: [
    { entry_id: '86ba2d9a-6339-4cef-8d62-a196492abbcd', kind: 'user_query', body: 'visible', turn_status: 'completed', active_candidate_id: 'a',
      response_candidates: [{ id: 'a', response_text: 'selected' }, { id: 'b', response_text: 'hidden' }] },
    { entry_id: 'a7658d6f-51b3-421a-80f9-f0bd6a6c0498', kind: 'user_query', body: 'unfinished', turn_status: 'running' }
  ] };
  const original = structuredClone(conversation), calls = [];
  const app = createTemporarySessionApplication({ createId: () => 'abc',
    readSource: async () => ({ conversation }), createTask: async id => ({ name: id, workflow: { stages: [{ id: 'Core' }] } }),
    getConfig: async () => ({}),
    createRunner: ({ store, getMessages }) => async ({ request, signal }) => {
      calls.push(getMessages().messages.map(message => message.content));
      const state = await store.getExecutionData();
      state.state.cycle++; await store.saveExecutionData('', '', state);
      if (request === 'fail') throw new Error('synthetic failure');
      if (request === 'wait') await new Promise((resolve, reject) => signal.addEventListener('abort', () => reject(signal.reason), { once: true }));
      return { complete: true, response_text: 'answer ' + request };
    } });
  const opened = await app.open({ source: { project: 'Sample', session: 'session-test' }, branch: true });
  assert.deepEqual(opened.messages.messages.map(message => message.content), ['visible', 'selected']);
  assert.equal((await app.turn(opened.id, 'one')).status, 'complete');
  assert.equal((await app.turn(opened.id, 'fail')).status, 'failed');
  assert.equal((await app.turn(opened.id, '', { regenerate: true })).status, 'complete');
  assert.deepEqual(calls.at(-1), ['visible', 'selected']);
  const pending = app.turn(opened.id, 'wait');
  await new Promise(resolve => setImmediate(resolve));
  await app.stop(opened.id);
  assert.equal((await pending).status, 'cancelled');
  await app.close(opened.id);
  await assert.rejects(app.turn(opened.id, 'after close'));
  assert.deepEqual(conversation, original);
  await app.dispose();
});

test('操作の確定後は再生成を拒否し、結果不明時は再実行を停止する', async () => {
  const app = createTemporarySessionApplication({ createId: () => 'effects', readSource: async () => null,
    createTask: async () => ({ workflow: { stages: [{ id: 'Core' }] } }), getConfig: async () => ({}),
    createRunner: ({ store }) => async ({ request }) => {
      const data = await store.getExecutionData();
      data.state.history.push({ role: 'executor', status: 'running', effect_state: request === 'fail' ? 'pending' : 'committed' });
      await store.saveExecutionData('', '', data);
      if (request === 'fail') throw new Error('synthetic failure');
      return { complete: true, response_text: 'done' };
    } });
  const first = await app.open();
  assert.equal((await app.turn(first.id, 'write')).canRegenerate, false);
  await assert.rejects(app.turn(first.id, '', { regenerate: true }), /workspace effects/);
  await app.close(first.id);
  const second = await app.open();
  assert.equal((await app.turn(second.id, 'fail')).status, 'reconciliation_required');
  assert.equal(app.details(second.id).reconciliationRequired, true);
  await assert.rejects(app.turn(second.id, 'retry'), /require review/);
  await app.dispose();
});
