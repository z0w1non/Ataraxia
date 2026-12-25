import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createModelCompletionConfig } from '../../src/platform/model-completion-config.js';
import { resolveCompletionEndpoint } from '../../src/domain/completion-endpoint.js';
import { createSessionGoalModelRouteApplication } from '../../src/application/session-goal-model-route-application.js';
import { createWorkflowRequestBudget } from '../../src/domain/workflow-request-budget.js';

function fixture() {
  let time = 0;
  const application = { workflow_budget: { enabled: true, max_model_calls: 3, max_generated_tokens: 100, max_elapsed_ms: 1000 } };
  const settings = { server: { host: 'localhost', port: 5001, generate_path: '/v1/chat/completions' } };
  const app = createSessionGoalModelRouteApplication({ getCompletionConfig: () => createModelCompletionConfig(application, settings),
    monotonicNow: () => time, hashText: text => createHash('sha256').update(text).digest('hex') });
  return { app, application, settings, advance: ms => { time += ms; },
    input: { project: 'p', session: 's', requestId: 'r', goalRevision: 1, roleId: 'goal_evaluator' } };
}

test('設定正本と通信先を共有し依頼内のロールで予算を共有する', async () => {
  const { app, input } = fixture();
  const first = await app.resolveModel(input);
  const second = await app.resolveModel({ ...input, roleId: 'request_generator' });
  assert.equal(first.endpoint, resolveCompletionEndpoint(first.config));
  assert.equal(first.modelBudget, second.modelBudget);
  const request = first.modelBudget.prepare({ max_tokens: 30 });
  first.modelBudget.finish(request, { usage: { completion_tokens: 10 } });
  assert.equal(await app.checkRequestBudget(input), true);
  const handoff = await app.takeWorkflowBudgetUsage(input);
  assert.deepEqual(handoff.initialBudgetUsage, { model_calls: 1, charged_generated_tokens: 10, missing_usage: 0, elapsed_ms: 0 });
  assert.deepEqual(handoff.config, first.config);
  const workflowBudget = createWorkflowRequestBudget(handoff.config.workflow_budget, () => 0, handoff.initialBudgetUsage);
  assert.equal(workflowBudget.snapshot().model_calls, 1);
  assert.throws(() => first.modelBudget.prepare({}), { code: 'GOAL_MODEL_ROUTE_CLOSED' });
  await assert.rejects(app.resolveModel(input), { code: 'GOAL_MODEL_ROUTE_CLOSED' });
  assert.equal(await app.checkRequestBudget(input), false);
  app.closeRequest(input);
});

test('欠落、失効、設定変更、予算不足、送信中の引継ぎを拒否する', async () => {
  const f = fixture();
  const route = await f.app.resolveModel(f.input);
  const request = route.modelBudget.prepare({ max_tokens: 100 });
  assert.equal(await f.app.checkRequestBudget(f.input), false);
  await assert.rejects(f.app.takeWorkflowBudgetUsage(f.input), { code: 'GOAL_MODEL_ROUTE_BUDGET' });
  route.modelBudget.finish(request, {});
  assert.equal(await f.app.checkRequestBudget(f.input), false);
  f.settings.server.port = 5002;
  await assert.rejects(f.app.resolveModel(f.input), { code: 'GOAL_MODEL_ROUTE_STALE' });
  await assert.rejects(f.app.resolveModel({ ...f.input, roleId: 'executor' }), { code: 'GOAL_MODEL_ROUTE_ROLE' });
  const controller = new AbortController(); controller.abort();
  await assert.rejects(f.app.checkRequestBudget({ ...f.input, signal: controller.signal }), { name: 'AbortError' });
  f.application.workflow_budget.enabled = false;
  assert.equal(await f.app.checkRequestBudget({ ...f.input, requestId: 'other' }), false);
});

test('上限到達後も同じ経路を照合でき、次の送信は予算で拒否する', async () => {
  const f = fixture();
  const route = await f.app.resolveModel(f.input);
  for (let i = 0; i < 3; i++) {
    const request = route.modelBudget.prepare({ max_tokens: 1 });
    route.modelBudget.finish(request, { usage: { completion_tokens: 1 } });
  }
  assert.equal((await f.app.resolveModel(f.input)).modelBudget, route.modelBudget);
  assert.equal(await f.app.checkRequestBudget(f.input), false);
  assert.throws(() => route.modelBudget.prepare({}), { code: 'WORKFLOW_BUDGET_EXHAUSTED' });
});

test('経過時間と経路検証を適用し破棄後は再利用しない', async () => {
  const f = fixture();
  await f.app.resolveModel(f.input);
  f.advance(1000);
  assert.equal(await f.app.checkRequestBudget(f.input), false);
  f.app.dispose();
  await assert.rejects(f.app.resolveModel(f.input), { code: 'GOAL_MODEL_ROUTE_CLOSED' });
  for (const config of [{ api_server: 'https://user@example.com', generate_path: '/' },
    { api_server: 'https://example.com', generate_path: '//elsewhere' }]) assert.throws(() => resolveCompletionEndpoint(config));
});
