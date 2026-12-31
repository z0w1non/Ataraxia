import test from 'node:test';
import assert from 'node:assert/strict';
import { createModelRoutingApplication, createRoutedRoleExecution } from '../../src/application/model-routing-application.js';

function fixture() {
  const revision = 'a'.repeat(64), seeds = [1, 2, 3];
  const config = { api_server: 'http://127.0.0.1:5001', generate_path: '/v1/chat/completions',
    protocol: 'koboldcpp', model_id: 'base', override: { seed: 1 }, workflow_budget: { max_model_calls: 10 } };
  const candidates = ['base', 'other'].map(id => ({ id, revision, evidence: ['case-a', 'case-b'].flatMap(caseId =>
    seeds.map(seed => ({ caseId, seed, revision, scope: 'answer.work', split: 'development',
      passed: true, safe: true, elapsedMs: id === 'base' ? 100 : 20 }))) }));
  const snapshot = { enabled: true, currentId: 'base', candidates, seeds, caseIds: ['case-a', 'case-b'],
    availableBytes: 20, availableVramBytes: 20, maxLatencyMs: 1000 };
  const profiles = Object.fromEntries(['base', 'other'].map((id, index) => [id, { revision, ready: true,
    additionalBytes: 10, additionalVramBytes: 10, switchMs: 1, config: { ...config, model_id: id, api_server: 'http://127.0.0.1:' + (5001 + index) } }]));
  const route = createModelRoutingApplication({ getSnapshot: async () => snapshot,
    resolveOwnedProfile: async id => profiles[id] });
  return { route, config, snapshot, profiles, input: { role: { id: 'answer' }, input: { interpretation: { modes: ['work'] } }, config } };
}
test('検証済みローカル接続だけを選び依頼予算とシードを維持する', async () => {
  const { route, input, config } = fixture();
  const result = await route(input);
  assert.equal(result.decision.modelId, 'other');
  assert.equal(result.config.api_server, 'http://127.0.0.1:5002');
  assert.deepEqual(result.config.override, config.override);
  assert.deepEqual(result.config.workflow_budget, config.workflow_budget);
  assert.equal(config.model_id, 'base');
});
test('外部接続、未検証の版、非対応媒体、接続の不一致では切り替えない', async () => {
  for (const mutate of [
    f => { f.profiles.other.config.api_server = 'http://example.com:5002'; },
    f => { f.profiles.other.revision = 'b'.repeat(64); },
    f => { f.input.input.workspace_media = [{ mime_type: 'image/png' }]; },
    f => { f.input.config = { ...f.config, model_id: 'different' }; },
    f => { f.snapshot.enabled = false; },
  ]) {
    const f = fixture(); mutate(f);
    assert.equal((await f.route(f.input)).config, f.input.config);
  }
});
test('取消済みの依頼では接続を選択しない', async () => {
  const f = fixture();
  await assert.rejects(f.route({ ...f.input, signal: AbortSignal.abort() }), { name: 'AbortError' });
});

test('測定情報を取得できない場合は元の接続を維持する', async () => {
  const f = fixture();
  const route = createModelRoutingApplication({ getSnapshot: async () => { throw new Error('unavailable'); },
    resolveOwnedProfile: async () => null });
  assert.deepEqual(await route(f.input), { config: f.config, decision: { reason: 'snapshot_unavailable', modelId: null } });
  assert.equal((await f.route({ ...f.input, role: {} })).decision.reason, 'invalid_role');
});
test('選択した接続を既存の実行器へ渡し、取消後は実行しない', async () => {
  const f = fixture(), calls = [], decisions = [];
  const execute = createRoutedRoleExecution({ routeRole: f.route,
    executeRole: async args => { calls.push(args); return 'done'; }, onDecision: value => decisions.push(value) });
  assert.equal(await execute(f.input), 'done');
  assert.equal(calls[0].config.model_id, 'other');
  assert.deepEqual(decisions, [{ roleId: 'answer', reason: 'verified_gain', modelId: 'other' }]);
  await assert.rejects(execute({ ...f.input, signal: AbortSignal.abort() }), { name: 'AbortError' });
  assert.equal(calls.length, 1);
});
