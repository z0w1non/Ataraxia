import test from 'node:test';
import assert from 'node:assert/strict';
import { createScopedModelParameters } from '../../src/application/scoped-model-parameters.js';

function setup() {
  const projects = { p: {}, other: {} }, sessions = { p: { s: {}, t: {} }, other: { s: {} } };
  const app = createScopedModelParameters({ readProject: p => projects[p], readSession: (p, s) => sessions[p][s],
    mutateProject: (p, fn) => projects[p] = fn(projects[p]), mutateSession: (p, s, fn) => sessions[p][s] = fn(sessions[p][s]) });
  return { app, projects, sessions };
}
const config = { override: { context_size: 2048, max_tokens: 512, temperature: 0.7 } };

test('再生成のシード差分は実行設定に限定し保存しない', async () => {
  const { app, sessions } = setup();
  await app.set({ project: 'p', session: 's', scope: 'session', expected: {}, value: { seed: 42 } });
  const resolved = await app.resolve({ project: 'p', session: 's', config, request: { seed: 2147483647 }, seedOffset: 2 });
  assert.equal(resolved.config.override.seed, 2147483647);
  assert.equal(resolved.config.generation_seed_offset, 2);
  assert.equal(resolved.sources.seed, 'request');
  assert.equal(sessions.p.s.scoped_model_parameters.seed, 42);
  assert.equal((await app.resolve({ project: 'p', session: 's', config, request: { seed: -1 }, seedOffset: 2 })).config.override.seed, -1);
});
test('scopes resolve independently and request values never persist', async () => {
  const { app, projects, sessions } = setup();
  await app.set({ project: 'p', scope: 'project', expected: {}, value: { max_tokens: 256 } });
  await app.set({ project: 'p', session: 's', scope: 'session', expected: {}, value: { temperature: 0.3 } });
  const resolved = await app.resolve({ project: 'p', session: 's', config, request: { max_tokens: 128 } });
  assert.deepEqual(resolved.config.override, { context_size: 2048, max_tokens: 128, temperature: 0.3 });
  assert.equal(resolved.sources.max_tokens, 'request');
  const inspection = await app.inspect({ project: 'p', session: 's', config, request: { max_tokens: 128 } });
  assert.equal(inspection.effective.max_tokens, 128);
  assert.equal(inspection.sources.max_tokens, 'request');
  assert.equal((await app.resolve({ project: 'p', session: 't', config })).config.override.max_tokens, 256);
  assert.equal((await app.resolve({ project: 'other', session: 's', config })).config.override.max_tokens, 512);
  assert.deepEqual(projects.p.scoped_model_parameters, { max_tokens: 256 });
  assert.deepEqual(sessions.p.s.scoped_model_parameters, { temperature: 0.3 });
  await assert.rejects(app.set({ project: 'p', scope: 'project', expected: {}, value: null }), { code: 'SCOPED_PARAMETERS_STALE' });
  await app.set({ project: 'p', session: 's', scope: 'session', expected: { temperature: 0.3 }, value: null });
  assert.equal((await app.resolve({ project: 'p', session: 's', config })).sources.temperature, 'global');
});
test('invalid scopes and cross-field limits fail without writes', async () => {
  const { app, projects } = setup();
  await assert.rejects(app.set({ project: 'p', scope: 'global', expected: {}, value: { max_tokens: 1 } }));
  await assert.rejects(app.set({ project: 'p', scope: 'project', expected: {}, value: { secret: 1 } }));
  await assert.rejects(app.resolve({ project: 'p', config, request: { max_tokens: 3000 } }));
  assert.deepEqual(projects.p, {});
});
