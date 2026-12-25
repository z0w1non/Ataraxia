import test from 'node:test';
import assert from 'node:assert/strict';
import { createModelSettingDiagnostics } from '../../src/application/model-setting-diagnostics.js';
import { createScopedModelParameters } from '../../src/application/scoped-model-parameters.js';

test('diagnostics read the active profile and never modify settings', async () => {
  const settings = { active_connection_profile_id: 'local', connection_profiles: [{ id: 'local', protocol: 'koboldcpp' }],
    request_parameters: { max_tokens: 512, context_size: 2048, temperature: 0.8 } };
  const original = structuredClone(settings);
  const diagnose = createModelSettingDiagnostics({ getSettings: () => settings,
    observe: () => ({ ram: { free_bytes: 1024 }, cpu: { available_threads: 4 }, gpus: [] }) });
  const result = await diagnose('speed');
  assert.equal(result.changes[0].value, 256);
  assert.equal(result.observation.available_threads, 4);
  assert.equal(result.observation.gpu, 'unknown');
  assert.deepEqual(result.capability_evidence, { source: 'protocol_contract', protocol: 'koboldcpp',
    parameters: ['max_tokens', 'temperature'], model_limits: 'unknown' });
  assert.deepEqual(settings, original);
  await assert.rejects(diagnose('unknown'));
});

test('接続契約だけからモデル固有の文脈上限や再起動条件を推定しない', async () => {
  const settings = { active_connection_profile_id: 'local', connection_profiles: [{ id: 'local', protocol: 'openai-chat-completions' }],
    request_parameters: { max_tokens: 512, context_size: 2048, temperature: 0.8 } };
  const diagnose = createModelSettingDiagnostics({ getSettings: () => settings,
    observe: () => ({ ram: { free_bytes: 1024 } }) });
  const result = await diagnose('quality');
  assert.equal(result.capability_evidence.model_limits, 'unknown');
  assert.ok(result.changes.every(change => change.name !== 'context_size'));
});

test('診断案のセッション適用と復元は他の範囲を保持し、競合した復元を拒否する', async () => {
  const settings = { active_connection_profile_id: 'local', connection_profiles: [{ id: 'local', protocol: 'koboldcpp' }],
    request_parameters: { max_tokens: 512, context_size: 2048, temperature: 0.8 } };
  let project = {}, session = {}, writes = 0;
  const scoped = createScopedModelParameters({ readProject: () => project, readSession: () => session,
    mutateProject: (_p, fn) => { writes++; return project = fn(project); },
    mutateSession: (_p, _s, fn) => { writes++; return session = fn(session); } });
  const diagnose = createModelSettingDiagnostics({ getSettings: () => settings, observe: () => ({}) });
  const proposal = await diagnose('speed');
  assert.equal(writes, 0);
  const value = Object.fromEntries(proposal.changes.map(change => [change.name, change.value]));
  const target = { project: 'p', session: 's', scope: 'session' };
  await scoped.set({ ...target, expected: {}, value });
  const resolved = await scoped.resolve({ ...target, config: { override: settings.request_parameters } });
  assert.equal(resolved.config.override.max_tokens, 256);
  assert.equal(resolved.sources.max_tokens, 'session');
  assert.deepEqual(project, {});
  await scoped.set({ ...target, expected: value, value: { max_tokens: 128 } });
  await assert.rejects(scoped.set({ ...target, expected: value, value: null }), { code: 'SCOPED_PARAMETERS_STALE' });
  await scoped.set({ ...target, expected: { max_tokens: 128 }, value: null });
  assert.deepEqual(session, {});
  assert.equal(settings.request_parameters.max_tokens, 512);
});

test('GPU inventory is queried only for an explicit valid request and failures remain unknown', async () => {
  const settings = { active_connection_profile_id: 'local', connection_profiles: [{ id: 'local', protocol: 'koboldcpp' }],
    request_parameters: { max_tokens: 512, context_size: 2048, temperature: 0.8 } };
  let queries = 0;
  const diagnose = createModelSettingDiagnostics({ getSettings: () => settings,
    observe: () => ({ ram: { free_bytes: 1024 }, gpus: [] }),
    observeGpu: () => { queries++; return { status: 'complete', devices: [{ free_bytes: null }] }; } });
  assert.equal((await diagnose('memory')).gpu_inventory, undefined);
  await assert.rejects(diagnose('invalid', { includeGpu: true }));
  await assert.rejects(diagnose('memory', { includeGpu: 'true' }));
  await assert.rejects(diagnose('memory', { includeGpu: true, command: 'anything' }));
  assert.equal(queries, 0);
  const result = await diagnose('memory', { includeGpu: true });
  assert.equal(queries, 1);
  assert.deepEqual(result.gpu_inventory, { status: 'complete', device_count: 1 });
  assert.equal(result.observation.gpu, 'unknown');
  const unavailable = createModelSettingDiagnostics({ getSettings: () => settings,
    observe: () => ({}), observeGpu: () => { throw new Error('unavailable'); } });
  assert.deepEqual((await unavailable('memory', { includeGpu: true })).gpu_inventory,
    { status: 'unknown', device_count: null });
});
